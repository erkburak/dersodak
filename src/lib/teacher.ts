import "server-only";
import { sql } from "./db";
import { runGenerate } from "./ai/router";
import { retrieve } from "./documents/retrieval";
import { formatSources } from "./documents/chunker";
import { sourceNote } from "./generators/common";
import { checkDailyBonuses } from "./gamification/points";
import { getCreditCost, refund, spend } from "./credits";
import type { ChatMessage } from "./ai/types";

export const TEACHER_MODES = {
  anlat: { label: "Bana anlat", instruction: "MOD: Bana anlat. Konuyu basitten karmaşığa, adım adım anlat. Sonunda anlayıp anlamadığını kontrol etmek için kısa bir soru sor." },
  soru_sorarak: { label: "Soru sorarak öğret", instruction: "MOD: Soru sorarak öğret (Sokratik). Doğrudan anlatma; her mesajda tek bir düşündürücü soru sor, öğrencinin cevabını değerlendir, gerekiyorsa ipucu ver." },
  sinava_hazirla: { label: "Sınava hazırla", instruction: "MOD: Sınava hazırla. Konunun sınavda nasıl sorulduğunu, kritik noktaları ve tuzakları anlat; sınav tarzında örnek soru ver ve çözümünü açıkla." },
  eksiklerimi_bul: { label: "Eksiklerimi bul", instruction: "MOD: Eksiklerimi bul. Öğrenciye kısa sorular sorarak hangi noktaları bilmediğini tespit et. Birkaç sorudan sonra güçlü ve eksik yönlerini özetle." },
  orneklerle: { label: "Örneklerle açıkla", instruction: "MOD: Örneklerle açıkla. Her kavramı en az bir somut, günlük hayattan veya sınav tarzı örnekle açıkla." },
  hizli_tekrar: { label: "Hızlı tekrar yaptır", instruction: "MOD: Hızlı tekrar. En önemli bilgileri kısa maddelerle hatırlat, ardından 3 hızlı soru sor." },
} as const;
export type TeacherMode = keyof typeof TEACHER_MODES;

export type Citation = { page: number; documentId: string };

export function extractCitations(text: string, documentId: string | null, maxPage: number | null): Citation[] {
  if (!documentId) return [];
  const pages = new Set<number>();
  for (const m of text.matchAll(/\[s\.\s*(\d+)(?:\s*[-–]\s*(\d+))?\]/gi)) {
    const p = Number(m[1]);
    if (!maxPage || p <= maxPage) pages.add(p);
  }
  return [...pages].sort((a, b) => a - b).map((page) => ({ page, documentId }));
}

export async function askTeacher(opts: { userId: string; userName: string | null; conversationId: string; message: string }) {
  const { userId, conversationId } = opts;
  const [conv] = await sql<{ id: string; document_id: string | null; mode: TeacherMode; page_count: number | null; doc_title: string | null; source_type: string | null }[]>`
    select c.id, c.document_id, c.mode, d.page_count, d.title as doc_title, d.source_type from ai_conversations c
    left join documents d on d.id = c.document_id
    where c.id = ${conversationId} and c.user_id = ${userId}`;
  if (!conv) throw new Error("Sohbet bulunamadı.");

  const cost = await getCreditCost("ogretmen");
  const txId = await spend(userId, "ogretmen", cost, null, "AI öğretmen mesajı");
  try {
    const history = await sql<{ role: "user" | "assistant"; content: string }[]>`
      select role, content from (
        select id, role, content from ai_messages where conversation_id = ${conversationId} order by id desc limit 12
      ) h order by id`;

    let sourceBlock = "";
    if (conv.document_id) {
      const query = [history.filter((h) => h.role === "user").slice(-1)[0]?.content, opts.message].filter(Boolean).join(" ");
      const chunks = await retrieve(userId, conv.document_id, query, 8);
      sourceBlock = `\n\n${sourceNote(conv.source_type)}KAYNAK ("${conv.doc_title}" kaynağından ilgili bölümler):\n${formatSources(chunks)}`;
    } else {
      sourceBlock = "\n\n(Bu sohbete bağlı bir belge yok. Genel bilgiyle yanıt veriyorsan bunu belirt.)";
    }

    const messages: ChatMessage[] = [
      ...history.map((h) => ({ role: h.role, content: h.content })),
      { role: "user", content: `${opts.message}${sourceBlock}` },
    ];
    const res = await runGenerate(
      { task: "ogretmen", userId },
      {
        messages,
        systemSuffix: `${TEACHER_MODES[conv.mode]?.instruction ?? ""}${opts.userName ? `\nÖğrencinin adı: ${opts.userName}.` : ""}`,
      },
    );
    const citations = extractCitations(res.text, conv.document_id, conv.page_count);
    await sql.begin(async (tx) => {
      await tx`insert into ai_messages (conversation_id, user_id, role, content) values (${conversationId}, ${userId}, 'user', ${opts.message})`;
      await tx`insert into ai_messages (conversation_id, user_id, role, content, citations) values (${conversationId}, ${userId}, 'assistant', ${res.text}, ${tx.json(citations)})`;
      await tx`update ai_conversations set updated_at = now() where id = ${conversationId}`;
      await tx`insert into study_sessions (user_id, activity, ref_id, duration_seconds) values (${userId}, 'ogretmen', ${conversationId}, 90)`;
    });
    await checkDailyBonuses(userId).catch((e) => console.error("Günlük bonus", e));
  } catch (e) {
    await refund(txId);
    throw e;
  }
}

export async function askDocument(opts: { userId: string; documentId: string; question: string }) {
  const cost = await getCreditCost("pdf_soru_cevap");
  const txId = await spend(opts.userId, "pdf_soru_cevap", cost, null, "Belgeye soru");
  try {
    const [doc] = await sql<{ page_count: number | null; source_type: string }[]>`select page_count, source_type from documents where id = ${opts.documentId} and user_id = ${opts.userId}`;
    const chunks = await retrieve(opts.userId, opts.documentId, opts.question, 6);
    const res = await runGenerate(
      { task: "pdf_soru_cevap", userId: opts.userId },
      { messages: [{ role: "user", content: `${sourceNote(doc?.source_type)}SORU: ${opts.question}\n\nKAYNAK:\n${formatSources(chunks)}` }] },
    );
    return { answer: res.text, citations: extractCitations(res.text, opts.documentId, doc?.page_count ?? null) };
  } catch (e) {
    await refund(txId);
    throw e;
  }
}
