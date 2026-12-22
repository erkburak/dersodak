import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { runGenerate } from "../ai/router";
import { parseWith } from "../ai/json";
import { formatSources } from "../documents/chunker";
import { AppError } from "../errors";
import { loadSourceBatches, norm, type Range } from "./common";
import { validateQuestion } from "./quiz";

export const BOOKLET_THEMES = {
  minimal: { label: "Minimal", desc: "Sade, bol boşluklu" },
  akademik: { label: "Akademik", desc: "Serif yazı, numaralı başlıklar" },
  sinav: { label: "Sınav odaklı", desc: "Önemli bilgiler ve testler öne çıkar" },
  renkli: { label: "Renkli çalışma defteri", desc: "Renkli kutular, defter hissi" },
} as const;
export type BookletTheme = keyof typeof BOOKLET_THEMES;

const RawSection = z.object({
  baslik: z.string().min(1),
  anlatim: z.string().default(""),
  onemli_bilgiler: z.array(z.coerce.string()).default([]),
  formuller: z.array(z.object({ ad: z.string().default(""), formul: z.string(), aciklama: z.string().optional().nullable() })).default([]),
  ornekler: z.array(z.object({ soru: z.string(), cozum: z.string() })).default([]),
  sik_karistirilanlar: z.array(z.coerce.string()).default([]),
  ek_bilgi: z.string().optional().nullable(),
  kartlar: z.array(z.object({ on: z.string(), arka: z.string() })).default([]),
  sorular: z.array(z.unknown()).default([]),
});
const BookletSchema = z.object({ bolumler: z.array(RawSection) });

const QuestionInput = z.object({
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

export type BookletQuestion = { soru: string; secenekler: string[]; dogru: number; aciklama: string | null; kaynak_sayfa: number | null };
export type BookletSection = {
  baslik: string;
  anlatim: string;
  onemli_bilgiler: string[];
  formuller: { ad: string; formul: string; aciklama: string | null }[];
  ornekler: { soru: string; cozum: string }[];
  sik_karistirilanlar: string[];
  ek_bilgi: string | null;
  kartlar: { on: string; arka: string }[];
  sorular: BookletQuestion[];
};
export type BookletContent = { alt_baslik: string; kaynak: string; bolumler: BookletSection[] };

const clip = (s: string, n: number) => s.trim().slice(0, n);

export async function generateBooklet(opts: {
  userId: string;
  jobId: string;
  documentId: string;
  theme: BookletTheme;
  questionsPerSection: number;
  range: Range;
  progress: (p: number) => Promise<void>;
}) {
  const { userId, jobId, documentId, theme, questionsPerSection, range, progress } = opts;
  const { doc, note, batches } = await loadSourceBatches(userId, documentId, range, 30000);
  const [analysis] = await sql<{ topics: { baslik: string; sayfa_baslangic: number | null; sayfa_bitis: number | null }[] }[]>`
    select topics from document_analyses where document_id = ${documentId} and user_id = ${userId}`;
  const topics = analysis?.topics ?? [];

  const sections: BookletSection[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    const min = Math.min(...batch.map((c) => c.page_start));
    const max = Math.max(...batch.map((c) => c.page_end));
    const inBatch = topics.filter((t) => t.sayfa_baslangic && t.sayfa_baslangic >= min && t.sayfa_baslangic <= max).map((t) => `- ${t.baslik} (s. ${t.sayfa_baslangic}${t.sayfa_bitis ? `-${t.sayfa_bitis}` : ""})`);
    const instruction = [
      inBatch.length
        ? `Bu kaynak bölümündeki konular:\n${inBatch.join("\n")}\nHer konu için bir kitapçık bölümü yaz (birbirine çok yakın konuları birleştirebilirsin).`
        : "Bu kaynak bölümündeki ana konuları belirle ve her biri için bir kitapçık bölümü yaz.",
      `Her bölümde ${questionsPerSection} test sorusu, 3-6 bilgi kartı ve kaynakta varsa 1-2 çözümlü örnek olsun.`,
      theme === "sinav" ? "Kitapçık sınav odaklı: önemli bilgileri ve sık karıştırılan noktaları özellikle vurgula." : "",
    ]
      .filter(Boolean)
      .join("\n");

    const res = await runGenerate(
      { task: "kitapcik", userId, jobId },
      { json: true, messages: [{ role: "user", content: `${note}${instruction}\n\nKAYNAK:\n${formatSources(batch)}` }] },
    );
    const parsed = parseWith(BookletSchema, res.text);
    for (const raw of parsed.bolumler) {
      const questions: BookletQuestion[] = [];
      for (const q of raw.sorular) {
        const input = QuestionInput.safeParse(q);
        if (!input.success) continue;
        const clean = validateQuestion(input.data, batch, ["coktan_secmeli", "dogru_yanlis"]);
        if (!clean || clean.correctIndex == null || seen.has(norm(clean.prompt))) continue;
        seen.add(norm(clean.prompt));
        questions.push({ soru: clean.prompt, secenekler: clean.options, dogru: clean.correctIndex, aciklama: clean.explanation, kaynak_sayfa: clean.sourcePage });
      }
      const anlatim = clip(raw.anlatim, 20000);
      if (!anlatim && !raw.onemli_bilgiler.length) continue;
      sections.push({
        baslik: clip(raw.baslik, 160),
        anlatim,
        onemli_bilgiler: raw.onemli_bilgiler.map((s) => clip(s, 600)).filter(Boolean).slice(0, 15),
        formuller: raw.formuller.filter((f) => f.formul.trim()).slice(0, 15).map((f) => ({ ad: clip(f.ad, 120), formul: clip(f.formul, 400), aciklama: f.aciklama ? clip(f.aciklama, 600) : null })),
        ornekler: raw.ornekler.filter((o) => o.soru.trim() && o.cozum.trim()).slice(0, 4).map((o) => ({ soru: clip(o.soru, 1500), cozum: clip(o.cozum, 3000) })),
        sik_karistirilanlar: raw.sik_karistirilanlar.map((s) => clip(s, 600)).filter(Boolean).slice(0, 10),
        ek_bilgi: raw.ek_bilgi?.trim() ? clip(raw.ek_bilgi, 2000) : null,
        kartlar: raw.kartlar.filter((k) => k.on.trim() && k.arka.trim()).slice(0, 8).map((k) => ({ on: clip(k.on, 300), arka: clip(k.arka, 600) })),
        sorular: questions.slice(0, questionsPerSection + 2),
      });
    }
    await progress(10 + (85 * (i + 1)) / batches.length);
  }
  if (!sections.length) throw new AppError("Kitapçık oluşturulamadı. Lütfen tekrar dene.");

  const [src] = await sql<{ source_type: string }[]>`select source_type from documents where id = ${documentId}`;
  const content: BookletContent = {
    alt_baslik: range ? `${src?.source_type === "youtube" ? "Bölüm" : "Sayfa"} ${range.from}-${range.to}` : "Çalışma kitapçığı",
    kaynak: doc.title,
    bolumler: sections,
  };
  const [row] = await sql<{ id: string }[]>`
    insert into study_booklets (user_id, document_id, title, theme, content)
    values (${userId}, ${documentId}, ${doc.title}, ${theme}, ${sql.json(content as never)})
    returning id`;
  return row.id;
}
