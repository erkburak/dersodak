import "server-only";
import { AppError } from "../errors";
import { isImage, MAX_PHOTOS, PPTX_MIME } from "./formats";
import type { OcrPlan } from "./ocr";
import { parsePptx } from "./pptx";

export type ParsedPage = { page: number; text: string };

function clean(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Sayfa yapısı olmayan metni ~3000 karakterlik "sayfalara" böler (paragraf sınırında). */
function paginate(text: string, size = 3000): ParsedPage[] {
  const paras = clean(text).split(/\n\s*\n/);
  const pages: ParsedPage[] = [];
  let buf = "";
  for (const p of paras) {
    if (buf && buf.length + p.length > size) {
      pages.push({ page: pages.length + 1, text: buf.trim() });
      buf = "";
    }
    buf += p + "\n\n";
  }
  if (buf.trim()) pages.push({ page: pages.length + 1, text: buf.trim() });
  return pages;
}

export type ParsedDocument = { pages: ParsedPage[]; ocr: OcrPlan | null };

/** Sayfada bundan az karakter varsa ve sayfayı görüntü kaplıyorsa taranmış sayılır. */
const MIN_PAGE_CHARS = 40;

async function parsePdf(buffer: Buffer): Promise<ParsedDocument> {
  const { extractText, getDocumentProxy, inspectPages } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer)).catch((e: unknown) => {
    const locked = e instanceof Error && e.name === "PasswordException";
    throw new AppError(locked ? "Bu PDF şifreli. Şifresini kaldırıp yeniden yükle." : "Bu PDF açılamadı; dosya bozuk olabilir.");
  });
  try {
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = text.map((t, i) => ({ page: i + 1, text: clean(t) }));
    const sparse = pages.filter((p) => p.text.length < MIN_PAGE_CHARS).map((p) => p.page);
    if (!sparse.length) return { pages, ocr: null };
    const { pages: info } = await inspectPages(pdf, { pages: sparse });
    // Metni çizgilere dönüştürülmüş PDF'lerde görüntü de metin de yoktur; belgenin tamamı böyleyse yine okunur.
    const outlined = sparse.length === pages.length && info.every((x) => !x.imageCount);
    const scanned = sparse.filter((_, i) => outlined || info[i].imageCoverage >= 0.3);
    return { pages, ocr: scanned.length ? { kind: "pdf", count: scanned.length, pages: scanned } : null };
  } finally {
    await pdf.loadingTask.destroy().catch(() => {});
  }
}

/** Fotoğraflardan oluşturulan PDF'in içindeki özgün JPEG'leri sayfa sırasıyla çıkarır. */
export async function parsePhotos(buffer: Buffer): Promise<ParsedDocument> {
  const { PDFDocument, PDFDict, PDFName, PDFRawStream } = await import("@cantoo/pdf-lib");
  const invalid = () => new AppError("Fotoğraflar açılamadı. Lütfen yeniden ekleyip tekrar dene.");
  const pdf = await PDFDocument.load(new Uint8Array(buffer), { updateMetadata: false }).catch(() => { throw invalid(); });
  const photos = pdf.getPages().map((page) => {
    const images = page.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    const image = images?.keys().map((k) => images.lookup(k)).find((o) => o instanceof PDFRawStream && o.dict.get(PDFName.of("Filter")) === PDFName.of("DCTDecode"));
    if (!(image instanceof PDFRawStream)) throw invalid();
    return Buffer.from(image.getContents());
  });
  if (!photos.length || photos.length > MAX_PHOTOS) throw new AppError(`Tek seferde en fazla ${MAX_PHOTOS} fotoğraf ekleyebilirsin.`);
  return { pages: photos.map((_, i) => ({ page: i + 1, text: "" })), ocr: { kind: "foto", count: photos.length, photos } };
}

/** DocumentParser: dosyayı sayfa numaralı düz metne çevirir; metni olmayan taranmış sayfaları `ocr` planında bildirir. */
export async function parseDocument(buffer: Buffer, mime: string): Promise<ParsedDocument> {
  if (isImage(mime)) return { pages: [], ocr: { kind: "gorsel", count: 1 } };
  if (mime === "application/pdf") return parsePdf(buffer);
  if (mime === PPTX_MIME) {
    const slides = parsePptx(buffer);
    if (!slides.length) throw new AppError("Bu sunumda slayt bulunamadı.");
    const scanned = slides.filter((s) => s.text.length < MIN_PAGE_CHARS && s.images.length);
    return {
      pages: slides.map((s) => ({ page: s.page, text: clean(s.text) })),
      ocr: scanned.length ? { kind: "slayt", count: scanned.length, slides: scanned } : null,
    };
  }
  if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer }).catch(() => {
      throw new AppError("Bu Word dosyası açılamadı; dosya bozuk veya şifreli olabilir.");
    });
    return { pages: paginate(value), ocr: null };
  }
  if (mime === "text/plain" || mime === "text/markdown") return { pages: paginate(buffer.toString("utf8")), ocr: null };
  throw new AppError("Bu dosya biçimi desteklenmiyor.");
}
