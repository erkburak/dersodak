import Link from "next/link";
import { ArrowLeft, PartyPopper } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Card, EmptyState } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Study, type StudyCard } from "../study";

export const metadata = { title: "Kart tekrarı" };

export default async function ReviewPage({ searchParams }: PageProps<"/panel/kartlar/tekrar">) {
  const profile = await requireProfile();
  const sp = await searchParams;
  const favOnly = sp.favori === "1";
  const cards = favOnly
    ? await sql<StudyCard[]>`
        select f.id, f.front, f.back, f.explanation, f.source_page, f.is_favorite, s.document_id
        from flashcards f join flashcard_sets s on s.id = f.set_id
        where f.user_id = ${profile.id} and f.is_favorite order by random() limit 100`
    : await sql<StudyCard[]>`
        select f.id, f.front, f.back, f.explanation, f.source_page, f.is_favorite, s.document_id
        from flashcards f join flashcard_sets s on s.id = f.set_id
        where f.user_id = ${profile.id} and f.due_at <= now() order by f.due_at limit 50`;

  return (
    <div>
      <Link href="/panel/kartlar" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Bilgi kartlarım</Link>
      <h1 className="mb-6 text-2xl font-extrabold tracking-tight">{favOnly ? "Favori kartlarım" : "Bugünkü tekrar"}</h1>
      {cards.length === 0 ? (
        <Card>
          <EmptyState icon={<PartyPopper className="size-5" />} title={favOnly ? "Favori kartın yok" : "Bugünlük tekrar bitti!"} description={favOnly ? "Çalışırken kartların yanındaki yıldıza dokunarak favorilere ekleyebilirsin." : "Tekrar zamanı gelen kart kalmadı. Yeni kartlar oluşturabilir ya da yarın tekrar gelebilirsin."} action={<ButtonLink href="/panel/kartlar" variant="secondary">Kart setlerime dön</ButtonLink>} />
        </Card>
      ) : (
        <Study cards={cards} backHref="/panel/kartlar" />
      )}
    </div>
  );
}
