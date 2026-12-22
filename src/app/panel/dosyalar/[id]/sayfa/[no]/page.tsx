import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, MonitorPlay } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";
import { PPTX_MIME } from "@/lib/documents/formats";
import { formatTime, parseYouTubeId, watchUrl } from "@/lib/documents/youtube-shared";

export const metadata = { title: "Kaynak sayfa" };

/** Kaynak sayfası görüntüleyici: AI çıktılarındaki [s. N] etiketleri buraya bağlanır. */
export default async function SourcePage({ params }: PageProps<"/panel/dosyalar/[id]/sayfa/[no]">) {
  const profile = await requireProfile();
  const { id, no } = await params;
  const page = Number(no);
  if (!z.string().uuid().safeParse(id).success || !Number.isInteger(page) || page < 1) notFound();
  const [doc] = await sql<{ title: string; page_count: number | null; storage_path: string | null; mime_type: string; source_type: string; source_url: string | null }[]>`
    select title, page_count, storage_path, mime_type, source_type, source_url from documents where id = ${id} and user_id = ${profile.id}`;
  if (!doc) notFound();
  const [p] = await sql<{ content: string; start_sec: number | null; end_sec: number | null }[]>`
    select content, start_sec, end_sec from document_pages where document_id = ${id} and user_id = ${profile.id} and page_number = ${page}`;
  // Boş sayfalar kaydedilmez; belge aralığındaysa sayfa gezintisi kopmasın diye boş gösterilir.
  if (!p && page > (doc.page_count ?? 0)) notFound();

  const videoId = doc.source_type === "youtube" && doc.source_url ? parseYouTubeId(doc.source_url) : null;
  let originalUrl: string | null = null;
  if (videoId) {
    originalUrl = watchUrl(videoId, p?.start_sec ?? null);
  } else if (doc.storage_path) {
    const supabase = await createClient();
    const { data } = await supabase.storage.from("belgeler").createSignedUrl(doc.storage_path, 600);
    if (data?.signedUrl) originalUrl = doc.mime_type === "application/pdf" ? `${data.signedUrl}#page=${page}` : data.signedUrl;
  }
  const isPhoto = doc.source_type === "foto";
  const unit = videoId ? "Bölüm" : isPhoto ? "Fotoğraf" : doc.mime_type === PPTX_MIME ? "Slayt" : "Sayfa";

  const total = doc.page_count ?? page;
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/panel/dosyalar/${id}`} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> {doc.title}</Link>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold">
          {unit} {page} <span className="text-base font-semibold text-slate-400">/ {total}</span>
          {videoId && p?.start_sec != null && (
            <span className="ml-2 align-middle text-sm font-semibold text-slate-500">{formatTime(p.start_sec)}{p.end_sec != null ? `–${formatTime(p.end_sec)}` : ""}</span>
          )}
        </h1>
        <div className="flex items-center gap-2">
          {page > 1 && <Link href={`/panel/dosyalar/${id}/sayfa/${page - 1}`} className={buttonClass({ variant: "secondary", size: "sm" })} aria-label={`Önceki ${unit.toLocaleLowerCase("tr")}`}><ChevronLeft className="size-4" /></Link>}
          {page < total && <Link href={`/panel/dosyalar/${id}/sayfa/${page + 1}`} className={buttonClass({ variant: "secondary", size: "sm" })} aria-label={`Sonraki ${unit.toLocaleLowerCase("tr")}`}><ChevronRight className="size-4" /></Link>}
          {originalUrl && <a href={originalUrl} target="_blank" rel="noreferrer" className={buttonClass({ variant: "soft", size: "sm" })}>{videoId ? <MonitorPlay className="size-4" /> : <ExternalLink className="size-4" />} {videoId ? "Videoda bu dakikadan aç" : isPhoto ? "Fotoğrafı aç" : "Orijinal dosyada aç"}</a>}
        </div>
      </div>
      <Card className="p-6">
        <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-slate-400">{videoId ? "Videonun yazıya dökümü" : isPhoto ? "Fotoğraftan okunan metin" : "Belgeden çıkarılan metin"}</p>
        <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">{p?.content ?? <span className="text-slate-500">Bu {unit.toLocaleLowerCase("tr")} boş ya da okunabilir metin içermiyor.</span>}</div>
      </Card>
    </div>
  );
}
