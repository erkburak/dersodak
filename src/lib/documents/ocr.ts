import "server-only";
import { runGenerate } from "../ai/router";
import type { ContentPart } from "../ai/types";
import { AppError } from "../errors";
import type { SlideImage } from "./pptx";

/** Yapay zekâyla okunacak bölüm: tek görsel, fotoğraf dizisi, PDF'in taranmış sayfaları ya da yalnızca resimden oluşan slaytlar. */
export type OcrPlan =
  | { kind: "gorsel"; count: 1 }
  | { kind: "foto"; count: number; photos: Buffer[] }
  | { kind: "pdf"; count: number; pages: number[] }
  | { kind: "slayt"; count: number; slides: { page: number; images: SlideImage[] }[] };

export type OcrResult = { texts: Map<number, string>; unread: number[] };
type Ctx = { userId: string; jobId: string };

const PAGES_PER_CALL = 4;
const MAX_CALL_BYTES = 10 * 1024 * 1024;
const CONCURRENCY = 4;
const EMPTY = "[BOŞ]";

const isTruncated = (reason?: string) => /^(max_tokens|length)$/i.test(reason ?? "");
const cleanText = (t: string) => (t.trim() === EMPTY ? "" : t.replaceAll(EMPTY, "").trim());

async function read(ctx: Ctx, content: ContentPart[]) {
  const res = await runGenerate({ task: "ocr", ...ctx }, { messages: [{ role: "user", content }] });
  return { text: res.text.trim(), truncated: isTruncated(res.finishReason) };
}

async function pool<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  }));
}

export async function readImage(ctx: Ctx, buffer: Buffer, mime: string): Promise<string> {
  const { text } = await read(ctx, [
    { type: "image", mimeType: mime, data: buffer.toString("base64") },
    { type: "text", text: "Görseldeki metni çıkar." },
  ]);
  if (text.length < 20) throw new AppError("Görselde okunabilir metin bulunamadı.");
  return text;
}

/** Çoğu sayfa okunamadıysa işi başarısız sayar (kredi iade edilir); azı okunamadıysa kullanıcıya bildirilir. */
function finish(texts: Map<number, string>, unread: number[], total: number, lastError: unknown): OcrResult {
  if (unread.length > total / 2) {
    if (lastError instanceof AppError) throw lastError;
    throw new AppError("Taranmış sayfaların çoğu okunamadı. Kredin iade edildi; daha net bir taramayla tekrar deneyebilirsin.");
  }
  return { texts, unread: unread.sort((a, b) => a - b) };
}

/** Taranmış PDF sayfalarını küçük alt PDF'lere bölüp okur; sayfa numaraları işaretleyicilerle korunur. */
export async function readPdfPages(ctx: Ctx, buffer: Buffer, pages: number[], progress: (ratio: number) => Promise<void>): Promise<OcrResult> {
  const { PDFDocument } = await import("@cantoo/pdf-lib");
  const src = await PDFDocument.load(new Uint8Array(buffer), { password: "", updateMetadata: false }).catch(() => {
    throw new AppError("Bu PDF şifreli veya bozuk olduğu için taranmış sayfaları okunamadı. Şifresini kaldırıp yeniden yüklemeyi dene.");
  });
  const subPdf = async (nums: number[]) => {
    const out = await PDFDocument.create();
    for (const p of await out.copyPages(src, nums.map((n) => n - 1))) out.addPage(p);
    return Buffer.from(await out.save());
  };

  const texts = new Map<number, string>();
  const unread: number[] = [];
  let lastError: unknown = null;
  let done = 0;

  const readBatch = async (nums: number[]): Promise<void> => {
    const pdf = await subPdf(nums);
    // Yüksek çözünürlüklü taramalarda istek boyutu sınırını aşmamak için ikiye böl.
    if (nums.length > 1 && pdf.length > MAX_CALL_BYTES) {
      const mid = Math.ceil(nums.length / 2);
      await readBatch(nums.slice(0, mid));
      await readBatch(nums.slice(mid));
      return;
    }
    const instruction = nums.length === 1
      ? `Bu sayfadaki metni çıkar. Sayfa boşsa yalnızca ${EMPTY} yaz.`
      : `Bu belgede ${nums.length} sayfa var. Her sayfanın metninden önce ayrı bir satıra <<<SAYFA 1>>>, <<<SAYFA 2>>> ... biçiminde işaret koy. Sayfanın üzerinde basılı numarayı değil, belgedeki sırasını (1-${nums.length}) kullan. Hiçbir sayfayı atlama; boş sayfa için işaretin altına ${EMPTY} yaz.`;
    let found = new Set<number>();
    try {
      const { text, truncated } = await read(ctx, [{ type: "pdf", data: pdf.toString("base64") }, { type: "text", text: instruction }]);
      if (nums.length === 1) {
        texts.set(nums[0], cleanText(text.replace(/<<<SAYFA \d+>>>/g, "")));
        if (truncated) unread.push(nums[0]);
        return;
      }
      const parts = text.split(/<<<\s*SAYFA\s+(\d+)\s*>>>/i);
      const seen: number[] = [];
      for (let i = 1; i < parts.length; i += 2) {
        const idx = Number(parts[i]);
        if (idx < 1 || idx > nums.length || seen.includes(idx)) continue;
        seen.push(idx);
        texts.set(nums[idx - 1], cleanText(parts[i + 1] ?? ""));
      }
      // Çıktı sınırına takıldıysa son sayfa yarımdır; tek başına yeniden okunur.
      if (truncated) seen.pop();
      found = new Set(seen.map((idx) => nums[idx - 1]));
    } catch (e) {
      lastError = e;
      if (nums.length === 1) {
        unread.push(nums[0]);
        return;
      }
    }
    for (const n of nums.filter((x) => !found.has(x))) await readBatch([n]);
  };

  const batches: number[][] = [];
  for (let i = 0; i < pages.length; i += PAGES_PER_CALL) batches.push(pages.slice(i, i + PAGES_PER_CALL));
  await pool(batches, async (b) => {
    await readBatch(b);
    done += b.length;
    await progress(done / pages.length);
  });
  return finish(texts, unread, pages.length, lastError);
}

const UNREADABLE = "[okunamadı]";

/** Fotoğrafları tek tek, tam çözünürlükte okur; el yazısı ve küçük yazılarda toplu okumadan daha güvenilirdir. */
export async function readPhotos(ctx: Ctx, photos: Buffer[], progress: (ratio: number) => Promise<void>): Promise<OcrResult> {
  const texts = new Map<number, string>();
  const unread: number[] = [];
  let lastError: unknown = null;
  let done = 0;
  await pool(photos.map((data, i) => ({ data, no: i + 1 })), async ({ data, no }) => {
    try {
      const { text, truncated } = await read(ctx, [
        { type: "image", mimeType: "image/jpeg", data: data.toString("base64") },
        { type: "text", text: `Bu, bir öğrencinin çektiği ders materyali fotoğrafı (defter, kitap, tahta, test veya çıktı olabilir). Fotoğraf yan ya da eğik olabilir; yazının yönüne göre oku. Metni ve ders içeriği taşıyan şekilleri çıkar. Okunacak ders içeriği yoksa yalnızca ${EMPTY} yaz.` },
      ]);
      const content = cleanText(text);
      const readable = content.replaceAll(UNREADABLE, "").trim().length >= 20;
      texts.set(no, readable ? content : "");
      // Tek bir kelime bile okunamadıysa öğrenci bilsin; eksik bilgiyle çalışmasın.
      if (truncated || !readable || content.includes(UNREADABLE)) unread.push(no);
    } catch (e) {
      lastError = e;
      unread.push(no);
    }
    done++;
    await progress(done / photos.length);
  });
  if (![...texts.values()].some(Boolean)) {
    if (lastError instanceof AppError) throw lastError;
    throw new AppError("Fotoğraflarda okunabilir ders içeriği bulunamadı. Kredin iade edildi; sayfayı daha yakından, iyi ışıkta ve net çekip tekrar dene.");
  }
  return { texts, unread: unread.sort((a, b) => a - b) };
}

/** Yalnızca resimden oluşan slaytların görsellerini okur. */
export async function readSlides(ctx: Ctx, slides: { page: number; images: SlideImage[] }[], progress: (ratio: number) => Promise<void>): Promise<OcrResult> {
  const texts = new Map<number, string>();
  const unread: number[] = [];
  let lastError: unknown = null;
  let done = 0;
  await pool(slides, async (s) => {
    try {
      const { text, truncated } = await read(ctx, [
        ...s.images.map((im): ContentPart => ({ type: "image", mimeType: im.mime, data: im.data.toString("base64") })),
        { type: "text", text: `Bunlar bir sunum slaytındaki görseller. İçlerindeki metni sırayla çıkar. Hiç metin veya ders içeriği yoksa yalnızca ${EMPTY} yaz.` },
      ]);
      texts.set(s.page, cleanText(text));
      if (truncated) unread.push(s.page);
    } catch (e) {
      lastError = e;
      unread.push(s.page);
    }
    done++;
    await progress(done / slides.length);
  });
  return finish(texts, unread, slides.length, lastError);
}
