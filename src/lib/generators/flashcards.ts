import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { runGenerate } from "../ai/router";
import { parseWith } from "../ai/json";
import { formatSources } from "../documents/chunker";
import { AppError } from "../errors";
import { distribute, loadSourceBatches, norm, pageInRange, type Range } from "./common";

const CardSchema = z.object({
  kartlar: z.array(
    z.object({
      on: z.string().min(2),
      arka: z.string().min(1),
      aciklama: z.string().optional().nullable(),
      kaynak_sayfa: z.unknown().optional(),
      konu: z.string().optional().nullable(),
    }),
  ),
});

export async function generateFlashcards(opts: { userId: string; jobId: string; documentId: string; count: number; range: Range; progress: (p: number) => Promise<void> }) {
  const { userId, jobId, documentId, count, range, progress } = opts;
  const { doc, note, batches } = await loadSourceBatches(userId, documentId, range);
  const counts = distribute(count, batches);
  const seen = new Set<string>();
  const cards: { front: string; back: string; explanation: string | null; source_page: number | null; topic: string | null }[] = [];

  for (let i = 0; i < batches.length; i++) {
    const res = await runGenerate(
      { task: "flashcard", userId, jobId },
      { json: true, messages: [{ role: "user", content: `${note}${counts[i]} adet bilgi kartı üret.\n\nKAYNAK:\n${formatSources(batches[i])}` }] },
    );
    const parsed = parseWith(CardSchema, res.text);
    for (const k of parsed.kartlar.slice(0, counts[i] + 2)) {
      const key = norm(k.on);
      if (seen.has(key)) continue;
      seen.add(key);
      cards.push({
        front: k.on.trim().slice(0, 500),
        back: k.arka.trim().slice(0, 1500),
        explanation: k.aciklama?.trim().slice(0, 1500) || null,
        source_page: pageInRange(k.kaynak_sayfa, batches[i]),
        topic: k.konu?.trim().slice(0, 120) || null,
      });
    }
    await progress(10 + (80 * (i + 1)) / batches.length);
  }
  if (!cards.length) throw new AppError("Bilgi kartı üretilemedi. Lütfen tekrar dene.");

  return sql.begin(async (tx) => {
    const [set] = await tx<{ id: string }[]>`
      insert into flashcard_sets (user_id, document_id, title)
      values (${userId}, ${documentId}, ${`${doc.title} — Bilgi kartları`}) returning id`;
    const rows = cards.slice(0, count).map((c, i) => ({ ...c, set_id: set.id, user_id: userId, position: i }));
    await tx`insert into flashcards ${tx(rows, "set_id", "user_id", "position", "front", "back", "explanation", "source_page", "topic")}`;
    return set.id;
  });
}
