import Link from "next/link";
import { AlertTriangle, AudioLines, ChevronRight, Headphones, X } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { reapStaleJobs } from "@/lib/jobs";
import { formatDate } from "@/lib/format";
import { PODCAST_FORMATS, PODCAST_FORMAT_KEYS, podcastCosts, type PodcastFormat } from "@/lib/generators/podcast";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { JobWatcher } from "../dosyalar/job-watcher";
import { dismissJob } from "../dosyalar/actions";
import { CreatePodcastForm } from "./create-form";

export const metadata = { title: "Podcastlerim" };

export const maxDuration = 300;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default async function PodcastsPage() {
  const profile = await requireProfile();
  await reapStaleJobs(profile.id);
  const [rows, docs, jobs, costs] = await Promise.all([
    sql<{ id: string; title: string; format: PodcastFormat; duration_seconds: number | null; last_position_seconds: number; created_at: Date; doc_title: string | null }[]>`
      select a.id, a.title, a.format, a.duration_seconds, a.last_position_seconds, a.created_at, d.title as doc_title
      from audio_generations a left join documents d on d.id = a.document_id
      where a.user_id = ${profile.id} and a.status = 'hazir' order by a.created_at desc`,
    sql<{ id: string; title: string; source_type: string; page_count: number | null }[]>`
      select id, title, source_type, page_count from documents where user_id = ${profile.id} and status = 'hazir' order by created_at desc limit 100`,
    sql<{ id: string; status: string; progress: number; error_message: string | null }[]>`
      select id, status, progress, error_message from generation_jobs
      where user_id = ${profile.id} and kind = 'podcast' and created_at > now() - interval '1 day'
        and (status in ('bekliyor','calisiyor') or status = 'hata') order by created_at desc`,
    podcastCosts(),
  ]);
  const running = jobs.filter((j) => j.status !== "hata");
  const failed = jobs.filter((j) => j.status === "hata");
  const formats = PODCAST_FORMAT_KEYS.map((k) => ({ key: k, label: PODCAST_FORMATS[k].label, desc: PODCAST_FORMATS[k].desc, cost: costs[k] }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Podcastlerim</h1>
        <p className="mt-1 text-slate-600">Belgelerini ve videolarını dinleyerek çalış: yolda, sporda ya da gözlerin yorulduğunda.</p>
      </div>

      <Card className="p-5">
        <h2 className="mb-4 flex items-center gap-2 font-bold"><span className="flex size-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600"><AudioLines className="size-4" /></span> Yeni podcast</h2>
        {docs.length ? (
          <>
            <CreatePodcastForm docs={docs} formats={formats} />
            <p className="mt-3 text-xs text-slate-500">Belirli bir konu için podcast istiyorsan kaynağını açıp “Podcast” seçeneğinden konu seçebilirsin.</p>
          </>
        ) : (
          <p className="text-sm text-slate-500">Podcast oluşturmak için önce bir fotoğraf, dosya ya da YouTube videosu ekle. <Link href="/panel/dosyalar/yukle" className="font-semibold text-brand-700 hover:underline">Fotoğraf veya dosya ekle</Link></p>
        )}
      </Card>

      {running.length > 0 && (
        <JobWatcher key={running.map((j) => j.id).join(",")} jobs={running.map((j) => ({ id: j.id, label: "Podcast hazırlanıyor", status: j.status, progress: j.progress }))} />
      )}
      {failed.map((j) => (
        <div key={j.id} className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">Podcast oluşturulamadı: {j.error_message}</span>
          <form action={dismissJob}><input type="hidden" name="jobId" value={j.id} /><button aria-label="Kapat" className="text-red-400 hover:text-red-700"><X className="size-4" /></button></form>
        </div>
      ))}

      <Card>
        <CardHeader title="Dinleme listem" />
        {rows.length === 0 ? (
          <EmptyState
            icon={<Headphones className="size-5" />}
            title="Henüz podcastin yok"
            description="Bir kaynak seç, formatı belirle; yapay zekâ senin için senaryoyu yazıp seslendirsin."
            action={docs.length ? undefined : <ButtonLink href="/panel/dosyalar/yukle">Fotoğraf veya dosya ekle</ButtonLink>}
          />
        ) : (
          <ul className="divide-y divide-line p-2">
            {rows.map((p) => {
              const dur = p.duration_seconds ?? 0;
              const pct = dur ? Math.min(100, (p.last_position_seconds / dur) * 100) : 0;
              return (
                <li key={p.id}>
                  <Link href={`/panel/podcastler/${p.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-slate-50">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><AudioLines className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.title}</p>
                      <p className="truncate text-xs text-slate-500">{PODCAST_FORMATS[p.format]?.label ?? p.format} · {clock(dur)}{p.doc_title ? ` · ${p.doc_title}` : ""} · {formatDate(p.created_at)}</p>
                      {pct > 0 && (
                        <div className="mt-1.5 h-1.5 max-w-xs overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-violet-500" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </div>
                    {pct >= 95 && <Badge tone="green">Dinlendi</Badge>}
                    <ChevronRight className="size-4 text-slate-300" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
