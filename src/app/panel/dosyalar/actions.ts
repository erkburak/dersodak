"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCreditCost, spend } from "@/lib/credits";
import { attachCredit, createJob, runJob } from "@/lib/jobs";
import { processDocument } from "@/lib/documents/pipeline";
import { fetchVideoInfo, parseYouTubeId, processYouTube, watchUrl } from "@/lib/documents/youtube";
import { parseDocument, parsePhotos } from "@/lib/documents/parser";
import { ocrCost, ocrMaxPages } from "@/lib/documents/ocr-cost";
import { resolveMime, unsupportedMessage } from "@/lib/documents/formats";
import { generateNotes, NOTE_LEVELS, type NoteLevel } from "@/lib/generators/notes";
import { generateFlashcards } from "@/lib/generators/flashcards";
import { generateQuiz, QUESTION_TYPES, DIFFICULTIES, type QuestionType, type Difficulty } from "@/lib/generators/quiz";
import { askDocument } from "@/lib/teacher";
import { BOOKLET_THEMES, generateBooklet, type BookletTheme } from "@/lib/generators/booklet";
import { generatePodcast, podcastCost, PODCAST_FORMAT_KEYS, type PodcastFormat } from "@/lib/generators/podcast";
import { checkBadges } from "@/lib/gamification/badges";
import { AppError, userMessage } from "@/lib/errors";
import { fail, ok, type ActionState } from "@/lib/action-state";

async function maxBytes() {
  const [r] = await sql<{ v: number }[]>`select (value)::text::int as v from admin_settings where key = 'max_dosya_mb'`;
  return (r?.v ?? 25) * 1024 * 1024;
}

type OcrChoice = "oku" | "atla" | null;

/**
 * Dosyayı depodan indirip analiz işini arka planda başlatır. Kredi önceden düşülür, hata olursa iade edilir.
 * Taranmış sayfa bulunursa ve kullanıcı henüz seçim yapmadıysa başlatmaz: belge sayfası ek maliyeti gösterip onay ister.
 */
async function scheduleAnalysis(userId: string, documentId: string, storagePath: string, mime: string, isPhoto: boolean, choice: OcrChoice = null): Promise<"basladi" | "onay_bekliyor"> {
  const supabase = await createClient();
  // Yüklemenin hemen ardından nesne kısa bir süre okunamayabilir; birkaç kez denenir.
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 4 && !blob; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 700 * attempt));
    const res = await supabase.storage.from("belgeler").download(storagePath);
    if (res.data) blob = res.data;
    else if (attempt === 3) console.error("[depo] indirme hatası:", res.error?.name, res.error?.message);
  }
  if (!blob) throw new AppError("Dosya depodan okunamadı. Belge sayfasından analizi tekrar başlatabilirsin.");
  const buffer = Buffer.from(await blob.arrayBuffer());
  if (buffer.length > (await maxBytes())) throw new AppError("Dosya boyutu sınırı aşıyor.");

  let parsed: Awaited<ReturnType<typeof parseDocument>>;
  try {
    parsed = isPhoto ? await parsePhotos(buffer) : await parseDocument(buffer, mime);
    const scanned = parsed.ocr?.kind === "pdf" || parsed.ocr?.kind === "slayt" ? parsed.ocr.count : 0;
    const hasText = parsed.pages.some((p) => p.text.length >= 40);
    await sql`update documents set ocr_page_count = ${scanned}, page_count = ${parsed.pages.length || 1} where id = ${documentId}`;
    if (scanned && !choice) {
      await sql`update documents set status = 'yuklendi', error_message = null where id = ${documentId}`;
      return "onay_bekliyor";
    }
    if (scanned && choice === "atla" && !hasText) throw new AppError("Bu belgede metin içeren sayfa yok; taranmış sayfalar okunmadan analiz edilemez.");
    const max = await ocrMaxPages();
    if (scanned > max && choice === "oku") throw new AppError(`Bir belgede en fazla ${max} taranmış sayfa okunabilir; bu belgede ${scanned} var. PDF'i bölerek yükleyebilirsin.`);
  } catch (e) {
    if (!(e instanceof AppError)) console.error("[belge] okuma hatası:", e);
    const message = e instanceof AppError ? e.message : "Dosya okunamadı; bozuk olabilir. Başka bir kopyasını yüklemeyi dene.";
    await sql`update documents set status = 'hata', error_message = ${message} where id = ${documentId}`;
    throw new AppError(message);
  }
  const readScanned = choice !== "atla";

  const jobId = await createJob(userId, documentId, "analiz", { ocr: parsed.ocr ? (readScanned ? parsed.ocr.count : 0) : 0 });
  const cost = (await getCreditCost("belge_analizi")) + (readScanned ? await ocrCost(parsed.ocr) : 0);
  let txId: number | null = null;
  try {
    txId = await spend(userId, "belge_analizi", cost, jobId, "Belge analizi");
  } catch (e) {
    await sql`update generation_jobs set status = 'hata', error_message = ${userMessage(e)} where id = ${jobId}`;
    await sql`update documents set status = 'hata', error_message = ${userMessage(e)} where id = ${documentId}`;
    throw e;
  }
  await attachCredit(jobId, txId);
  await sql`update documents set status = 'isleniyor', error_message = null where id = ${documentId}`;
  after(() => runJob(jobId, (progress) => processDocument({ userId, documentId, jobId, buffer, mime, parsed, readScanned, progress })));
  return "basladi";
}

/** YouTube dökümünü arka planda başlatır. Kredi önceden düşülür, hata olursa iade edilir. */
async function scheduleYouTube(userId: string, documentId: string, videoId: string) {
  const jobId = await createJob(userId, documentId, "analiz", { kaynak: "youtube", videoId });
  let txId: number | null = null;
  try {
    txId = await spend(userId, "youtube_analizi", await getCreditCost("youtube_analizi"), jobId, "YouTube video analizi");
  } catch (e) {
    await sql`update generation_jobs set status = 'hata', error_message = ${userMessage(e)} where id = ${jobId}`;
    await sql`update documents set status = 'hata', error_message = ${userMessage(e)} where id = ${documentId}`;
    throw e;
  }
  await attachCredit(jobId, txId);
  await sql`update documents set status = 'isleniyor', error_message = null where id = ${documentId}`;
  after(() => runJob(jobId, (progress) => processYouTube({ userId, documentId, jobId, videoId, progress })));
}

export async function addYouTube(_: ActionState, form: FormData): Promise<ActionState> {
  let target: string;
  try {
    const user = await actionUser();
    const raw = String(form.get("url") ?? "").slice(0, 500);
    const videoId = parseYouTubeId(raw);
    if (!videoId) return fail("Geçerli bir YouTube video bağlantısı gir (ör. https://www.youtube.com/watch?v=...).");
    const [{ running }] = await sql<{ running: number }[]>`
      select count(*)::int as running from generation_jobs where user_id = ${user.id} and status in ('bekliyor','calisiyor') and updated_at > now() - interval '15 minutes'`;
    if (running >= 3) return fail("Aynı anda en fazla 3 işlem çalışabilir. Biri bitince tekrar dene.");
    const [existing] = await sql<{ id: string }[]>`
      select id from documents where user_id = ${user.id} and source_type = 'youtube' and source_url = ${watchUrl(videoId)} and status <> 'hata' limit 1`;
    if (existing) redirect(`/panel/dosyalar/${existing.id}`);

    const info = await fetchVideoInfo(videoId);
    const [doc] = await sql<{ id: string }[]>`
      insert into documents (user_id, title, file_name, mime_type, size_bytes, source_type, source_url, status)
      values (${user.id}, ${info.title}, ${info.author ? `YouTube · ${info.author}` : "YouTube"}, 'video/youtube', 0, 'youtube', ${watchUrl(videoId)}, 'yuklendi')
      returning id`;
    // Kredi yetersizse belge "hata" olarak kalır; kullanıcı belge sayfasında nedenini görür ve tekrar deneyebilir.
    await scheduleYouTube(user.id, doc.id, videoId).catch(() => undefined);
    target = `/panel/dosyalar/${doc.id}`;
  } catch (e) {
    unstable_rethrow(e);
    return fail(userMessage(e));
  }
  revalidatePath("/panel/dosyalar");
  redirect(target);
}

export async function registerDocument(input: { path: string; fileName: string; mime: string; size: number; photoTitle?: string }): Promise<{ ok: true; id: string } | { ok: false; error: string; id?: string }> {
  try {
    const user = await actionUser();
    const parsed = z
      .object({ path: z.string().max(300), fileName: z.string().min(1).max(255), mime: z.string().max(150), size: z.number().int().positive(), photoTitle: z.string().max(160).optional() })
      .parse(input);
    if (!parsed.path.startsWith(`${user.id}/`) || parsed.path.includes("..")) throw new AppError("Geçersiz dosya yolu.");
    const mime = resolveMime(parsed.fileName, parsed.mime);
    if (!mime) throw new AppError(unsupportedMessage(parsed.fileName));
    if (parsed.size > (await maxBytes())) throw new AppError("Dosya boyutu sınırı aşıyor.");

    // photoTitle yalnızca fotoğraflardan oluşturulan kaynaklarda gönderilir; maliyet yükleme ekranında gösterildiği için ayrıca onay istenmez.
    const isPhoto = parsed.photoTitle !== undefined;
    if (isPhoto && mime !== "application/pdf") throw new AppError("Fotoğraflar açılamadı. Lütfen yeniden ekleyip tekrar dene.");
    const title = parsed.photoTitle?.trim() || parsed.fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 160) || "Adsız belge";
    const [doc] = await sql<{ id: string }[]>`
      insert into documents (user_id, title, file_name, mime_type, size_bytes, storage_path, source_type, status)
      values (${user.id}, ${title}, ${parsed.fileName}, ${mime}, ${parsed.size}, ${parsed.path}, ${isPhoto ? "foto" : "dosya"}, 'yuklendi') returning id`;
    try {
      await scheduleAnalysis(user.id, doc.id, parsed.path, mime, isPhoto);
    } catch (e) {
      // Belge kaydı kalır; kullanıcı detay sayfasından tekrar deneyebilir.
      revalidatePath("/panel/dosyalar");
      return { ok: false, error: userMessage(e), id: doc.id };
    }
    revalidatePath("/panel/dosyalar");
    return { ok: true, id: doc.id };
  } catch (e) {
    return { ok: false, error: userMessage(e) };
  }
}

export async function retryAnalysis(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = z.string().uuid().parse(form.get("documentId"));
    const [doc] = await sql<{ storage_path: string | null; mime_type: string; status: string; source_type: string; source_url: string | null }[]>`
      select storage_path, mime_type, status, source_type, source_url from documents where id = ${id} and user_id = ${user.id}`;
    if (!doc) return fail("Belge bulunamadı.");
    if (doc.status === "isleniyor") return fail("Belge zaten işleniyor.");
    if (doc.source_type === "youtube") {
      const videoId = doc.source_url ? parseYouTubeId(doc.source_url) : null;
      if (!videoId) return fail("Video bağlantısı geçersiz.");
      await scheduleYouTube(user.id, id, videoId);
    } else {
      if (!doc.storage_path) return fail("Belge dosyası bulunamadı.");
      const choice = z.enum(["oku", "atla"]).nullable().catch(null).parse(form.get("ocr"));
      const outcome = await scheduleAnalysis(user.id, id, doc.storage_path, doc.mime_type, doc.source_type === "foto", choice);
      if (outcome === "onay_bekliyor") {
        revalidatePath(`/panel/dosyalar/${id}`);
        return ok("Taranmış sayfalar bulundu; nasıl devam edeceğini seç.");
      }
    }
    revalidatePath(`/panel/dosyalar/${id}`);
    return ok("Analiz yeniden başlatıldı.");
  } catch (e) {
    return fail(userMessage(e));
  }
}

export async function renameDocument(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("documentId"));
  const title = String(form.get("title") ?? "").trim().slice(0, 160);
  if (!title) return fail("Başlık boş olamaz.");
  await sql`update documents set title = ${title} where id = ${id} and user_id = ${user.id}`;
  revalidatePath(`/panel/dosyalar/${id}`);
  return ok("Başlık güncellendi.");
}

export async function deleteDocument(form: FormData) {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("documentId"));
  const [doc] = await sql<{ storage_path: string | null }[]>`select storage_path from documents where id = ${id} and user_id = ${user.id}`;
  if (doc?.storage_path) {
    const supabase = await createClient();
    await supabase.storage.from("belgeler").remove([doc.storage_path]);
  }
  await sql`delete from documents where id = ${id} and user_id = ${user.id}`;
  revalidatePath("/panel/dosyalar");
  redirect("/panel/dosyalar?silindi=1");
}

// ------------------------------------------------------------------
// Materyal üretimi
// ------------------------------------------------------------------

const rangeSchema = z
  .string()
  .optional()
  .transform((v) => {
    const m = v?.match(/^(\d+)-(\d+)$/);
    if (!m) return undefined;
    const from = Number(m[1]);
    const to = Number(m[2]);
    return from >= 1 && to >= from ? { from, to } : undefined;
  });

export async function startGeneration(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const documentId = z.string().uuid().parse(form.get("documentId"));
    const kind = z.enum(["ders_notu", "flashcard", "quiz", "deneme", "dogru_yanlis", "acik_uclu", "kitapcik", "podcast"]).parse(form.get("kind"));
    const range = rangeSchema.parse(form.get("range") ?? undefined);
    const [doc] = await sql<{ status: string }[]>`select status from documents where id = ${documentId} and user_id = ${user.id}`;
    if (!doc) return fail("Belge bulunamadı.");
    if (doc.status !== "hazir") return fail("Belge analizi tamamlanmadan materyal oluşturulamaz.");

    const [{ running }] = await sql<{ running: number }[]>`
      select count(*)::int as running from generation_jobs where user_id = ${user.id} and status in ('bekliyor','calisiyor') and updated_at > now() - interval '15 minutes'`;
    if (running >= 3) return fail("Aynı anda en fazla 3 işlem çalışabilir. Biri bitince tekrar dene.");

    let task: "ders_notu" | "flashcard" | "quiz" | "kitapcik" | "podcast";
    let params: Record<string, unknown>;
    let cost: number | null = null;
    let work: (jobId: string, progress: (p: number) => Promise<void>) => Promise<{ type: "not" | "kart_seti" | "quiz" | "kitapcik" | "podcast"; id: string }>;

    if (kind === "podcast") {
      const format = z.enum(PODCAST_FORMAT_KEYS as [PodcastFormat, ...PodcastFormat[]]).parse(form.get("format"));
      // Ses dosyası kullanıcının kendi oturumuyla, yalnızca kendi klasörüne yüklenir.
      const supabase = await createClient();
      const upload = async (path: string, data: Buffer) => {
        const { error } = await supabase.storage.from("sesler").upload(path, data, { contentType: "audio/mpeg", upsert: false });
        if (error) {
          console.error("[depo] ses yükleme hatası:", error.message);
          throw new AppError("Ses dosyası kaydedilemedi. Kredin iade edildi; lütfen tekrar dene.");
        }
      };
      task = "podcast";
      cost = await podcastCost(format);
      params = { format, range };
      work = async (jobId, progress) => {
        const id = await generatePodcast({ userId: user.id, jobId, documentId, format, range, upload, progress });
        await checkBadges(user.id).catch(() => {});
        return { type: "podcast", id };
      };
    } else if (kind === "kitapcik") {
      const theme = z.enum(Object.keys(BOOKLET_THEMES) as [BookletTheme, ...BookletTheme[]]).parse(form.get("theme") ?? "minimal");
      const questionsPerSection = z.coerce.number().int().min(2).max(10).parse(form.get("questions") ?? 5);
      task = "kitapcik";
      params = { theme, questionsPerSection, range };
      work = async (jobId, progress) => ({ type: "kitapcik", id: await generateBooklet({ userId: user.id, jobId, documentId, theme, questionsPerSection, range, progress }) });
    } else if (kind === "ders_notu") {
      const level = z.enum(Object.keys(NOTE_LEVELS) as [NoteLevel, ...NoteLevel[]]).parse(form.get("level"));
      task = "ders_notu";
      params = { level, range };
      work = async (jobId, progress) => ({ type: "not", id: await generateNotes({ userId: user.id, jobId, documentId, level, range, progress }) });
    } else if (kind === "flashcard") {
      const count = z.coerce.number().int().min(5).max(60).parse(form.get("count"));
      task = "flashcard";
      params = { count, range };
      work = async (jobId, progress) => ({ type: "kart_seti", id: await generateFlashcards({ userId: user.id, jobId, documentId, count, range, progress }) });
    } else {
      const presets: Record<string, { types: QuestionType[]; count?: number; minutes?: number | null }> = {
        dogru_yanlis: { types: ["dogru_yanlis"] },
        acik_uclu: { types: ["acik_uclu"], minutes: null },
        deneme: { types: ["coktan_secmeli"] },
        quiz: { types: [] },
      };
      const preset = presets[kind];
      const chosen = form.getAll("types").map(String).filter((t): t is QuestionType => t in QUESTION_TYPES);
      const types = preset.types.length ? preset.types : chosen;
      if (!types.length) return fail("En az bir soru tipi seç.");
      const count = z.coerce.number().int().min(3).max(kind === "deneme" ? 80 : 40).parse(form.get("count"));
      const difficulty = z.enum(Object.keys(DIFFICULTIES) as [Difficulty, ...Difficulty[]]).parse(form.get("difficulty") ?? "karisik");
      const timed = form.get("timed") === "on" || kind === "deneme";
      const minutes = preset.minutes === null ? null : timed ? z.coerce.number().int().min(1).max(240).parse(form.get("minutes") || Math.ceil(count * 1.25)) : null;
      task = "quiz";
      params = { kind, count, difficulty, types, minutes, range };
      work = async (jobId, progress) => ({
        type: "quiz",
        id: await generateQuiz({ userId: user.id, jobId, documentId, count, difficulty, types, timeLimitMinutes: minutes, kind: kind as "quiz", range, progress }),
      });
    }

    const jobId = await createJob(user.id, documentId, task, params);
    const label = { ders_notu: "Ders notu", flashcard: "Bilgi kartı", quiz: "Quiz", kitapcik: "Çalışma kitapçığı", podcast: "Podcast" }[task];
    let txId: number | null;
    try {
      txId = await spend(user.id, task === "podcast" ? "podcast_metni" : task, cost ?? (await getCreditCost(task)), jobId, `${label} oluşturma`);
    } catch (e) {
      await sql`update generation_jobs set status = 'hata', error_message = ${userMessage(e)}, completed_at = now() where id = ${jobId}`;
      return fail(userMessage(e));
    }
    await attachCredit(jobId, txId);
    after(() => runJob(jobId, (progress) => work(jobId, progress)));
    revalidatePath(`/panel/dosyalar/${documentId}`);
    if (task === "podcast") revalidatePath("/panel/podcastler");
    return ok("Oluşturma başladı. Hazır olduğunda aşağıda görünecek.");
  } catch (e) {
    return fail(e instanceof z.ZodError ? "Ayarlarda geçersiz bir değer var." : userMessage(e));
  }
}

export async function pollJobs(ids: string[]) {
  const user = await actionUser();
  const clean = ids.filter((id) => z.string().uuid().safeParse(id).success).slice(0, 20);
  if (!clean.length) return [];
  return sql<{ id: string; status: string; progress: number; error_message: string | null; result_type: string | null; result_id: string | null }[]>`
    select id, status, progress, error_message, result_type, result_id from generation_jobs where user_id = ${user.id} and id in ${sql(clean)}`;
}

export async function dismissJob(form: FormData) {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("jobId"));
  await sql`delete from generation_jobs where id = ${id} and user_id = ${user.id} and status = 'hata'`;
  revalidatePath("/panel/dosyalar", "layout");
  revalidatePath("/panel/podcastler");
}

export type AskState = { ok: boolean; message: string; answer?: string; citations?: { page: number }[]; question?: string } | null;

export async function askDocumentAction(_: AskState, form: FormData): Promise<AskState> {
  try {
    const user = await actionUser();
    const documentId = z.string().uuid().parse(form.get("documentId"));
    const question = String(form.get("question") ?? "").trim();
    if (question.length < 3) return { ok: false, message: "Sorunu biraz daha açık yaz." };
    if (question.length > 1000) return { ok: false, message: "Soru en fazla 1000 karakter olabilir." };
    const res = await askDocument({ userId: user.id, documentId, question });
    return { ok: true, message: "", answer: res.answer, citations: res.citations, question };
  } catch (e) {
    return { ok: false, message: userMessage(e) };
  }
}
