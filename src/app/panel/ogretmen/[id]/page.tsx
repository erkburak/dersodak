import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, Layers, ListChecks, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getCreditCost } from "@/lib/credits";
import { TEACHER_MODES, type TeacherMode } from "@/lib/teacher";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteConversation, setConversationMode } from "../actions";
import { Chat } from "./chat";
import { ModeSelect } from "./mode-select";

export const metadata = { title: "AI öğretmen dersi" };

export const maxDuration = 120;

export default async function ConversationPage({ params, searchParams }: PageProps<"/panel/ogretmen/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [conv] = await sql<{ id: string; title: string; mode: TeacherMode; document_id: string | null; doc_title: string | null }[]>`
    select c.id, c.title, c.mode, c.document_id, d.title as doc_title
    from ai_conversations c left join documents d on d.id = c.document_id where c.id = ${id} and c.user_id = ${profile.id}`;
  if (!conv) notFound();
  const messages = await sql<{ id: number; role: "user" | "assistant"; content: string }[]>`
    select id::int, role, content from ai_messages where conversation_id = ${id} order by id`;
  const konu = typeof sp.konu === "string" ? sp.konu.slice(0, 120) : "";
  const cost = await getCreditCost("ogretmen");

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href="/panel/ogretmen" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> AI öğretmen</Link>
        <form action={deleteConversation}>
          <input type="hidden" name="conversationId" value={id} />
          <SubmitButton variant="ghost" size="sm" className="text-xs text-slate-400 hover:bg-red-50 hover:text-red-600" confirm="Bu sohbet ve tüm mesajları kalıcı olarak silinecek. Devam edilsin mi?"><Trash2 className="size-3.5" /> Sohbeti sil</SubmitButton>
        </form>
      </div>
      <div className="mb-5 rounded-2xl border border-line bg-white p-4">
        <h1 className="truncate text-lg font-extrabold">{conv.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <ModeSelect action={setConversationMode} conversationId={id} mode={conv.mode} options={Object.entries(TEACHER_MODES).map(([k, v]) => ({ value: k, label: v.label }))} />
          {conv.document_id ? (
            <>
              <ButtonLink href={`/panel/dosyalar/${conv.document_id}`} variant="ghost" size="sm"><FileText className="size-4" /> Belge</ButtonLink>
              <ButtonLink href={`/panel/dosyalar/${conv.document_id}#olustur`} variant="ghost" size="sm"><ListChecks className="size-4" /> Mini quiz</ButtonLink>
              <ButtonLink href={`/panel/dosyalar/${conv.document_id}#olustur`} variant="ghost" size="sm"><Layers className="size-4" /> Bilgi kartı</ButtonLink>
            </>
          ) : (
            <span className="text-xs text-amber-700">Bu sohbet bir belgeye bağlı değil; cevaplar genel bilgiye dayanır.</span>
          )}
        </div>
      </div>
      <Chat conversationId={id} documentId={conv.document_id} messages={messages} mode={conv.mode} initialInput={konu && messages.length === 0 ? `${konu} konusunu bana anlatır mısın?` : ""} cost={cost} />
    </div>
  );
}
