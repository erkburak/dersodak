import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { runGenerate } from "../ai/router";
import { parseWith } from "../ai/json";
import { formatSources } from "../documents/chunker";
import { AppError } from "../errors";
import { distribute, loadSourceBatches, norm, pageInRange, type Range } from "./common";

export const QUESTION_TYPES = {
  coktan_secmeli: "Çoktan seçmeli",
  dogru_yanlis: "Doğru / yanlış",
  bosluk_doldurma: "Boşluk doldurma",
  acik_uclu: "Açık uçlu",
} as const;
export type QuestionType = keyof typeof QUESTION_TYPES;

export const DIFFICULTIES = { kolay: "Kolay", orta: "Orta", zor: "Zor", karisik: "Karışık" } as const;
export type Difficulty = keyof typeof DIFFICULTIES;

const RawQuestion = z.object({
  tip: z.string(),
  soru: z.string().min(5),
  secenekler: z.array(z.coerce.string()).optional().nullable(),
  dogru: z.union([z.number(), z.string(), z.null()]).optional(),
  ornek_cevap: z.string().optional().nullable(),
  aciklama: z.string().optional().nullable(),
  kaynak_sayfa: z.unknown().optional(),
  konu: z.string().optional().nullable(),
  zorluk: z.string().optional().nullable(),
});
const QuizSchema = z.object({ sorular: z.array(RawQuestion) });

export type CleanQuestion = {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  sampleAnswer: string | null;
  explanation: string | null;
  sourcePage: number | null;
  topic: string | null;
  difficulty: string | null;
};

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** ContentValidator: biçim, tek doğru cevap, kaynak sayfası ve tekrar kontrolü. */
export function validateQuestion(q: z.infer<typeof RawQuestion>, batch: { page_start: number; page_end: number }[], allowed: QuestionType[]): CleanQuestion | null {
  const type = q.tip as QuestionType;
  if (!allowed.includes(type)) return null;
  const options = (q.secenekler ?? []).map((o) => o.replace(/^[A-Ea-e][).]\s+/, "").trim()).filter(Boolean);
  const correct = q.dogru == null ? null : Number(q.dogru);
  const base = {
    type,
    prompt: q.soru.trim().slice(0, 2000),
    explanation: q.aciklama?.trim().slice(0, 2000) || null,
    sourcePage: pageInRange(q.kaynak_sayfa, batch),
    topic: q.konu?.trim().slice(0, 120) || null,
    difficulty: q.zorluk?.trim().slice(0, 20) || null,
  };

  if (type === "acik_uclu") {
    const sample = q.ornek_cevap?.trim();
    if (!sample) return null;
    return { ...base, options: [], correctIndex: null, sampleAnswer: sample.slice(0, 2000) };
  }
  if (type === "dogru_yanlis") {
    if (correct !== 0 && correct !== 1) return null;
    return { ...base, options: ["Doğru", "Yanlış"], correctIndex: correct, sampleAnswer: null };
  }
  const min = type === "bosluk_doldurma" ? 3 : 4;
  if (options.length < min || options.length > 5) return null;
  if (new Set(options.map(norm)).size !== options.length) return null;
  if (correct == null || !Number.isInteger(correct) || correct < 0 || correct >= options.length) return null;
  if (type === "bosluk_doldurma" && !/_{3,}|\.{4,}/.test(base.prompt)) return null;
  // Doğru cevabın konumu modelden kaynaklı yanlılık taşımasın diye seçenekleri karıştır
  const tagged = shuffle(options.map((text, i) => ({ text, ok: i === correct })));
  return { ...base, options: tagged.map((t) => t.text), correctIndex: tagged.findIndex((t) => t.ok), sampleAnswer: null };
}

const VerifySchema = z.object({
  sonuclar: z.array(z.object({ index: z.coerce.number().int(), gecerli: z.boolean(), dogru: z.union([z.number(), z.null()]).optional() })),
});

/** İsteğe bağlı ikinci model kontrolü. Rota kapalıysa veya hata verirse sessizce atlanır. */
async function verifyWithAI(userId: string, jobId: string, questions: CleanQuestion[], source: string): Promise<CleanQuestion[]> {
  const checkable = questions.map((q, i) => ({ q, i })).filter(({ q }) => q.correctIndex != null);
  if (!checkable.length) return questions;
  try {
    const list = checkable
      .map(({ q, i }) => `#${i} ${q.prompt}\n${q.options.map((o, j) => `  ${j}) ${o}`).join("\n")}\n  İşaretli doğru: ${q.correctIndex}`)
      .join("\n\n");
    const res = await runGenerate(
      { task: "quiz_dogrulama", userId, jobId },
      { json: true, messages: [{ role: "user", content: `KAYNAK:\n${source}\n\nSORULAR:\n${list}` }] },
    );
    const parsed = parseWith(VerifySchema, res.text);
    const rejected = new Set(parsed.sonuclar.filter((r) => !r.gecerli || (r.dogru != null && r.dogru !== questions[r.index]?.correctIndex)).map((r) => r.index));
    return questions.filter((_, i) => !rejected.has(i));
  } catch {
    return questions;
  }
}

export async function generateQuiz(opts: {
  userId: string;
  jobId: string;
  documentId: string;
  count: number;
  difficulty: Difficulty;
  types: QuestionType[];
  timeLimitMinutes: number | null;
  kind: "quiz" | "deneme" | "dogru_yanlis" | "acik_uclu";
  range: Range;
  progress: (p: number) => Promise<void>;
}) {
  const { userId, jobId, documentId, count, difficulty, types, range, progress } = opts;
  const { doc, note, batches } = await loadSourceBatches(userId, documentId, range);
  const counts = distribute(count, batches);
  const seen = new Set<string>();
  const questions: CleanQuestion[] = [];

  for (let i = 0; i < batches.length; i++) {
    const source = formatSources(batches[i]);
    const want = counts[i];
    const instruction = [
      `${want} soru üret.`,
      `Kullanılacak soru tipleri: ${types.join(", ")}.`,
      difficulty === "karisik" ? "Zorluk: kolay, orta ve zor soruları karıştır." : `Zorluk: ${DIFFICULTIES[difficulty]}.`,
    ].join("\n");
    let batchQs: CleanQuestion[] = [];
    for (let attempt = 0; attempt < 2 && batchQs.length < Math.ceil(want * 0.6); attempt++) {
      const res = await runGenerate(
        { task: "quiz", userId, jobId },
        { json: true, messages: [{ role: "user", content: `${note}${instruction}\n\nKAYNAK:\n${source}` }] },
      );
      const parsed = parseWith(QuizSchema, res.text);
      for (const raw of parsed.sorular) {
        const q = validateQuestion(raw, batches[i], types);
        if (!q || seen.has(norm(q.prompt))) continue;
        seen.add(norm(q.prompt));
        batchQs.push(q);
      }
    }
    batchQs = await verifyWithAI(userId, jobId, batchQs.slice(0, want), source);
    questions.push(...batchQs);
    await progress(10 + (85 * (i + 1)) / batches.length);
  }
  if (!questions.length) throw new AppError("Geçerli soru üretilemedi. Lütfen farklı ayarlarla tekrar dene.");

  const kindLabel = { quiz: "Quiz", deneme: "Deneme sınavı", dogru_yanlis: "Doğru / yanlış testi", acik_uclu: "Açık uçlu sorular" }[opts.kind];
  return sql.begin(async (tx) => {
    const [quiz] = await tx<{ id: string }[]>`
      insert into quizzes (user_id, document_id, title, kind, difficulty, question_types, time_limit_seconds, question_count)
      values (${userId}, ${documentId}, ${`${doc.title} — ${kindLabel}`}, ${opts.kind}, ${difficulty}, ${types},
              ${opts.timeLimitMinutes ? opts.timeLimitMinutes * 60 : null}, ${questions.length})
      returning id`;
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const [row] = await tx<{ id: string }[]>`
        insert into quiz_questions (quiz_id, user_id, position, type, prompt, correct_answer, explanation, source_page, topic, difficulty)
        values (${quiz.id}, ${userId}, ${i}, ${q.type}, ${q.prompt},
                ${q.correctIndex != null ? q.options[q.correctIndex] : q.sampleAnswer}, ${q.explanation}, ${q.sourcePage}, ${q.topic}, ${q.difficulty})
        returning id`;
      if (q.options.length) {
        const opts = q.options.map((text, j) => ({ question_id: row.id, position: j, label: "ABCDE"[j], text, is_correct: j === q.correctIndex }));
        await tx`insert into quiz_options ${tx(opts, "question_id", "position", "label", "text", "is_correct")}`;
      }
    }
    return quiz.id;
  });
}
