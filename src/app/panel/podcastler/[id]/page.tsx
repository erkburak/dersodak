import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, MonitorPlay, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PODCAST_FORMATS, type PodcastChapter, type PodcastFormat, type PodcastScript } from "@/lib/generators/podcast";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { PodcastPlayer } from "./player";
import { deletePodcast } from "../actions";

export const metadata = { title: "Podcast" };

export default async function PodcastPage({ params }: PageProps<"/panel/podcastler/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [p] = await sql<{
    id: string; title: string; format: PodcastFormat; script: string | null; duration_seconds: number | null; chapters: PodcastChapter[];
    last_position_seconds: number; created_at: Date; document_id: string | null; doc_title: string | null; source_type: string | null;
  }[]>`
    select a.id, a.title, a.format, a.script, a.duration_seconds, a.chapters, a.last_position_seconds, a.created_at, a.document_id,
      d.title as doc_title, d.source_type
    from audio_generations a left join documents d on d.id = a.document_id
    where a.id = ${id} and a.user_id = ${profile.id} and a.status = 'hazir'`;
  if (!p) notFound();

  let script: PodcastScript | null = null;
  try {
    script = p.script ? (JSON.parse(p.script) as PodcastScript) : null;
  } catch {
    script = null;
  }
  const fmt = PODCAST_FORMATS[p.format];
  const minutes = Math.round((p.duration_seconds ?? 0) / 60);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/panel/podcastler" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Podcastlerim</Link>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">{fmt?.label ?? p.format}</Badge>
          <span className="text-sm text-slate-500">{minutes ? `${minutes} dk · ` : ""}{formatDate(p.created_at)}</span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{p.title}</h1>
        {p.document_id && p.doc_title && (
          <Link href={`/panel/dosyalar/${p.document_id}`} className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-brand-700">
            {p.source_type === "youtube" ? <MonitorPlay className="size-4" /> : <FileText className="size-4" />} {p.doc_title}
          </Link>
        )}
      </div>

      <PodcastPlayer
        id={p.id}
        title={p.title}
        duration={p.duration_seconds ?? 0}
        chapters={p.chapters ?? []}
        script={script}
        initialPosition={p.last_position_seconds}
        duo={!!fmt?.duo}
      />

      <p className="text-xs leading-relaxed text-slate-500">
        Bu podcast kaynağından yapay zekâ ile yazıldı ve yapay zekâ sesleriyle seslendirildi. Önemli bilgileri kaynağından kontrol et. Dinlediğin süre günlük çalışma süreni ekler.
      </p>

      <form action={deletePodcast} className="flex justify-end">
        <input type="hidden" name="id" value={p.id} />
        <SubmitButton variant="ghost" size="sm" className="text-slate-500 hover:bg-red-50 hover:text-red-600" confirm="Podcast ve ses dosyası kalıcı olarak silinecek. Devam edilsin mi?">
          <Trash2 className="size-4" /> Podcast'i sil
        </SubmitButton>
      </form>
    </div>
  );
}
