import "server-only";
import { sql } from "../db";
import { allChunks, type RetrievedChunk } from "../documents/retrieval";
import { batchChunks } from "../documents/chunker";
import { AppError } from "../errors";

export type Range = { from: number; to: number } | undefined;

/** Video kaynaklarında modelin "sayfa/belge" yerine "bölüm/video" demesi için ön not. */
export const VIDEO_SOURCE_NOTE =
  "NOT: Bu kaynak bir YouTube videosunun yazıya dökümüdür. \"Sayfa N\", videonun yaklaşık bir dakikalık N. bölümüdür. Kaynak etiketlerini yine [s. N] biçiminde yaz, ama metinde, sorularda ve açıklamalarda \"sayfa\" yerine \"bölüm\", \"belge/metin\" yerine \"video\" de. [d:ss] zaman etiketlerini metne kopyalama.\n\n";

export const sourceNote = (sourceType: string | null | undefined) => (sourceType === "youtube" ? VIDEO_SOURCE_NOTE : "");

export async function loadSourceBatches(userId: string, documentId: string, range: Range, maxChars = 40000) {
  const [doc] = await sql<{ title: string; status: string; page_count: number | null; source_type: string }[]>`
    select title, status, page_count, source_type from documents where id = ${documentId} and user_id = ${userId}`;
  if (!doc) throw new AppError("Belge bulunamadı.");
  if (doc.status !== "hazir") throw new AppError("Belge henüz hazır değil.");
  const chunks = await allChunks(userId, documentId, range);
  if (!chunks.length) throw new AppError("Seçilen aralıkta içerik bulunamadı.");
  return { doc, note: sourceNote(doc.source_type), batches: batchChunks<RetrievedChunk>(chunks, maxChars) };
}

/** Toplam sayıyı grupların uzunluğuyla orantılı dağıtır (her gruba en az 1). */
export function distribute(total: number, batches: { content: string }[][]): number[] {
  const sizes = batches.map((b) => b.reduce((s, c) => s + c.content.length, 0));
  const sum = sizes.reduce((a, b) => a + b, 0) || 1;
  const raw = sizes.map((s) => Math.max(1, Math.round((s / sum) * total)));
  let diff = total - raw.reduce((a, b) => a + b, 0);
  for (let i = 0; diff !== 0 && i < raw.length * 4; i++) {
    const idx = i % raw.length;
    if (diff > 0) { raw[idx]++; diff--; }
    else if (raw[idx] > 1) { raw[idx]--; diff++; }
  }
  return raw;
}

export function pageInRange(page: unknown, batch: { page_start: number; page_end: number }[]): number | null {
  const n = Number(page);
  if (!Number.isInteger(n)) return null;
  const min = Math.min(...batch.map((c) => c.page_start));
  const max = Math.max(...batch.map((c) => c.page_end));
  return n >= min && n <= max ? n : null;
}

export const norm = (s: string) => s.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
