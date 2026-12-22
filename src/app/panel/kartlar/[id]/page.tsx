import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, Link2, Play, Plus, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { publicEnv } from "@/lib/env";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { addCard, deleteSet, toggleShare } from "../actions";
import { Study, type StudyCard } from "../study";
import { CardRow } from "./card-row";

export const metadata = { title: "Bilgi kartı seti" };

function dueLabel(due: Date, reps: number) {
  if (reps === 0) return "Yeni kart";
  const days = Math.round((due.getTime() - Date.now()) / 86400000);
  if (days <= 0) return "Tekrar zamanı geldi";
  return `Sonraki tekrar: ${days} gün sonra`;
}

export default async function CardSetPage({ params, searchParams }: PageProps<"/panel/kartlar/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [set] = await sql<{ id: string; title: string; document_id: string | null; is_public: boolean; share_slug: string | null; doc_title: string | null }[]>`
    select s.id, s.title, s.document_id, s.is_public, s.share_slug, d.title as doc_title
    from flashcard_sets s left join documents d on d.id = s.document_id where s.id = ${id} and s.user_id = ${profile.id}`;
  if (!set) notFound();
  const cards = await sql<(StudyCard & { due_at: Date; repetitions: number })[]>`
    select id, front, back, explanation, source_page, is_favorite, ${set.document_id}::uuid as document_id, due_at, repetitions
    from flashcards where set_id = ${id} and user_id = ${profile.id} order by position`;

  if (sp.calis === "1" && cards.length) {
    const list = sp.sadece === "tekrar" ? cards.filter((c) => c.due_at <= new Date()) : cards;
    return (
      <div>
        <Link href={`/panel/kartlar/${id}`} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> {set.title}</Link>
        <Study cards={list.length ? list : cards} backHref={`/panel/kartlar/${id}`} refId={id} />
      </div>
    );
  }

  const due = cards.filter((c) => c.due_at <= new Date()).length;
  const shareUrl = set.is_public && set.share_slug ? `${publicEnv.siteUrl}/paylasim/kartlar/${set.share_slug}` : null;

  return (
    <div className="space-y-6">
      <Link href={set.document_id ? `/panel/dosyalar/${set.document_id}` : "/panel/kartlar"} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink">
        <ArrowLeft className="size-4" /> {set.doc_title ?? "Bilgi kartlarım"}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{set.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{cards.length} kart · {due} tekrar bekliyor</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {due > 0 && due < cards.length && <ButtonLink href={`/panel/kartlar/${id}?calis=1&sadece=tekrar`} variant="secondary">Yalnızca tekrarlar ({due})</ButtonLink>}
          {cards.length > 0 && <ButtonLink href={`/panel/kartlar/${id}?calis=1`}><Play className="size-4" /> Çalışmaya başla</ButtonLink>}
        </div>
      </div>

      <Card className="flex flex-wrap items-center gap-2 p-3">
        <ButtonLink href={`/panel/kartlar/${id}/yazdir`} variant="ghost" size="sm"><Download className="size-4" /> PDF olarak indir</ButtonLink>
        <form action={toggleShare}>
          <input type="hidden" name="setId" value={id} />
          <SubmitButton variant="ghost" size="sm"><Link2 className="size-4" /> {set.is_public ? "Paylaşımı kapat" : "Paylaşım bağlantısı oluştur"}</SubmitButton>
        </form>
        <form action={deleteSet} className="ml-auto">
          <input type="hidden" name="setId" value={id} />
          <SubmitButton variant="ghost" size="sm" className="text-slate-500 hover:bg-red-50 hover:text-red-600" confirm="Bu set ve içindeki tüm kartlar kalıcı olarak silinecek. Devam edilsin mi?"><Trash2 className="size-4" /> Seti sil</SubmitButton>
        </form>
        {shareUrl && (
          <div className="w-full rounded-xl bg-brand-50/60 p-3 text-sm">
            <p className="mb-1.5 font-semibold text-brand-800">Bağlantıya sahip olan herkes bu kartları görebilir ve kendi hesabına kopyalayabilir.</p>
            <Input readOnly value={shareUrl} className="h-9 font-mono text-xs" aria-label="Paylaşım bağlantısı" />
          </div>
        )}
      </Card>

      <div className="space-y-2">
        {cards.map((c) => <CardRow key={c.id} card={{ id: c.id, front: c.front, back: c.back, explanation: c.explanation, is_favorite: c.is_favorite, due_label: dueLabel(c.due_at, c.repetitions) }} />)}
      </div>

      <Card className="p-5">
        <h2 className="mb-3 flex items-center gap-2 font-bold"><Plus className="size-4" /> Kart ekle</h2>
        <ActionForm action={addCard} resetOnSuccess className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input type="hidden" name="setId" value={id} />
          <Input name="front" placeholder="Ön yüz: soru veya kavram" required maxLength={1000} />
          <Input name="back" placeholder="Arka yüz: cevap" required maxLength={3000} />
          <SubmitButton pendingText="Ekleniyor">Ekle</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
