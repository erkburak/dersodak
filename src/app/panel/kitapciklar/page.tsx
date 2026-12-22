import Link from "next/link";
import { BookOpenCheck, ChevronRight } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { BOOKLET_THEMES, type BookletTheme } from "@/lib/generators/booklet";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Çalışma kitapçıklarım" };

export default async function BookletsPage() {
  const profile = await requireProfile();
  const rows = await sql<{ id: string; title: string; theme: BookletTheme; created_at: Date; sections: number; questions: number }[]>`
    select id, title, theme, created_at, jsonb_array_length(content->'bolumler')::int as sections,
      (select coalesce(sum(jsonb_array_length(b->'sorular')), 0)::int from jsonb_array_elements(content->'bolumler') b) as questions
    from study_booklets where user_id = ${profile.id} order by created_at desc`;
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Çalışma kitapçıklarım</h1>
      <p className="mb-6 mt-1 text-slate-600">Konu anlatımı, formüller, örnekler, bilgi kartları ve testlerden oluşan, PDF olarak indirebileceğin kitapçıklar.</p>
      <Card>
        {rows.length === 0 ? (
          <EmptyState
            icon={<BookOpenCheck className="size-5" />}
            title="Henüz kitapçığın yok"
            description="Eklediğin bir fotoğrafı, belgeyi ya da videoyu aç ve “Çalışma kitapçığı” seçeneğiyle ilk kitapçığını oluştur."
            action={<ButtonLink href="/panel/dosyalar">Dosyalarıma git</ButtonLink>}
          />
        ) : (
          <ul className="divide-y divide-line p-2">
            {rows.map((b) => (
              <li key={b.id}>
                <Link href={`/panel/kitapciklar/${b.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-slate-50">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><BookOpenCheck className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{b.title}</p>
                    <p className="truncate text-xs text-slate-500">{b.sections} konu · {b.questions} test sorusu · {formatDate(b.created_at)}</p>
                  </div>
                  <Badge tone="slate" className="hidden sm:inline-flex">{BOOKLET_THEMES[b.theme]?.label}</Badge>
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
