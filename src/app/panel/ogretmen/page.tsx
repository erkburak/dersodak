import Link from "next/link";
import { ChevronRight, GraduationCap, MessagesSquare } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getCreditCost } from "@/lib/credits";
import { formatDate } from "@/lib/format";
import { TEACHER_MODES, type TeacherMode } from "@/lib/teacher";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { startConversation } from "./actions";

export const metadata = { title: "AI öğretmen" };

export default async function TeacherPage({ searchParams }: PageProps<"/panel/ogretmen">) {
  const profile = await requireProfile();
  const sp = await searchParams;
  const konu = typeof sp.konu === "string" ? sp.konu.slice(0, 120) : "";
  const belge = typeof sp.belge === "string" ? sp.belge : "";
  const docs = await sql<{ id: string; title: string }[]>`select id, title from documents where user_id = ${profile.id} and status = 'hazir' order by created_at desc limit 100`;
  const convs = await sql<{ id: string; title: string; mode: TeacherMode; updated_at: Date; doc_title: string | null; n: number }[]>`
    select c.id, c.title, c.mode, c.updated_at, d.title as doc_title, (select count(*)::int from ai_messages m where m.conversation_id = c.id) as n
    from ai_conversations c left join documents d on d.id = c.document_id
    where c.user_id = ${profile.id} order by c.updated_at desc limit 50`;
  const cost = await getCreditCost("ogretmen");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">AI öğretmen</h1>
        <p className="mt-1 text-slate-600">Belgelerin üzerinden ders anlatan, soru soran ve eksiklerini bulan kişisel öğretmenin.</p>
      </div>

      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 font-bold"><GraduationCap className="size-5 text-brand-600" /> Yeni ders başlat</h2>
        <form action={startConversation} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="documentId">Kaynak</Label>
            <Select id="documentId" name="documentId" defaultValue={docs.some((d) => d.id === belge) ? belge : docs[0]?.id ?? ""}>
              {docs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
              <option value="">Belgesiz genel sohbet (kaynak dışı bilgi olarak işaretlenir)</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="mode">Çalışma modu</Label>
            <Select id="mode" name="mode" defaultValue="anlat">
              {Object.entries(TEACHER_MODES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="konu">Konu (isteğe bağlı)</Label>
            <Input id="konu" name="konu" defaultValue={konu} maxLength={120} placeholder="Ör. Hücre bölünmesi" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <p className="text-xs text-slate-500">Her mesaj {cost} kredi. Cevaplar kaynağına dayanır ve kaynak sayfalarını gösterir.</p>
            <SubmitButton pendingText="Açılıyor">Derse başla</SubmitButton>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader title="Geçmiş derslerim" />
        {convs.length === 0 ? (
          <EmptyState icon={<MessagesSquare className="size-5" />} title="Henüz bir dersin yok" description="Yukarıdan bir kaynak ve mod seçerek ilk dersini başlat." />
        ) : (
          <ul className="divide-y divide-line p-2">
            {convs.map((c) => (
              <li key={c.id}>
                <Link href={`/panel/ogretmen/${c.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><MessagesSquare className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{c.title}</p>
                    <p className="truncate text-xs text-slate-500">{c.doc_title ? "Belgeye dayalı" : "Genel"} · {c.n} mesaj · {formatDate(c.updated_at, true)}</p>
                  </div>
                  <Badge tone="brand" className="hidden sm:inline-flex">{TEACHER_MODES[c.mode]?.label ?? c.mode}</Badge>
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
