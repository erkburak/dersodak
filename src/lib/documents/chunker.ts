import type { ParsedPage } from "./parser";

export type Chunk = { index: number; pageStart: number; pageEnd: number; heading: string | null; content: string; tokens: number };

const HEADING = /^(\d+(\.\d+)*[.)]?\s+\S.{0,80}|(BÖLÜM|ÜNİTE|KONU|UNIT|CHAPTER)\b.{0,80}|[A-ZÇĞİÖŞÜ0-9 ,:'-]{6,80})$/u;

function detectHeading(text: string): string | null {
  for (const line of text.split("\n").slice(0, 6)) {
    const l = line.trim();
    if (l.length >= 4 && l.length <= 90 && HEADING.test(l)) return l;
  }
  return null;
}

/** TextChunker: sayfaları ~1800 karakterlik, sayfa aralığı korunan parçalara böler. */
export function chunkPages(pages: ParsedPage[], target = 1800): Chunk[] {
  const chunks: Chunk[] = [];
  let buf = "";
  let start = pages[0]?.page ?? 1;
  let end = start;
  let heading: string | null = null;

  const flush = () => {
    const content = buf.trim();
    if (content) {
      chunks.push({ index: chunks.length, pageStart: start, pageEnd: end, heading, content, tokens: Math.ceil(content.length / 4) });
    }
    buf = "";
    heading = null;
  };

  for (const p of pages) {
    const paras = p.text.split(/\n\s*\n/);
    let marked = false;
    for (const para of paras) {
      if (!para.trim()) continue;
      if (buf.length + para.length > target && buf.length > target * 0.4) {
        flush();
        start = p.page;
      }
      if (!buf) {
        start = p.page;
        heading = detectHeading(para);
      } else if (!marked) {
        // Kısa sayfalar (ör. slaytlar) aynı parçada birleşince kaynak sayfası belirsiz kalmasın.
        buf += `[Sayfa ${p.page}]\n`;
      }
      marked = true;
      // Çok uzun paragrafları böl
      if (para.length > target * 1.5) {
        for (let i = 0; i < para.length; i += target) {
          buf += para.slice(i, i + target);
          end = p.page;
          if (buf.length >= target) {
            flush();
            start = p.page;
          }
        }
        continue;
      }
      buf += para + "\n\n";
      end = p.page;
    }
  }
  flush();
  return chunks;
}

/** Parçaları model bağlamına sığacak gruplara ayırır (uzun belgeyi tek seferde göndermemek için). */
export function batchChunks<T extends { content: string }>(chunks: T[], maxChars = 40000): T[][] {
  const batches: T[][] = [];
  let cur: T[] = [];
  let size = 0;
  for (const c of chunks) {
    if (cur.length && size + c.content.length > maxChars) {
      batches.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(c);
    size += c.content.length;
  }
  if (cur.length) batches.push(cur);
  return batches;
}

export function formatSources(chunks: { page_start: number; page_end: number; heading?: string | null; content: string }[]): string {
  return chunks
    .map((c) => {
      const pages = c.page_start === c.page_end ? `Sayfa ${c.page_start}` : `Sayfa ${c.page_start}-${c.page_end}`;
      return `[${pages}]${c.heading ? ` ${c.heading}` : ""}\n${c.content}`;
    })
    .join("\n\n---\n\n");
}
