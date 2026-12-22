import type { Metadata } from "next";
import { Megaphone } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { listAnnouncements, type AnnouncementRow } from "@/lib/announcements";
import { toLocalInput } from "@/lib/announcement-form";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteAnnouncement, setAnnouncementActive } from "../actions";
import { AdminPageHeader } from "../page-header";
import { AnnouncementEditor } from "./editor";

export const metadata: Metadata = { title: "Duyurular" };

const when = (d: Date) => d.toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

function status(a: AnnouncementRow, now: Date) {
  if (!a.is_active) return { label: "Kapalı", tone: "bg-slate-100 text-slate-700" };
  if (a.ends_at && a.ends_at <= now) return { label: "Süresi doldu", tone: "bg-slate-100 text-slate-700" };
  if (a.starts_at && a.starts_at > now) return { label: "Planlandı", tone: "bg-amber-100 text-amber-900" };
  return { label: "Yayında", tone: "bg-emerald-100 text-emerald-800" };
}

export default async function AnnouncementsPage() {
  await requireAdmin();
  const rows = await listAnnouncements();
  const now = new Date();
  return (
    <>
      <AdminPageHeader title="Duyurular" description="Öğrenci panelinin üst çubuğunda görünür; telefonda ana sayfanın en üstünde yer alır. Birden fazlası yayındaysa bilgisayarda sırayla döner, telefonda dokununca geçilir; en yeni 5 tanesi gösterilir. Soru çözme ekranında gizlenir." />
      <Card>
        <CardHeader title="Yeni duyuru" />
        <div className="p-5"><AnnouncementEditor /></div>
      </Card>
      <Card className="mt-5">
        <CardHeader title="Tüm duyurular" />
        {rows.length === 0 ? (
          <EmptyState icon={<Megaphone className="size-5" />} title="Henüz duyuru yok" description="Yukarıdan ilk duyurunu ekleyebilirsin." />
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {rows.map((a) => {
              const s = status(a, now);
              return (
                <li key={a.id} className="p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-2xl" aria-hidden>{a.emoji}</span>
                    <div className="min-w-0 flex-1 basis-52">
                      <p className="font-bold">{a.title}</p>
                      <p className="text-xs text-slate-500">
                        {a.starts_at ? when(a.starts_at) : when(a.created_at)} – {a.ends_at ? when(a.ends_at) : "süresiz"}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.tone}`}>{s.label}</span>
                    <ActionForm action={setAnnouncementActive} inlineMessage>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="active" value={String(!a.is_active)} />
                      <SubmitButton size="sm" variant="secondary">{a.is_active ? "Kapat" : "Aç"}</SubmitButton>
                    </ActionForm>
                    <ActionForm action={deleteAnnouncement} inlineMessage>
                      <input type="hidden" name="id" value={a.id} />
                      <SubmitButton size="sm" variant="ghost" confirm={`"${a.title}" duyurusu kalıcı olarak silinsin mi?`}>Sil</SubmitButton>
                    </ActionForm>
                  </div>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-semibold text-brand-700">Düzenle</summary>
                    <div className="mt-4">
                      <AnnouncementEditor
                        id={a.id}
                        initial={{ emoji: a.emoji, title: a.title, body: a.body, theme: a.theme, link_url: a.link_url ?? "", link_label: a.link_label ?? "", starts_at: toLocalInput(a.starts_at), ends_at: toLocalInput(a.ends_at) }}
                      />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
