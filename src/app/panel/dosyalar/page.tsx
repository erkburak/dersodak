import Link from "next/link";
import { Camera, ChevronRight, FileText, Image as ImageIcon, MonitorPlay } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { reapStaleJobs } from "@/lib/jobs";
import { formatBytes, formatDate } from "@/lib/format";
import { formatTime } from "@/lib/documents/youtube-shared";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Dosyalarım" };

export default async function DocumentsPage({ searchParams }: PageProps<"/panel/dosyalar">) {
  const profile = await requireProfile();
  await reapStaleJobs(profile.id);
  const sp = await searchParams;
  const docs = await sql<{ id: string; title: string; status: string; mime_type: string; size_bytes: number; page_count: number | null; created_at: Date; materials: number; source_type: string; duration_sec: number | null }[]>`
    select d.id, d.title, d.status, d.mime_type, d.size_bytes, d.page_count, d.created_at, d.source_type, d.duration_sec,
      ((select count(*) from generated_notes n where n.document_id = d.id) + (select count(*) from flashcard_sets s where s.document_id = d.id) + (select count(*) from quizzes q where q.document_id = d.id))::int as materials
    from documents d where d.user_id = ${profile.id} order by d.created_at desc`;
  const intent = sp.olustur === "quiz" ? "quiz" : sp.olustur === "kart" ? "bilgi kartı" : null;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Dosyalarım</h1>
          <p className="mt-1 text-slate-600">{intent ? `Hangi kaynaktan ${intent} oluşturmak istersin?` : "Fotoğrafların, belgelerin ve videoların; onlardan oluşturduğun materyaller."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/panel/dosyalar/youtube" variant="secondary"><MonitorPlay className="size-4 text-red-600" /> YouTube videosu</ButtonLink>
          <ButtonLink href="/panel/dosyalar/yukle"><Camera className="size-4" /> Fotoğraf veya dosya ekle</ButtonLink>
        </div>
      </div>
      {sp.silindi === "1" && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Belge silindi.</p>}
      <Card>
        {docs.length === 0 ? (
          <EmptyState icon={<Camera className="size-5" />} title="Henüz bir kaynağın yok" description="Defterinin fotoğrafını çek ya da dosyanı yükle; okuyup özetini çıkaralım, ardından ders notu, bilgi kartı ve quiz oluştur." action={<ButtonLink href="/panel/dosyalar/yukle"><Camera className="size-4" /> Fotoğraf veya dosya ekle</ButtonLink>} />
        ) : (
          <ul className="divide-y divide-line p-2">
            {docs.map((d) => (
              <li key={d.id}>
                <Link href={`/panel/dosyalar/${d.id}${intent ? "#olustur" : ""}`} className="flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-slate-50">
                  <span className={`flex size-11 items-center justify-center rounded-xl ${d.source_type === "youtube" ? "bg-red-50 text-red-600" : d.source_type === "foto" || d.mime_type.startsWith("image/") ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-600"}`}>
                    {d.source_type === "youtube" ? <MonitorPlay className="size-5" /> : d.source_type === "foto" ? <Camera className="size-5" /> : d.mime_type.startsWith("image/") ? <ImageIcon className="size-5" /> : <FileText className="size-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{d.title}</p>
                    <p className="text-xs text-slate-500">
                      {formatDate(d.created_at)} ·{" "}
                      {d.source_type === "youtube"
                        ? `YouTube${d.duration_sec ? ` · ${formatTime(d.duration_sec)}` : ""}${d.page_count ? ` · ${d.page_count} bölüm` : ""}`
                        : `${formatBytes(Number(d.size_bytes))}${d.page_count ? ` · ${d.page_count} ${d.source_type === "foto" ? "fotoğraf" : "sayfa"}` : ""}`}
                      {d.materials ? ` · ${d.materials} materyal` : ""}
                    </p>
                  </div>
                  {d.status === "hazir" ? <Badge tone="green">Hazır</Badge> : d.status === "hata" ? <Badge tone="red">Hata</Badge> : <Badge tone="amber">İşleniyor</Badge>}
                  <ChevronRight className="size-4 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
