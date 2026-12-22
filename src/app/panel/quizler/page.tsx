import Link from "next/link";
import { ChevronRight, ListChecks } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Quizlerim" };

const KIND: Record<string, string> = { quiz: "Quiz", deneme: "Deneme", dogru_yanlis: "Doğru / yanlış", acik_uclu: "Açık uçlu" };

export default async function QuizzesPage() {
  const profile = await requireProfile();
  const quizzes = await sql<{ id: string; title: string; kind: string; question_count: number; created_at: Date; best: string | null; attempts: number; open: boolean }[]>`
    select q.id, q.title, q.kind, q.question_count, q.created_at,
      (select max(score_percent)::text from quiz_attempts a where a.quiz_id = q.id and a.status = 'tamamlandi') as best,
      (select count(*)::int from quiz_attempts a where a.quiz_id = q.id and a.status = 'tamamlandi') as attempts,
      exists (select 1 from quiz_attempts a where a.quiz_id = q.id and a.status = 'devam') as open
    from quizzes q where q.user_id = ${profile.id} and q.challenge_id is null order by q.created_at desc`;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Quizlerim</h1>
          <p className="mt-1 text-slate-600">Belgelerinden oluşturduğun quiz ve deneme sınavları.</p>
        </div>
        <ButtonLink href="/panel/dosyalar?olustur=quiz">Yeni quiz oluştur</ButtonLink>
      </div>
      <Card>
        {quizzes.length === 0 ? (
          <EmptyState icon={<ListChecks className="size-5" />} title="Henüz quizin yok" description="Bir kaynak seç; sorular fotoğrafındaki, belgendeki ya da videondaki bilgilerden hazırlansın ve kaynak sayfalarıyla birlikte gelsin." action={<ButtonLink href="/panel/dosyalar?olustur=quiz">Belge seç</ButtonLink>} />
        ) : (
          <ul className="divide-y divide-line p-2">
            {quizzes.map((q) => (
              <li key={q.id}>
                <Link href={`/panel/quiz/${q.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-slate-50">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><ListChecks className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{q.title}</p>
                    <p className="text-xs text-slate-500">{KIND[q.kind]} · {q.question_count} soru · {formatDate(q.created_at)}{q.attempts ? ` · ${q.attempts} deneme` : ""}</p>
                  </div>
                  {q.open ? <Badge tone="amber">Devam ediyor</Badge> : q.best ? <Badge tone="green">En iyi %{Math.round(Number(q.best))}</Badge> : <Badge>Çözülmedi</Badge>}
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
