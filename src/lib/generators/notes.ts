import "server-only";
import { sql } from "../db";
import { runGenerate } from "../ai/router";
import { formatSources } from "../documents/chunker";
import { AppError } from "../errors";
import { loadSourceBatches, type Range } from "./common";

export const NOTE_LEVELS = {
  hizli: { label: "Hızlı özet", instruction: "Seviye: HIZLI ÖZET. Yalnızca en önemli bilgileri kısa maddeler hâlinde ver. Detaylı anlatım bölümünü kısa tut. Toplam uzunluk bir-iki sayfayı geçmesin." },
  standart: { label: "Standart ders notu", instruction: "Seviye: STANDART DERS NOTU. Bir öğrencinin sınav öncesi tekrar edeceği dengeli bir not hazırla." },
  detayli: { label: "Detaylı konu anlatımı", instruction: "Seviye: DETAYLI KONU ANLATIMI. Konuyu baştan sona, örneklerle ve adım adım açıkla; hiçbir önemli ayrıntıyı atlama." },
} as const;
export type NoteLevel = keyof typeof NOTE_LEVELS;

function stripFence(md: string) {
  return md.replace(/^```(?:markdown|md)?\s*/i, "").replace(/```\s*$/, "").trim();
}

export async function generateNotes(opts: { userId: string; jobId: string; documentId: string; level: NoteLevel; range: Range; progress: (p: number) => Promise<void> }) {
  const { userId, jobId, documentId, level, range, progress } = opts;
  const { doc, note: videoNote, batches } = await loadSourceBatches(userId, documentId, range, 45000);
  const parts: string[] = [];
  for (let i = 0; i < batches.length; i++) {
    const part = batches.length > 1 ? `\nBu, uzun bir belgenin ${i + 1}/${batches.length}. bölümüdür; yalnızca bu bölümün notunu yaz.` : "";
    const res = await runGenerate(
      { task: "ders_notu", userId, jobId },
      { messages: [{ role: "user", content: `${videoNote}${NOTE_LEVELS[level].instruction}${part}\n\nKAYNAK:\n${formatSources(batches[i])}` }] },
    );
    const md = stripFence(res.text);
    if (md.length < 50) throw new AppError("Ders notu üretilemedi. Lütfen tekrar dene.");
    parts.push(md);
    await progress(10 + (85 * (i + 1)) / batches.length);
  }
  const title = `${doc.title} — ${NOTE_LEVELS[level].label}${range ? ` (s. ${range.from}-${range.to})` : ""}`;
  const [note] = await sql<{ id: string }[]>`
    insert into generated_notes (user_id, document_id, title, level, content_md)
    values (${userId}, ${documentId}, ${title}, ${level}, ${parts.join("\n\n---\n\n")})
    returning id`;
  return note.id;
}
