import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { runEmbed, runGenerate } from "../ai/router";
import { parseWith } from "../ai/json";
import { AppError } from "../errors";
import type { ParsedDocument, ParsedPage } from "./parser";
import { readImage, readPdfPages, readPhotos, readSlides, type OcrResult } from "./ocr";
import { batchChunks, chunkPages, formatSources } from "./chunker";
import type { JobResult } from "../jobs";

const AnalysisSchema = z.object({
  ozet: z.string().min(20),
  konular: z
    .array(
      z.object({
        baslik: z.string().min(1),
        aciklama: z.string().optional().nullable(),
        sayfa_baslangic: z.coerce.number().int().optional().nullable(),
        sayfa_bitis: z.coerce.number().int().optional().nullable(),
        baslangic_sn: z.coerce.number().optional().nullable(),
      }),
    )
    .default([]),
  sinav: z.string().optional().nullable(),
});

type Analysis = z.infer<typeof AnalysisSchema>;

const VIDEO_NOTE = "Bu kaynak bir YouTube videosunun yazıya dökümüdür. \"Sayfa N\" videonun yaklaşık bir dakikalık N. bölümüdür; konu başlıklarının sayfa aralıkları bu bölüm numaralarıdır. Özette \"belge\" yerine \"video\" de. Metindeki [d:ss] etiketleri konuşmanın videodaki zamanıdır; her konu için konunun başladığı anı \"baslangic_sn\" alanına saniye olarak ekle.\n\n";

async function analyze(userId: string, jobId: string, chunks: { page_start: number; page_end: number; heading: string | null; content: string }[], onProgress: (p: number) => Promise<void>, isVideo = false): Promise<Analysis> {
  const batches = batchChunks(chunks, 40000);
  const partials: Analysis[] = [];
  for (let i = 0; i < batches.length; i++) {
    const note = batches.length > 1 ? `Bu, uzun bir belgenin ${i + 1}/${batches.length}. bölümüdür.\n\n` : "";
    const res = await runGenerate(
      { task: "belge_analizi", userId, jobId },
      { json: true, messages: [{ role: "user", content: `${isVideo ? VIDEO_NOTE : ""}${note}KAYNAK:\n${formatSources(batches[i])}` }] },
    );
    partials.push(parseWith(AnalysisSchema, res.text));
    await onProgress(40 + (50 * (i + 1)) / batches.length);
  }
  if (partials.length === 1) return partials[0];

  // Bölüm özetlerini birleştir (küçük girdi)
  const combined = partials.map((p, i) => `Bölüm ${i + 1} özeti:\n${p.ozet}`).join("\n\n");
  const res = await runGenerate(
    { task: "belge_analizi", userId, jobId },
    {
      json: true,
      messages: [{ role: "user", content: `${isVideo ? VIDEO_NOTE : ""}Aşağıda uzun bir kaynağın bölüm özetleri var. Bunları tek, tutarlı bir özete dönüştür. Konular alanını boş dizi olarak bırakabilirsin.\n\n${combined}` }],
    },
  );
  const final = parseWith(AnalysisSchema, res.text);
  return { ozet: final.ozet, konular: partials.flatMap((p) => p.konular), sinav: final.sinav ?? partials[0].sinav };
}

export type SourcePage = ParsedPage & { startSec?: number; endSec?: number };

const pageList = (nums: number[]) => (nums.length > 12 ? `${nums.slice(0, 12).join(", ")} ve ${nums.length - 12} tane daha` : nums.join(", "));

/** Belge işleme hattı: (gerekirse) OCR → sayfalar → parçalar → embedding → AI analiz. */
export async function processDocument(opts: {
  userId: string;
  documentId: string;
  jobId: string;
  buffer: Buffer;
  mime: string;
  parsed: ParsedDocument;
  /** false: kullanıcı taranmış sayfaları atlayıp yalnızca metinli sayfalarla devam etmeyi seçti. */
  readScanned: boolean;
  progress: (p: number) => Promise<void>;
}): Promise<JobResult> {
  const { userId, documentId, jobId, buffer, mime, parsed, progress } = opts;
  return withDocumentStatus(documentId, async () => {
    const ctx = { userId, jobId };
    const { ocr } = parsed;
    let pages = parsed.pages;
    let notice: string | null = null;
    const start = ocr && opts.readScanned && ocr.kind !== "gorsel" ? 35 : 15;
    if (ocr?.kind === "gorsel") {
      pages = [{ page: 1, text: await readImage(ctx, buffer, mime) }];
    } else if (ocr && opts.readScanned) {
      const onRead = (ratio: number) => progress(5 + ratio * (start - 5));
      const res: OcrResult = ocr.kind === "foto" ? await readPhotos(ctx, ocr.photos, onRead)
        : ocr.kind === "pdf" ? await readPdfPages(ctx, buffer, ocr.pages, onRead) : await readSlides(ctx, ocr.slides, onRead);
      pages = pages.map((p) => (res.texts.has(p.page) ? { page: p.page, text: [p.text, res.texts.get(p.page)].filter(Boolean).join("\n\n") } : p));
      if (res.unread.length) notice = ocr.kind === "foto"
        ? `Okunamayan yerler var: ${pageList(res.unread)}. fotoğraf. Eksik kalmaması için ${res.unread.length > 1 ? "bu sayfaları" : "bu sayfayı"} daha yakından ve net çekip yeniden ekleyebilirsin.`
        : `Şu sayfalar tam okunamadı: ${pageList(res.unread)}. Üretilen materyallerde bu sayfaların içeriği eksik olabilir.`;
    } else if (ocr && ocr.kind !== "foto") {
      const skipped = ocr.kind === "pdf" ? ocr.pages : ocr.slides.map((s) => s.page);
      notice = `Taranmış sayfalar isteğinle atlandı: ${pageList(skipped)}. Materyaller diğer sayfalardan oluşturulur.`;
    }
    await progress(start);
    const result = await indexAndAnalyze({ userId, documentId, jobId, pages, progress: (p) => progress(Math.max(p, start)) });
    if (notice) await sql`update documents set error_message = ${notice} where id = ${documentId}`;
    return result;
  });
}

/** Belgenin durumunu işleme süresince günceller; hata olursa kullanıcıya gösterilecek mesajı yazar. */
export async function withDocumentStatus(documentId: string, work: () => Promise<JobResult>): Promise<JobResult> {
  await sql`update documents set status = 'isleniyor', error_message = null where id = ${documentId}`;
  try {
    return await work();
  } catch (e) {
    const message = e instanceof AppError ? e.message : "Belge işlenemedi. Lütfen tekrar dene.";
    await sql`update documents set status = 'hata', error_message = ${message} where id = ${documentId}`;
    throw e;
  }
}

/** Ortak hat: sayfaları kaydeder, parçalara böler, embedding üretir ve belgeyi analiz eder. */
export async function indexAndAnalyze(opts: {
  userId: string;
  documentId: string;
  jobId: string;
  pages: SourcePage[];
  progress: (p: number) => Promise<void>;
  durationSec?: number | null;
  isVideo?: boolean;
}): Promise<JobResult> {
  const { userId, documentId, jobId, pages, progress } = opts;
  await sql.begin(async (tx) => {
    await tx`delete from document_pages where document_id = ${documentId}`;
    await tx`delete from document_chunks where document_id = ${documentId}`;
    const pageRows = pages
      .filter((p) => p.text)
      .map((p) => ({ document_id: documentId, user_id: userId, page_number: p.page, content: p.text, start_sec: p.startSec ?? null, end_sec: p.endSec ?? null }));
    for (let i = 0; i < pageRows.length; i += 500) {
      await tx`insert into document_pages ${tx(pageRows.slice(i, i + 500), "document_id", "user_id", "page_number", "content", "start_sec", "end_sec")}`;
    }
    const chunkRows = chunkPages(pages).map((c) => ({
      document_id: documentId, user_id: userId, chunk_index: c.index, page_start: c.pageStart, page_end: c.pageEnd,
      heading: c.heading, content: c.content, token_estimate: c.tokens,
    }));
    for (let i = 0; i < chunkRows.length; i += 300) {
      await tx`insert into document_chunks ${tx(chunkRows.slice(i, i + 300), "document_id", "user_id", "chunk_index", "page_start", "page_end", "heading", "content", "token_estimate")}`;
    }
  });
  await progress(25);

  const chunks = await sql<{ id: number; page_start: number; page_end: number; heading: string | null; content: string }[]>`
    select id, page_start, page_end, heading, content from document_chunks where document_id = ${documentId} order by chunk_index`;
  if (!chunks.length) throw new AppError("Belgede işlenebilir metin bulunamadı.");

  // Embedding (isteğe bağlı; yapılandırılmamışsa tam metin arama kullanılır)
  const emb = await runEmbed({ userId, jobId }, chunks.map((c) => `${c.heading ?? ""}\n${c.content}`.slice(0, 8000)));
  if (emb) {
    await sql.begin(async (tx) => {
      for (let i = 0; i < chunks.length; i++) {
        await tx`update document_chunks set embedding = ${`[${emb.vectors[i].join(",")}]`}::extensions.vector, embedding_model = ${emb.model} where id = ${chunks[i].id}`;
      }
    });
  }
  await progress(40);

  const analysis = await analyze(userId, jobId, chunks, progress, opts.isVideo);
  const pageCount = pages.length;
  const konular = analysis.konular
    .slice(0, 40)
    .map((k) => ({
      baslik: k.baslik.slice(0, 160),
      aciklama: k.aciklama ?? null,
      sayfa_baslangic: k.sayfa_baslangic && k.sayfa_baslangic >= 1 && k.sayfa_baslangic <= pageCount ? k.sayfa_baslangic : null,
      sayfa_bitis: k.sayfa_bitis && k.sayfa_bitis >= 1 && k.sayfa_bitis <= pageCount ? k.sayfa_bitis : null,
      ...(opts.isVideo && k.baslangic_sn != null && k.baslangic_sn >= 0 && (!opts.durationSec || k.baslangic_sn <= opts.durationSec)
        ? { baslangic_sn: Math.round(k.baslangic_sn) }
        : {}),
    }));
  await sql`
    insert into document_analyses (document_id, user_id, summary, topics, suggested_exam)
    values (${documentId}, ${userId}, ${analysis.ozet}, ${sql.json(konular)}, ${analysis.sinav ?? null})
    on conflict (document_id) do update set summary = excluded.summary, topics = excluded.topics, suggested_exam = excluded.suggested_exam, created_at = now()`;
  await sql`
    update documents set status = 'hazir', page_count = ${pageCount}, duration_sec = ${opts.durationSec ?? null},
      char_count = ${pages.reduce((s, p) => s + p.text.length, 0)}, error_message = null
    where id = ${documentId}`;
  return { type: "belge", id: documentId };
}
