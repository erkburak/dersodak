"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Markdown } from "@/components/markdown";
import { askDocumentAction } from "../actions";

export function AskBox({ documentId, cost }: { documentId: string; cost: number }) {
  const [state, action] = useActionState(askDocumentAction, null);
  return (
    <div>
      <form action={action} className="flex gap-2">
        <input type="hidden" name="documentId" value={documentId} />
        <Input name="question" placeholder="Belgene bir soru sor: Ör. Mitoz ile mayoz arasındaki fark ne?" maxLength={1000} required />
        <SubmitButton pendingText="..." className="shrink-0"><Send className="size-4" /><span className="hidden sm:inline">Sor</span></SubmitButton>
      </form>
      <p className="mt-1.5 text-xs text-slate-400">Her soru {cost} kredi. Cevaplar yalnızca kaynağındaki bilgilere dayanır.</p>
      {state && !state.ok && <p className="mt-3 text-sm text-red-600">{state.message}</p>}
      {state?.ok && state.answer && (
        <div className="mt-4 rounded-2xl bg-slate-50 p-4">
          <p className="mb-2 text-sm font-semibold text-slate-500">{state.question}</p>
          <Markdown documentId={documentId} className="text-sm">{state.answer}</Markdown>
          {!!state.citations?.length && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {state.citations.map((c) => (
                <Link key={c.page} href={`/panel/dosyalar/${documentId}/sayfa/${c.page}`} className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 hover:bg-brand-100">Sayfa {c.page}</Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
