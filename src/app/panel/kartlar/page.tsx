import Link from "next/link";
import { ChevronRight, Layers, RotateCcw, Star } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Bilgi kartlarım" };

export default async function CardsPage() {
  const profile = await requireProfile();
  const sets = await sql<{ id: string; title: string; created_at: Date; total: number; due: number; learned: number; favs: number }[]>`
    select s.id, s.title, s.created_at,
      count(f.id)::int as total,
      count(f.id) filter (where f.due_at <= now())::int as due,
      count(f.id) filter (where f.repetitions >= 2)::int as learned,
      count(f.id) filter (where f.is_favorite)::int as favs
    from flashcard_sets s left join flashcards f on f.set_id = s.id
    where s.user_id = ${profile.id} group by s.id order by s.created_at desc`;
  const due = sets.reduce((a, s) => a + s.due, 0);
  const favs = sets.reduce((a, s) => a + s.favs, 0);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Bilgi kartlarım</h1>
          <p className="mt-1 text-slate-600">Aralıklı tekrarla, zorlandığın kartları daha sık görürsün.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {favs > 0 && <ButtonLink href="/panel/kartlar/tekrar?favori=1" variant="secondary"><Star className="size-4" /> Favoriler ({favs})</ButtonLink>}
          {due > 0 && <ButtonLink href="/panel/kartlar/tekrar"><RotateCcw className="size-4" /> {due} kartı tekrar et</ButtonLink>}
        </div>
      </div>
      <Card>
        {sets.length === 0 ? (
          <EmptyState icon={<Layers className="size-5" />} title="Henüz bilgi kartın yok" description="Eklediğin bir fotoğrafı, belgeyi ya da videoyu aç ve “Bilgi kartları” seçeneğiyle ilk setini oluştur." action={<ButtonLink href="/panel/dosyalar?olustur=kart">Belge seç</ButtonLink>} />
        ) : (
          <ul className="divide-y divide-line p-2">
            {sets.map((s) => (
              <li key={s.id}>
                <Link href={`/panel/kartlar/${s.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-slate-50">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><Layers className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{s.title}</p>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="w-28"><ProgressBar value={s.total ? (s.learned / s.total) * 100 : 0} tone="green" /></div>
                      <span className="text-xs text-slate-500">{s.learned}/{s.total} öğrenildi · {formatDate(s.created_at)}</span>
                    </div>
                  </div>
                  {s.due > 0 && <Badge tone="amber">{s.due} tekrar</Badge>}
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
