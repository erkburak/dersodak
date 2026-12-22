import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Copy, Layers } from "lucide-react";
import { sql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { copySharedSet } from "@/app/panel/kartlar/actions";

export const metadata: Metadata = { title: "Paylaşılan bilgi kartları", robots: { index: false } };

async function load(slug: string) {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(slug)) return null;
  const [set] = await sql<{ id: string; title: string; owner: string | null }[]>`
    select s.id, s.title, p.display_name as owner from flashcard_sets s join profiles p on p.id = s.user_id
    where s.share_slug = ${slug} and s.is_public`;
  return set ?? null;
}

export default async function SharedCardsPage({ params }: PageProps<"/paylasim/kartlar/[slug]">) {
  const { slug } = await params;
  const set = await load(slug);
  if (!set) notFound();
  const cards = await sql<{ id: string; front: string; back: string; explanation: string | null }[]>`
    select id, front, back, explanation from flashcards where set_id = ${set.id} order by position limit 500`;
  const user = await getSessionUser();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700"><Layers className="size-3.5" /> Paylaşılan bilgi kartları</p>
          <h1 className="text-3xl font-extrabold tracking-tight">{set.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{cards.length} kart{set.owner ? ` · ${set.owner} paylaştı` : ""}</p>
        </div>
        {user ? (
          <form action={copySharedSet}>
            <input type="hidden" name="slug" value={slug} />
            <SubmitButton pendingText="Kopyalanıyor"><Copy className="size-4" /> Kartlarıma kopyala</SubmitButton>
          </form>
        ) : (
          <ButtonLink href={`/kayit`}>Ücretsiz kaydol ve çalış</ButtonLink>
        )}
      </div>
      <ol className="space-y-3">
        {cards.map((c, i) => (
          <li key={c.id} className="grid grid-cols-[2rem_1fr] gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-[2rem_1fr_1fr]">
            <span className="font-bold text-slate-300">{i + 1}</span>
            <p className="font-semibold">{c.front}</p>
            <div className="col-start-2 sm:col-start-auto">
              <p className="text-sm text-slate-700">{c.back}</p>
              {c.explanation && <p className="mt-1 text-xs text-slate-500">{c.explanation}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
