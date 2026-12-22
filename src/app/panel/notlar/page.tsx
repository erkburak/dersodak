import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { NOTE_LEVELS, type NoteLevel } from "@/lib/generators/notes";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Ders notlarım" };

export default async function NotesPage() {
  const profile = await requireProfile();
  const notes = await sql<{ id: string; title: string; level: NoteLevel; created_at: Date; doc_title: string | null }[]>`
    select n.id, n.title, n.level, n.created_at, d.title as doc_title
    from generated_notes n left join documents d on d.id = n.document_id
    where n.user_id = ${profile.id} order by n.created_at desc`;
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Ders notlarım</h1>
      <p className="mb-6 mt-1 text-slate-600">Belgelerinden oluşturduğun akıllı ders notları.</p>
      <Card>
        {notes.length === 0 ? (
          <EmptyState icon={<BookOpen className="size-5" />} title="Henüz ders notun yok" description="Eklediğin bir fotoğrafı, belgeyi ya da videoyu aç ve “Akıllı ders notu” seçeneğiyle ilk notunu oluştur." action={<ButtonLink href="/panel/dosyalar">Dosyalarıma git</ButtonLink>} />
        ) : (
          <ul className="divide-y divide-line p-2">
            {notes.map((n) => (
              <li key={n.id}>
                <Link href={`/panel/notlar/${n.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-slate-50">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><BookOpen className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{n.title}</p>
                    <p className="truncate text-xs text-slate-500">{n.doc_title ? `${n.doc_title} · ` : ""}{formatDate(n.created_at)}</p>
                  </div>
                  <Badge tone="brand" className="hidden sm:inline-flex">{NOTE_LEVELS[n.level].label}</Badge>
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
