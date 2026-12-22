import "server-only";
import { sql } from "../db";
import { runEmbed } from "../ai/router";

export type RetrievedChunk = { id: number; document_id: string; page_start: number; page_end: number; heading: string | null; content: string };

/**
 * RetrievalService: önce anlamsal arama (embedding varsa), yoksa Türkçe tam metin arama,
 * o da sonuç vermezse belgenin baştan parçaları.
 */
export async function retrieve(userId: string, documentId: string, query: string, k = 8): Promise<RetrievedChunk[]> {
  const [{ model }] = await sql<{ model: string | null }[]>`
    select max(embedding_model) as model from document_chunks where document_id = ${documentId} and user_id = ${userId} and embedding is not null`;

  if (model) {
    const emb = await runEmbed({ userId }, [query]);
    if (emb && emb.model === model) {
      const vec = `[${emb.vectors[0].join(",")}]`;
      const rows = await sql<RetrievedChunk[]>`
        select id, document_id, page_start, page_end, heading, content from document_chunks
        where document_id = ${documentId} and user_id = ${userId} and embedding_model = ${model}
        order by embedding operator(extensions.<=>) ${vec}::extensions.vector
        limit ${k}`;
      if (rows.length) return rows.sort((a, b) => a.page_start - b.page_start);
    }
  }

  const fts = await sql<RetrievedChunk[]>`
    select id, document_id, page_start, page_end, heading, content from document_chunks
    where document_id = ${documentId} and user_id = ${userId}
      and fts @@ websearch_to_tsquery('turkish', ${query})
    order by ts_rank(fts, websearch_to_tsquery('turkish', ${query})) desc
    limit ${k}`;
  if (fts.length >= 2) return fts.sort((a, b) => a.page_start - b.page_start);

  // Kelime kelime "veya" araması
  const words = query.toLocaleLowerCase("tr").match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  if (words.length) {
    const orQuery = words.slice(0, 12).join(" or ");
    const loose = await sql<RetrievedChunk[]>`
      select id, document_id, page_start, page_end, heading, content from document_chunks
      where document_id = ${documentId} and user_id = ${userId}
        and fts @@ websearch_to_tsquery('turkish', ${orQuery})
      order by ts_rank(fts, websearch_to_tsquery('turkish', ${orQuery})) desc
      limit ${k}`;
    if (loose.length) return loose.sort((a, b) => a.page_start - b.page_start);
  }

  return sql<RetrievedChunk[]>`
    select id, document_id, page_start, page_end, heading, content from document_chunks
    where document_id = ${documentId} and user_id = ${userId}
    order by chunk_index limit ${Math.min(k, 5)}`;
}

/** Bir belgenin (isteğe bağlı sayfa aralığındaki) tüm parçaları. */
export async function allChunks(userId: string, documentId: string, range?: { from: number; to: number }) {
  return sql<RetrievedChunk[]>`
    select id, document_id, page_start, page_end, heading, content from document_chunks
    where document_id = ${documentId} and user_id = ${userId}
      ${range ? sql`and page_end >= ${range.from} and page_start <= ${range.to}` : sql``}
    order by chunk_index`;
}
