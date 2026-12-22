"use client";
import { useActionState, useState } from "react";
import { Eye, PencilLine, X } from "lucide-react";
import { Input, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Markdown } from "@/components/markdown";
import { saveNote } from "../actions";

export function NoteEditor({ noteId, documentId, title, content, children }: { noteId: string; documentId: string | null; title: string; content: string; children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [draft, setDraft] = useState(content);
  const [state, action] = useActionState(saveNote, null);

  const [handled, setHandled] = useState<number | undefined>();
  const [source, setSource] = useState(content);
  if (state?.ok && state.at !== handled) {
    setHandled(state.at);
    setEditing(false);
  }
  if (content !== source) {
    setSource(content);
    setDraft(content);
  }

  if (!editing) {
    return (
      <div>
        <div className="mb-3 flex justify-end no-print">
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}><PencilLine className="size-4" /> Düzenle</Button>
        </div>
        {state?.ok && <p className="mb-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 no-print">{state.message}</p>}
        {children}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="noteId" value={noteId} />
      <Input name="title" defaultValue={title} maxLength={200} required aria-label="Not başlığı" className="text-base font-bold" />
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        <button type="button" onClick={() => setPreview(false)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 ${!preview ? "bg-white shadow-sm" : "text-slate-500"}`}><PencilLine className="size-4" /> Düzenle</button>
        <button type="button" onClick={() => setPreview(true)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 ${preview ? "bg-white shadow-sm" : "text-slate-500"}`}><Eye className="size-4" /> Önizle</button>
      </div>
      <Textarea name="content" value={draft} onChange={(e) => setDraft(e.target.value)} rows={24} className={`font-mono text-[13px] leading-relaxed ${preview ? "hidden" : ""}`} />
      {preview && <div className="rounded-xl border border-line p-5"><Markdown documentId={documentId}>{draft}</Markdown></div>}
      <p className="text-xs text-slate-500">Markdown kullanabilirsin: <code># Başlık</code>, <code>**kalın**</code>, <code>- madde</code>. Kaynak etiketleri <code>[s. 4]</code> biçiminde kalmalı.</p>
      {state && !state.ok && <p className="text-sm text-red-600">{state.message}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => { setDraft(content); setEditing(false); }}><X className="size-4" /> Vazgeç</Button>
        <SubmitButton pendingText="Kaydediliyor">Kaydet</SubmitButton>
      </div>
    </form>
  );
}
