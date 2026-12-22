import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { sql } from "../db";
import { runGenerate, runSpeak } from "../ai/router";
import { parseWith } from "../ai/json";
import { formatSources } from "../documents/chunker";
import { getCreditCost } from "../credits";
import { AppError } from "../errors";
import { concatMp3 } from "../audio/mp3";
import { loadSourceBatches, type Range } from "./common";

export const PODCAST_FORMATS = {
  kisa_ozet: { label: "Kısa sesli özet", desc: "Konunun özü, yaklaşık 3 dakika", minutes: 3, duo: false },
  hizli_tekrar: { label: "Hızlı tekrar", desc: "Sınav öncesi tempolu bilgi tekrarı, ~3 dakika", minutes: 3, duo: false },
  soru_cevap: { label: "Soru-cevap", desc: "Öğretmen sorar, öğrenci cevaplar, ~5 dakika", minutes: 5, duo: true },
  sohbet: { label: "Öğretmen-öğrenci sohbeti", desc: "İki kişilik doğal sohbet, ~6 dakika", minutes: 6, duo: true },
  detayli_ders: { label: "Detaylı ders anlatımı", desc: "Örneklerle sesli ders, ~8 dakika", minutes: 8, duo: false },
} as const;
export type PodcastFormat = keyof typeof PODCAST_FORMATS;
export const PODCAST_FORMAT_KEYS = Object.keys(PODCAST_FORMATS) as PodcastFormat[];

export type PodcastChapter = { baslik: string; baslangic_sn: number };
export type PodcastScript = { baslik: string; bolumler: { baslik: string; satirlar: { konusmaci: "ogretmen" | "ogrenci"; metin: string }[] }[] };

/** Kredi: metin ücreti + her ~3 dakikalık ses için seslendirme ücreti (ikisi de yönetici panelinden). */
export async function podcastCost(format: PodcastFormat) {
  const [script, voice] = await Promise.all([getCreditCost("podcast_metni"), getCreditCost("podcast_ses")]);
  return script + voice * Math.ceil(PODCAST_FORMATS[format].minutes / 3);
}

export async function podcastCosts() {
  const entries = await Promise.all(PODCAST_FORMAT_KEYS.map(async (f) => [f, await podcastCost(f)] as const));
  return Object.fromEntries(entries) as Record<PodcastFormat, number>;
}

const WORDS_PER_MINUTE = 120;
const CHUNK_CHARS = 2800; // ~3 dakikalık ses: model sınırlarının (8K girdi / 16K çıktı token) çok altında
const SOURCE_BATCH_CHARS = 60000;
const MAX_SOURCE_BATCHES = 8;

const FORMAT_GUIDE: Record<PodcastFormat, string> = {
  kisa_ozet: "Format: Kısa sesli özet. Tek anlatıcı (ogretmen). Konunun en önemli noktalarını akıcı bir özet olarak anlat. 2-4 bölüm.",
  hizli_tekrar: "Format: Hızlı tekrar. Tek anlatıcı (ogretmen), enerjik ve tempolu. Sınavdan önce dinlenecek kısa, akılda kalıcı bilgi cümleleri kur; her bölüm bir konu olsun. Sonda 'akılda tut' diye kısa bir toparlama yap. 3-6 bölüm.",
  soru_cevap: "Format: Soru-cevap. İki konuşmacı. Öğretmen sınav tarzı sorular sorar, öğrenci cevap vermeye çalışır (bazen eksik veya yanlış), öğretmen doğru cevabı kısaca açıklar. 6-10 soru; birbirine yakın soruları aynı bölümde topla.",
  sohbet: "Format: Öğretmen-öğrenci sohbeti. İki konuşmacı. Öğrenci meraklı sorular sorar ve bazen yanlış anlar; öğretmen düzeltir, günlük hayattan örnek verir. Konuşmacılar sık sık değişsin; tek seferde çok uzun konuşma olmasın. 3-6 bölüm.",
  detayli_ders: "Format: Detaylı ders anlatımı. Tek anlatıcı (ogretmen). Konuları sırayla, örneklerle ve sık yapılan hatalarla anlat. 4-7 bölüm.",
};

const STYLES = {
  ogretmen: "Sıcak, sakin ve anlaşılır konuşan, öğrencisini motive eden bir öğretmen.",
  ogretmen_hizli: "Enerjik, tempolu ve net konuşan, motive edici bir öğretmen.",
  ogrenci: "Meraklı, samimi ve canlı bir lise öğrencisi.",
};

const ScriptSchema = z.object({
  baslik: z.string().default(""),
  bolumler: z
    .array(
      z.object({
        baslik: z.string().default(""),
        satirlar: z.array(z.object({ konusmaci: z.string().default("ogretmen"), metin: z.coerce.string() })).default([]),
      }),
    )
    .min(1),
});
const NotesSchema = z.object({ notlar: z.array(z.coerce.string()).default([]) });

/** Seslendirmeye girmemesi gereken yazım işaretlerini temizler. */
function speakable(text: string) {
  return text
    .replace(/\[(?:s|b)\.\s*[\d\s,\-–]+\]/gi, "")
    .replace(/\$+([^$]*)\$+/g, "$1")
    .replace(/[*_#`>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Uzun cümleleri bölerek bir metni en fazla `max` karakterlik parçalara ayırır. */
function splitText(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const sentences = text.match(/[^.!?…]+[.!?…]+["'”]?\s*|[^.!?…]+$/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && cur.length + s.length > max) {
      out.push(cur.trim());
      cur = "";
    }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

async function setting(key: string, fallback: string) {
  const [r] = await sql<{ v: string | null }[]>`select value #>> '{}' as v from admin_settings where key = ${key}`;
  return r?.v?.trim() || fallback;
}

async function pool<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function generatePodcast(opts: {
  userId: string;
  jobId: string;
  documentId: string;
  format: PodcastFormat;
  range: Range;
  upload: (path: string, data: Buffer) => Promise<void>;
  progress: (p: number) => Promise<void>;
}) {
  const { userId, jobId, documentId, format, range, upload, progress } = opts;
  const fmt = PODCAST_FORMATS[format];
  const { doc, note, batches } = await loadSourceBatches(userId, documentId, range, SOURCE_BATCH_CHARS);
  if (batches.length > MAX_SOURCE_BATCHES) {
    throw new AppError("Kaynak tek bir podcast için çok uzun. “Konu” listesinden bir bölüm seçip tekrar dene. Kredin iade edildi.");
  }

  // 1) Kaynak: tek parçaysa doğrudan; uzunsa önce her parçadan podcast notları çıkarılır.
  let source: string;
  if (batches.length === 1) {
    source = formatSources(batches[0]);
  } else {
    const notes = await pool(batches, 3, async (batch) => {
      const min = Math.min(...batch.map((c) => c.page_start));
      const max = Math.max(...batch.map((c) => c.page_end));
      const res = await runGenerate(
        { task: "podcast_metni", userId, jobId },
        {
          json: true,
          systemSuffix: 'BU ADIMDA podcast metni yazma. Kaynaktan podcast için en önemli bilgileri kısa maddeler hâlinde çıkar ve yalnızca {"notlar": ["..."]} biçiminde JSON döndür. Her maddenin sonuna kaynak sayfasını [s. N] biçiminde ekle.',
          messages: [{ role: "user", content: `${note}KAYNAK:\n${formatSources(batch)}` }],
        },
      );
      return `--- Sayfa ${min}-${max} notları ---\n${parseWith(NotesSchema, res.text).notlar.map((n) => `- ${n}`).join("\n")}`;
    });
    source = notes.join("\n\n");
  }
  await progress(20);

  // 2) Senaryo
  const words = fmt.minutes * WORDS_PER_MINUTE;
  const instruction = `${FORMAT_GUIDE[format]}\nToplam uzunluk yaklaşık ${words} kelime olsun (en fazla ${Math.round(words * 1.15)}).`;
  const res = await runGenerate(
    { task: "podcast_metni", userId, jobId },
    { json: true, messages: [{ role: "user", content: `${note}${instruction}\n\nKAYNAK:\n${source}` }] },
  );
  const raw = parseWith(ScriptSchema, res.text);
  const script: PodcastScript = {
    baslik: raw.baslik.trim().slice(0, 160) || doc.title,
    bolumler: raw.bolumler
      .map((b, i) => ({
        baslik: b.baslik.trim().slice(0, 120) || `Bölüm ${i + 1}`,
        satirlar: b.satirlar
          .map((s) => ({ konusmaci: (fmt.duo && s.konusmaci.toLowerCase().includes("ogrenci") ? "ogrenci" : "ogretmen") as "ogretmen" | "ogrenci", metin: speakable(s.metin) }))
          .filter((s) => s.metin.length > 1),
      }))
      .filter((b) => b.satirlar.length),
  };
  if (!script.bolumler.length) throw new AppError("Podcast metni oluşturulamadı. Lütfen tekrar dene.");
  await progress(35);

  // 3) Seslendirme: her bölüm bir veya birkaç parça; parçalar paralel üretilip sırayla birleştirilir.
  const [teacherVoice, studentVoice] = await Promise.all([setting("podcast_ses_ogretmen", "Sulafat"), setting("podcast_ses_ogrenci", "Puck")]);
  const voices = fmt.duo
    ? [
        { speaker: "Ogretmen", voice: teacherVoice, style: STYLES.ogretmen },
        { speaker: "Ogrenci", voice: studentVoice, style: STYLES.ogrenci },
      ]
    : [{ speaker: "Ogretmen", voice: teacherVoice, style: format === "hizli_tekrar" ? STYLES.ogretmen_hizli : STYLES.ogretmen }];
  const speakerName = (k: "ogretmen" | "ogrenci") => (k === "ogrenci" ? "Ogrenci" : "Ogretmen");

  type Part = { chapter: number; segments: { speaker: string; text: string }[] };
  const parts: Part[] = [];
  script.bolumler.forEach((b, chapter) => {
    let cur: Part = { chapter, segments: [] };
    let len = 0;
    for (const line of b.satirlar) {
      for (const piece of splitText(line.metin, CHUNK_CHARS)) {
        if (len && len + piece.length > CHUNK_CHARS) {
          parts.push(cur);
          cur = { chapter, segments: [] };
          len = 0;
        }
        const speaker = speakerName(line.konusmaci);
        const last = cur.segments.at(-1);
        // Tek konuşmacıda ardışık satırlar tek metinde birleşir.
        if (!fmt.duo && last) last.text += `\n\n${piece}`;
        else cur.segments.push({ speaker, text: piece });
        len += piece.length;
      }
    }
    if (cur.segments.length) parts.push(cur);
  });

  let done = 0;
  const audio = await pool(parts, 3, async (p) => {
    const r = await runSpeak({ task: "podcast_ses", userId, jobId }, { segments: p.segments, voices });
    done++;
    await progress(35 + (55 * done) / parts.length);
    return r.audio;
  });
  const merged = concatMp3(audio);
  if (merged.seconds < 5) throw new AppError("Ses oluşturulamadı. Kredin iade edildi; lütfen tekrar dene.");

  const chapters: PodcastChapter[] = [];
  parts.forEach((p, i) => {
    if (!chapters[p.chapter]) chapters[p.chapter] = { baslik: script.bolumler[p.chapter].baslik, baslangic_sn: Math.round(merged.offsets[i] * 10) / 10 };
  });

  // 4) Depolama ve kayıt
  const id = randomUUID();
  const path = `${userId}/${id}.mp3`;
  await upload(path, merged.data);
  await progress(97);
  await sql`
    insert into audio_generations (id, user_id, document_id, format, title, script, storage_path, duration_seconds, chapters, status, size_bytes)
    values (${id}, ${userId}, ${documentId}, ${format}, ${script.baslik}, ${JSON.stringify(script)}, ${path},
      ${Math.round(merged.seconds)}, ${sql.json(chapters.filter(Boolean) as never)}, 'hazir', ${merged.data.length})`;
  return id;
}
