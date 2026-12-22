import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, AudioLines, BookOpen, BookOpenCheck, Camera, ChevronRight, FileText, ScanText, Info, Layers, ListChecks, MonitorPlay, Trash2, X } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { reapStaleJobs } from "@/lib/jobs";
import { getCreditCost } from "@/lib/credits";
import { ocrMaxPages, scannedPagesCost } from "@/lib/documents/ocr-cost";
import { PPTX_MIME } from "@/lib/documents/formats";
import { formatBytes, formatDate } from "@/lib/format";
import { NOTE_LEVELS, type NoteLevel } from "@/lib/generators/notes";
import { BOOKLET_THEMES, type BookletTheme } from "@/lib/generators/booklet";
import { PODCAST_FORMATS, podcastCosts, type PodcastFormat } from "@/lib/generators/podcast";
import { embedUrl, formatTime, parseYouTubeId, watchUrl } from "@/lib/documents/youtube-shared";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { JobWatcher } from "../job-watcher";
import { deleteDocument, dismissJob, retryAnalysis } from "../actions";
import { GeneratePanel } from "./generate-panel";
import { AskBox } from "./ask-box";

export const metadata = { title: "Belge" };

export const maxDuration = 300;

const JOB_LABEL: Record<string, string> = { analiz: "Analiz ediliyor", ders_notu: "Ders notu hazırlanıyor", flashcard: "Bilgi kartları hazırlanıyor", quiz: "Sorular hazırlanıyor", kitapcik: "Çalışma kitapçığı hazırlanıyor", podcast: "Podcast hazırlanıyor" };
const QUIZ_KIND: Record<string, string> = { quiz: "Quiz", deneme: "Deneme sınavı", dogru_yanlis: "Doğru / yanlış", acik_uclu: "Açık uçlu" };

function ScanChoice({ documentId, scanned, total, unit, baseCost, scanCost, max }: { documentId: string; scanned: number; total: number; unit: string; baseCost: number; scanCost: number; max: number }) {
  const tooMany = scanned > max;
  const textPages = total - scanned;
  return (
    <div className="space-y-3">
      {tooMany ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Bir belgede en fazla {max} taranmış {unit} okunabilir. Dosyayı bölerek yükleyebilirsin.</p>
      ) : (
        <ActionForm action={retryAnalysis}>
          <input type="hidden" name="documentId" value={documentId} />
          <input type="hidden" name="ocr" value="oku" />
          <p className="mb-3 text-sm text-slate-600">Analiz {baseCost} kredi + {scanned} {unit} okuma {scanCost} kredi = <b className="text-ink">{baseCost + scanCost} kredi</b>. Başarısız olursa iade edilir.</p>
          <SubmitButton pendingText="Başlatılıyor">Oku ve analiz et · {baseCost + scanCost} kredi</SubmitButton>
        </ActionForm>
      )}
      {textPages > 0 && (
        <ActionForm action={retryAnalysis}>
          <input type="hidden" name="documentId" value={documentId} />
          <input type="hidden" name="ocr" value="atla" />
          <SubmitButton variant="secondary" pendingText="Başlatılıyor">Bu {unit === "slayt" ? (scanned > 1 ? "slaytları" : "slaytı") : scanned > 1 ? "sayfaları" : "sayfayı"} atla, kalan {textPages} {unit} ile devam et · {baseCost} kredi</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

export default async function DocumentPage({ params }: PageProps<"/panel/dosyalar/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  await reapStaleJobs(profile.id);

  const [doc] = await sql<{ id: string; title: string; status: string; error_message: string | null; page_count: number | null; size_bytes: number; mime_type: string; created_at: Date; source_type: string; source_url: string | null; file_name: string; duration_sec: number | null; ocr_page_count: number | null }[]>`
    select id, title, status, error_message, page_count, size_bytes, mime_type, created_at, source_type, source_url, file_name, duration_sec, ocr_page_count
    from documents where id = ${id} and user_id = ${profile.id}`;
  if (!doc) notFound();
  const videoId = doc.source_type === "youtube" && doc.source_url ? parseYouTubeId(doc.source_url) : null;
  const sectionStarts = videoId
    ? new Map((await sql<{ page_number: number; start_sec: number | null }[]>`select page_number, start_sec from document_pages where document_id = ${id} and user_id = ${profile.id}`).map((r) => [r.page_number, r.start_sec]))
    : null;

  const [analysis] = await sql<{ summary: string | null; topics: { baslik: string; aciklama: string | null; sayfa_baslangic: number | null; sayfa_bitis: number | null; baslangic_sn?: number }[] }[]>`
    select summary, topics from document_analyses where document_id = ${id}`;
  const jobs = await sql<{ id: string; kind: string; status: string; progress: number; error_message: string | null; created_at: Date }[]>`
    select id, kind, status, progress, error_message, created_at from generation_jobs
    where document_id = ${id} and user_id = ${profile.id} and (status in ('bekliyor','calisiyor') or (status = 'hata' and created_at > now() - interval '1 day'))
    order by created_at desc`;
  const notes = await sql<{ id: string; title: string; level: NoteLevel; created_at: Date }[]>`select id, title, level, created_at from generated_notes where document_id = ${id} and user_id = ${profile.id} order by created_at desc`;
  const sets = await sql<{ id: string; title: string; n: number; created_at: Date }[]>`
    select s.id, s.title, (select count(*)::int from flashcards f where f.set_id = s.id) as n, s.created_at from flashcard_sets s where s.document_id = ${id} and s.user_id = ${profile.id} order by s.created_at desc`;
  const quizzes = await sql<{ id: string; title: string; kind: string; question_count: number; best: string | null; created_at: Date }[]>`
    select q.id, q.title, q.kind, q.question_count, (select max(score_percent)::text from quiz_attempts a where a.quiz_id = q.id and a.status = 'tamamlandi') as best, q.created_at
    from quizzes q where q.document_id = ${id} and q.user_id = ${profile.id} order by q.created_at desc`;
  const booklets = await sql<{ id: string; theme: BookletTheme; created_at: Date; sections: number }[]>`
    select id, theme, created_at, jsonb_array_length(content->'bolumler')::int as sections from study_booklets where document_id = ${id} and user_id = ${profile.id} order by created_at desc`;
  const podcasts = await sql<{ id: string; title: string; format: PodcastFormat; duration_seconds: number | null; created_at: Date }[]>`
    select id, title, format, duration_seconds, created_at from audio_generations where document_id = ${id} and user_id = ${profile.id} and status = 'hazir' order by created_at desc`;
  const costs: Record<string, number> = Object.fromEntries(await Promise.all(["ders_notu", "flashcard", "quiz", "ogretmen", "pdf_soru_cevap", "kitapcik"].map(async (t) => [t, await getCreditCost(t)] as const)));
  for (const [f, c] of Object.entries(await podcastCosts())) costs[`podcast:${f}`] = c;

  const scanned = doc.ocr_page_count ?? 0;
  const isPhoto = doc.source_type === "foto";
  const pageUnit = isPhoto ? "fotoğraf" : doc.mime_type === PPTX_MIME ? "slayt" : "sayfa";
  const needsAnalysis = doc.status === "yuklendi" || doc.status === "hata";
  const [baseCost, scanCost, scanMax] = needsAnalysis && scanned
    ? await Promise.all([getCreditCost("belge_analizi"), scannedPagesCost(scanned), ocrMaxPages()])
    : [0, 0, 0];

  const running = jobs.filter((j) => j.status === "bekliyor" || j.status === "calisiyor");
  const runningAnalysis = running.filter((j) => j.kind === "analiz");
  const runningGen = running.filter((j) => j.kind !== "analiz");
  const watch = (j: (typeof jobs)[number]) => ({ id: j.id, label: JOB_LABEL[j.kind] ?? "İşleniyor", status: j.status, progress: j.progress });
  const failed = jobs.filter((j) => j.status === "hata" && j.kind !== "analiz");
  const hasMaterials = notes.length + sets.length + quizzes.length + booklets.length + podcasts.length > 0;

  return (
    <div className="space-y-6">
      <Link href="/panel/dosyalar" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Dosyalarım</Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight">{doc.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatDate(doc.created_at)} ·{" "}
            {videoId
              ? <>{doc.file_name}{doc.duration_sec ? ` · ${formatTime(doc.duration_sec)}` : ""}{doc.page_count ? ` · ${doc.page_count} bölüm` : ""} · <a href={watchUrl(videoId)} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">YouTube&apos;da aç</a></>
              : `${formatBytes(Number(doc.size_bytes))}${doc.page_count ? ` · ${doc.page_count} ${pageUnit}` : ""}`}
          </p>
        </div>
        <form action={deleteDocument}>
          <input type="hidden" name="documentId" value={doc.id} />
          <SubmitButton variant="ghost" size="sm" className="text-slate-500 hover:bg-red-50 hover:text-red-600" confirm={videoId ? "Video kaydı ve dökümü kalıcı olarak silinecek. Bu videodan oluşturduğun notlar, kartlar, quizler ve kitapçıklar kalır. Devam edilsin mi?" : "Belge ve orijinal dosya kalıcı olarak silinecek. Bu belgeden oluşturduğun notlar, kartlar, quizler ve kitapçıklar kalır. Devam edilsin mi?"}><Trash2 className="size-4" /> {videoId ? "Videoyu sil" : "Belgeyi sil"}</SubmitButton>
        </form>
      </div>

      {runningAnalysis.length > 0 && <JobWatcher key={runningAnalysis.map((j) => j.id).join(",")} jobs={runningAnalysis.map(watch)} />}

      {doc.status === "hata" && (
        <Card className="border-red-200 p-5">
          <p className="flex items-start gap-2 font-semibold text-red-700"><AlertTriangle className="mt-0.5 size-5 shrink-0" /> {doc.error_message ?? "Belge işlenemedi."}</p>
          {scanned ? (
            <div className="mt-4"><ScanChoice documentId={doc.id} scanned={scanned} total={doc.page_count ?? scanned} unit={pageUnit} baseCost={baseCost} scanCost={scanCost} max={scanMax} /></div>
          ) : (
            <ActionForm action={retryAnalysis} className="mt-4">
              <input type="hidden" name="documentId" value={doc.id} />
              <div className="flex flex-wrap gap-2">
                {isPhoto && <ButtonLink href="/panel/dosyalar/yukle"><Camera className="size-4" /> Yeni fotoğraf ekle</ButtonLink>}
                <SubmitButton variant="secondary" pendingText="Başlatılıyor">{isPhoto ? "Aynı fotoğraflarla tekrar dene" : "Analizi tekrar dene"}</SubmitButton>
              </div>
            </ActionForm>
          )}
        </Card>
      )}

      {doc.status === "yuklendi" && running.length === 0 && scanned > 0 && (
        <Card className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><ScanText className="size-6" /></span>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">
                {scanned === doc.page_count ? (pageUnit === "slayt" ? "Bu sunum yalnızca görsellerden oluşuyor" : "Bu PDF taranmış görünüyor") : `${scanned} ${pageUnit} yalnızca görüntüden oluşuyor`}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                İçinde seçilebilir metin olmayan {scanned} {pageUnit === "slayt" ? "slaytı" : "sayfayı"} yapay zekâ okuyup yazıya çevirebilir. El yazısı da okunur; net taramalarda sonuç daha iyi olur.
              </p>
            </div>
          </div>
          <div className="mt-5"><ScanChoice documentId={doc.id} scanned={scanned} total={doc.page_count ?? scanned} unit={pageUnit} baseCost={baseCost} scanCost={scanCost} max={scanMax} /></div>
        </Card>
      )}

      {doc.status === "yuklendi" && running.length === 0 && !scanned && (
        <Card className="p-5">
          <p className="text-sm text-slate-600">Bu belge henüz analiz edilmedi.</p>
          <ActionForm action={retryAnalysis} className="mt-3">
            <input type="hidden" name="documentId" value={doc.id} />
            <SubmitButton pendingText="Başlatılıyor">Analizi başlat</SubmitButton>
          </ActionForm>
        </Card>
      )}

      {doc.status === "hazir" && (
        <>
          {doc.error_message && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800"><Info className="mt-0.5 size-4 shrink-0" /> {doc.error_message}</p>
          )}
          {videoId && (
            <Card className="overflow-hidden">
              <div className="aspect-video w-full bg-slate-900">
                <iframe
                  src={embedUrl(videoId)}
                  title={doc.title}
                  className="size-full"
                  loading="lazy"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            </Card>
          )}
          {analysis?.summary && (
            <Card>
              <CardHeader title={videoId ? "Video özeti" : isPhoto ? "Fotoğraflarının özeti" : "Belge özeti"} />
              <div className="grid gap-6 p-5 pt-3 lg:grid-cols-[1.4fr_1fr]">
                <div className="space-y-3 text-[15px] leading-relaxed text-slate-700">
                  {analysis.summary.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}
                </div>
                {analysis.topics.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{videoId ? "Zaman damgalı bölümler" : "Konu başlıkları"}</p>
                    <ul className="space-y-1.5">
                      {analysis.topics.map((t, i) => (
                        <li key={i} className="rounded-xl border border-line px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold">{t.baslik}</span>
                            {videoId && (t.baslangic_sn ?? (t.sayfa_baslangic ? sectionStarts?.get(t.sayfa_baslangic) : null)) != null ? (
                              <a href={watchUrl(videoId, t.baslangic_sn ?? sectionStarts?.get(t.sayfa_baslangic ?? 0))} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-md bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-700" title="Videoda bu dakikadan aç">
                                <MonitorPlay className="size-3" /> {formatTime(t.baslangic_sn ?? sectionStarts?.get(t.sayfa_baslangic ?? 0) ?? 0)}
                              </a>
                            ) : t.sayfa_baslangic ? (
                              <Link href={`/panel/dosyalar/${doc.id}/sayfa/${t.sayfa_baslangic}`} className="shrink-0 rounded-md bg-brand-50 px-1.5 py-0.5 text-xs font-semibold text-brand-700">
                                s. {t.sayfa_baslangic}{t.sayfa_bitis && t.sayfa_bitis !== t.sayfa_baslangic ? `-${t.sayfa_bitis}` : ""}
                              </Link>
                            ) : null}
                          </div>
                          {t.aciklama && <p className="mt-0.5 text-xs text-slate-500">{t.aciklama}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>
          )}

          <section id="olustur" className="scroll-mt-20">
            <h2 className="text-xl font-extrabold tracking-tight">{videoId ? "Videon hazır!" : isPhoto ? "Fotoğrafların okundu!" : "Dosyan hazır!"} Şimdi nasıl çalışmak istersin?</h2>
            <p className="mb-4 mt-1 text-sm text-slate-500">Aynı {videoId ? "videodan" : isPhoto ? "fotoğraflardan" : "belgeden"} istediğin kadar materyal oluşturabilirsin; işlemler arka planda çalışır.</p>
            <GeneratePanel documentId={doc.id} topics={analysis?.topics ?? []} pageCount={doc.page_count ?? 0} costs={costs} isVideo={!!videoId} isPhoto={isPhoto} />
          </section>

          {runningGen.length > 0 && <JobWatcher key={runningGen.map((j) => j.id).join(",")} jobs={runningGen.map(watch)} />}

          {failed.map((j) => (
            <div key={j.id} className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span className="flex-1">{JOB_LABEL[j.kind]?.replace("hazırlanıyor", "oluşturulamadı") ?? "İşlem başarısız"}: {j.error_message}</span>
              <form action={dismissJob}><input type="hidden" name="jobId" value={j.id} /><button aria-label="Kapat" className="text-red-400 hover:text-red-700"><X className="size-4" /></button></form>
            </div>
          ))}

          {hasMaterials && (
            <Card>
              <CardHeader title={videoId ? "Bu videodan oluşturduklarım" : "Bu belgeden oluşturduklarım"} />
              <ul className="divide-y divide-line p-2">
                {podcasts.map((p) => (
                  <li key={p.id}><Link href={`/panel/podcastler/${p.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><AudioLines className="size-4" /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">Podcast · {PODCAST_FORMATS[p.format]?.label ?? p.format}</p><p className="text-xs text-slate-500">{p.duration_seconds ? `${Math.floor(p.duration_seconds / 60)}:${String(p.duration_seconds % 60).padStart(2, "0")} · ` : ""}{formatDate(p.created_at, true)}</p></div>
                    <ChevronRight className="size-4 text-slate-300" />
                  </Link></li>
                ))}
                {booklets.map((b) => (
                  <li key={b.id}><Link href={`/panel/kitapciklar/${b.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><BookOpenCheck className="size-4" /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">Çalışma kitapçığı · {b.sections} konu</p><p className="text-xs text-slate-500">{BOOKLET_THEMES[b.theme]?.label} · {formatDate(b.created_at, true)}</p></div>
                    <ChevronRight className="size-4 text-slate-300" />
                  </Link></li>
                ))}
                {notes.map((n) => (
                  <li key={n.id}><Link href={`/panel/notlar/${n.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><BookOpen className="size-4" /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{NOTE_LEVELS[n.level].label}</p><p className="text-xs text-slate-500">{formatDate(n.created_at, true)}</p></div>
                    <ChevronRight className="size-4 text-slate-300" />
                  </Link></li>
                ))}
                {sets.map((s) => (
                  <li key={s.id}><Link href={`/panel/kartlar/${s.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600"><Layers className="size-4" /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">Bilgi kartları · {s.n} kart</p><p className="text-xs text-slate-500">{formatDate(s.created_at, true)}</p></div>
                    <ChevronRight className="size-4 text-slate-300" />
                  </Link></li>
                ))}
                {quizzes.map((q) => (
                  <li key={q.id}><Link href={`/panel/quiz/${q.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><ListChecks className="size-4" /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{QUIZ_KIND[q.kind]} · {q.question_count} soru</p><p className="text-xs text-slate-500">{formatDate(q.created_at, true)}</p></div>
                    {q.best && <Badge tone="green">En iyi %{Math.round(Number(q.best))}</Badge>}
                    <ChevronRight className="size-4 text-slate-300" />
                  </Link></li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 font-bold"><FileText className="size-4 text-slate-400" /> {videoId ? "Videoya soru sor" : "Belgeye soru sor"}</h2>
            <AskBox documentId={doc.id} cost={costs.pdf_soru_cevap} />
          </Card>
        </>
      )}
    </div>
  );
}
