import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { NOTE_LEVELS, type NoteLevel } from "@/lib/generators/notes";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Markdown } from "@/components/markdown";
import { PrintButton } from "@/components/print-button";
import { StudyTimer } from "@/components/study-timer";
import { deleteNote } from "../actions";
import { NoteEditor } from "./note-editor";

export const metadata = { title: "Ders notu" };

export default async function NotePage({ params }: PageProps<"/panel/notlar/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [note] = await sql<{ id: string; title: string; level: NoteLevel; content_md: string; is_edited: boolean; created_at: Date; updated_at: Date; document_id: string | null; doc_title: string | null; source_type: string | null }[]>`
    select n.id, n.title, n.level, n.content_md, n.is_edited, n.created_at, n.updated_at, n.document_id, d.title as doc_title, d.source_type
    from generated_notes n left join documents d on d.id = n.document_id
    where n.id = ${id} and n.user_id = ${profile.id}`;
  if (!note) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <StudyTimer activity="not" refId={note.id} />
      <div className="no-print">
        <Link href={note.document_id ? `/panel/dosyalar/${note.document_id}` : "/panel/notlar"} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink">
          <ArrowLeft className="size-4" /> {note.doc_title ?? "Notlarım"}
        </Link>
      </div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 flex flex-wrap gap-2">
            <Badge tone="brand">{NOTE_LEVELS[note.level].label}</Badge>
            {note.is_edited && <Badge>Düzenlendi</Badge>}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">{note.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{formatDate(note.created_at)}{note.is_edited ? ` · Son düzenleme ${formatDate(note.updated_at, true)}` : ""}</p>
        </div>
        <div className="flex gap-2 no-print">
          <PrintButton />
          <form action={deleteNote}>
            <input type="hidden" name="noteId" value={note.id} />
            <SubmitButton variant="ghost" size="sm" className="text-slate-500 hover:bg-red-50 hover:text-red-600" confirm="Bu ders notu kalıcı olarak silinecek. Devam edilsin mi?"><Trash2 className="size-4" /> Sil</SubmitButton>
          </form>
        </div>
      </div>

      <p className="mb-4 flex items-start gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600 no-print">
        <Info className="mt-0.5 size-4 shrink-0 text-slate-400" />
        <span>Bu not yalnızca yüklediğin belgeden hazırlandı. <b>[s. N]</b> etiketleri bilginin geçtiği sayfayı gösterir; tıklayınca kaynağı açar. Belgede olmayan ek bilgiler “Ek bilgi” olarak işaretlenir.</span>
      </p>

      <Card className="p-5 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <NoteEditor noteId={note.id} documentId={note.document_id} title={note.title} content={note.content_md}>
          <Markdown documentId={note.document_id} citeLabel={note.source_type === "youtube" ? "b." : "s."}>{note.content_md}</Markdown>
        </NoteEditor>
      </Card>
    </div>
  );
}
