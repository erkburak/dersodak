import "server-only";
import { z } from "zod";
import { sql } from "../db";
import { runGenerate } from "../ai/router";
import { parseWith } from "../ai/json";
import { AppError } from "../errors";
import type { JobResult } from "../jobs";
import { indexAndAnalyze, withDocumentStatus, type SourcePage } from "./pipeline";
import { formatTime, watchUrl } from "./youtube-shared";

export { formatTime, parseYouTubeId, watchUrl } from "./youtube-shared";

/**
 * YouTube analizi: video indirilmez. Herkese açık video bağlantısı, Gemini'nin resmi video girdisine
 * yalnızca "transcript" (zaman damgalı döküm) katmanıyla verilir; görüntü kareleri işlenmez (ucuz).
 */

/** YouTube'un resmi oEmbed uç noktası: video herkese açık ve gömülebilir mi, başlığı ne? */
export async function fetchVideoInfo(id: string): Promise<{ title: string; author: string | null }> {
  let res: Response;
  try {
    res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`, {
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
  } catch {
    throw new AppError("YouTube'a şu anda ulaşılamıyor. Lütfen biraz sonra tekrar dene.");
  }
  if (res.status === 401 || res.status === 403) throw new AppError("Bu video gizli, yaş kısıtlamalı veya başka sitelerde gösterilmesine izin verilmiyor; analiz edilemez.");
  if (res.status === 404 || res.status === 400) throw new AppError("Video bulunamadı. Bağlantıyı kontrol et; yalnızca herkese açık videolar analiz edilebilir.");
  if (!res.ok) throw new AppError("Video bilgileri alınamadı. Lütfen biraz sonra tekrar dene.");
  const data = (await res.json().catch(() => ({}))) as { title?: string; author_name?: string };
  return { title: (data.title ?? "YouTube videosu").slice(0, 160), author: data.author_name?.slice(0, 120) ?? null };
}

const TranscriptSchema = z.object({
  video_suresi_sn: z.coerce.number().optional().nullable(),
  paragraflar: z
    .array(z.object({ baslangic_sn: z.coerce.number(), metin: z.string() }))
    .default([]),
});

type Paragraph = { start: number; text: string };

const WINDOW_SEC = 20 * 60; // Tek istekte işlenen video aralığı (çıktı token sınırının altında kalmak için)
const SECTION_SEC = 60; // Kaynak "sayfası" = yaklaşık 1 dakikalık bölüm (zaman damgaları bu hassasiyette)

async function maxMinutes() {
  const [r] = await sql<{ v: number }[]>`select (value)::text::int as v from admin_settings where key = 'max_video_dakika'`;
  return r?.v ?? 60;
}

async function transcribe(userId: string, jobId: string, id: string, progress: (p: number) => Promise<void>) {
  const limitSec = (await maxMinutes()) * 60;
  const paragraphs: Paragraph[] = [];
  let duration: number | null = null;
  for (let from = 0; from < (duration ?? WINDOW_SEC) && from < limitSec; from += WINDOW_SEC) {
    const to = from + WINDOW_SEC;
    const res = await runGenerate(
      { task: "youtube_analizi", userId, jobId },
      {
        json: true,
        messages: [
          {
            role: "user",
            content: [
              { type: "video", url: watchUrl(id), startSec: from, endSec: to, layers: ["transcript"] },
              {
                type: "text",
                text: `Videonun ${formatTime(from)} ile ${formatTime(to)} arasındaki bölümünü yazıya dök. Zamanları videonun başından itibaren saniye olarak ver. "video_suresi_sn" alanına videonun toplam süresini yaz. Yalnızca JSON: {"video_suresi_sn": 0, "paragraflar": [{"baslangic_sn": 0, "metin": "..."}]}`,
              },
            ],
          },
        ],
      },
    );
    const parsed = parseWith(TranscriptSchema, res.text);
    if (duration == null && parsed.video_suresi_sn && parsed.video_suresi_sn > 0) duration = Math.round(parsed.video_suresi_sn);
    for (const p of parsed.paragraflar) {
      const text = p.metin.trim();
      const start = Math.max(from, Math.min(to, Math.round(p.baslangic_sn)));
      if (text) paragraphs.push({ start, text });
    }
    await progress(5 + Math.min(20, ((from + WINDOW_SEC) / Math.min(duration ?? WINDOW_SEC, limitSec)) * 20));
    if (duration == null) break; // Süre bilinmiyorsa ilk pencereden sonra durulur
  }
  paragraphs.sort((a, b) => a.start - b.start);
  return { paragraphs, duration, truncated: duration != null && duration > limitSec, limitSec };
}

/** Paragrafları ~1 dakikalık bölümlere ("sayfalara") toplar; her paragraf zaman etiketiyle yazılır. */
function toPages(paragraphs: Paragraph[], duration: number | null): SourcePage[] {
  const pages: SourcePage[] = [];
  let cur: Paragraph[] = [];
  const flush = (end: number) => {
    if (!cur.length) return;
    pages.push({
      page: pages.length + 1,
      startSec: cur[0].start,
      endSec: end,
      text: cur.map((p) => `[${formatTime(p.start)}] ${p.text}`).join("\n\n"),
    });
    cur = [];
  };
  for (const p of paragraphs) {
    if (cur.length && p.start - cur[0].start >= SECTION_SEC) flush(p.start);
    cur.push(p);
  }
  flush(duration ?? (paragraphs.at(-1)?.start ?? 0) + 60);
  return pages;
}

export async function processYouTube(opts: {
  userId: string;
  documentId: string;
  jobId: string;
  videoId: string;
  progress: (p: number) => Promise<void>;
}): Promise<JobResult> {
  const { userId, documentId, jobId, videoId, progress } = opts;
  return withDocumentStatus(documentId, async () => {
    const { paragraphs, duration, truncated, limitSec } = await transcribe(userId, jobId, videoId, progress);
    const chars = paragraphs.reduce((s, p) => s + p.text.length, 0);
    if (chars < 200) {
      throw new AppError("Bu videoda yazıya dökülebilecek yeterli konuşma bulunamadı. Konuşmalı bir ders videosu dene.");
    }
    const pages = toPages(paragraphs, truncated ? limitSec : duration);
    const result = await indexAndAnalyze({ userId, documentId, jobId, pages, progress, durationSec: duration, isVideo: true });
    if (truncated) {
      await sql`update documents set error_message = ${`Video ${Math.round(limitSec / 60)} dakikadan uzun; yalnızca ilk ${Math.round(limitSec / 60)} dakikası analiz edildi.`} where id = ${documentId}`;
    }
    return result;
  });
}
