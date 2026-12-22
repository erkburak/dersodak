import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { LogoImage } from "@/components/logo";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Kartları yazdır" };

export default async function PrintCardsPage({ params }: PageProps<"/panel/kartlar/[id]/yazdir">) {
  const profile = await requireProfile();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [set] = await sql<{ title: string }[]>`select title from flashcard_sets where id = ${id} and user_id = ${profile.id}`;
  if (!set) notFound();
  const cards = await sql<{ id: string; front: string; back: string; explanation: string | null; source_page: number | null }[]>`
    select id, front, back, explanation, source_page from flashcards where set_id = ${id} order by position`;
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between gap-3 no-print">
        <Link href={`/panel/kartlar/${id}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Sete dön</Link>
        <PrintButton variant="primary" />
      </div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="mb-1 text-2xl font-extrabold">{set.title}</h1>
          <p className="text-sm text-slate-500">{cards.length} bilgi kartı</p>
        </div>
        <LogoImage className="h-9" />
      </div>
      <ol className="space-y-3">
        {cards.map((c, i) => (
          <li key={c.id} className="print-card grid grid-cols-[2rem_1fr_1fr] gap-4 rounded-xl border border-line bg-white p-4 text-sm">
            <span className="font-bold text-slate-400">{i + 1}.</span>
            <p className="font-semibold">{c.front}</p>
            <div>
              <p>{c.back}</p>
              {c.explanation && <p className="mt-1 text-xs text-slate-500">{c.explanation}</p>}
              {c.source_page && <p className="mt-1 text-[11px] text-slate-400">Kaynak: s. {c.source_page}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
