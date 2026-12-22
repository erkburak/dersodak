"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { ArrowUp, GraduationCap, Loader2 } from "lucide-react";
import { Markdown } from "@/components/markdown";
import { sendTeacherMessage } from "../actions";

type Msg = { id: number; role: "user" | "assistant"; content: string };

const STARTERS: Record<string, string[]> = {
  anlat: ["Bu belgenin ana konusunu bana baştan anlat.", "En önemli kavramları sırayla açıklar mısın?"],
  soru_sorarak: ["Bana sorular sorarak konuyu öğret.", "Önce ne bildiğimi test ederek başla."],
  sinava_hazirla: ["Bu konudan sınavda nasıl sorular çıkar?", "Bana sınav tarzında bir soru sor."],
  eksiklerimi_bul: ["Eksiklerimi bulmak için bana kısa sorular sor."],
  orneklerle: ["Ana kavramları örneklerle açıklar mısın?"],
  hizli_tekrar: ["Hızlı bir tekrar yaptır."],
};

function SendButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50" aria-label="Gönder">
      {pending ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
    </button>
  );
}

function Pending({ text }: { text: string }) {
  const { pending } = useFormStatus();
  if (!pending || !text) return null;
  return (
    <>
      <div className="flex justify-end"><div className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-[15px] text-white">{text}</div></div>
      <div className="flex items-center gap-2 text-sm text-slate-500"><GraduationCap className="size-4 text-brand-600" /> Öğretmenin düşünüyor<span className="animate-pulse">...</span></div>
    </>
  );
}

export function Chat({ conversationId, documentId, messages, mode, initialInput, cost }: { conversationId: string; documentId: string | null; messages: Msg[]; mode: string; initialInput: string; cost: number }) {
  const [state, action] = useActionState(sendTeacherMessage, null);
  const [input, setInput] = useState(initialInput);
  const [sent, setSent] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sent]);
  const [handled, setHandled] = useState<number | undefined>();
  if (state && !state.ok && state.at !== handled) {
    setHandled(state.at);
    setInput(sent);
  }

  return (
    <form
      ref={formRef}
      action={(fd) => {
        setSent(String(fd.get("message") ?? ""));
        setInput("");
        return action(fd);
      }}
      className="flex min-h-[calc(100dvh-14rem)] flex-col"
    >
      <input type="hidden" name="conversationId" value={conversationId} />
      <div className="flex-1 space-y-5 pb-4">
        {messages.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line p-6 text-center">
            <GraduationCap className="mx-auto size-8 text-brand-600" />
            <p className="mt-2 font-bold">Hazırım! Nereden başlayalım?</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {(STARTERS[mode] ?? STARTERS.anlat).map((s) => (
                <button key={s} type="button" onClick={() => setInput(s)} className="rounded-full border border-line bg-white px-3 py-1.5 text-sm hover:border-brand-300 hover:bg-brand-50">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-[15px] text-white">{m.content}</div>
            </div>
          ) : (
            <div key={m.id} className="flex gap-3">
              <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><GraduationCap className="size-4" /></span>
              <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-line bg-white px-4 py-3">
                <Markdown documentId={documentId} className="text-[15px]">{m.content}</Markdown>
              </div>
            </div>
          ),
        )}
        <Pending text={sent} />
        {state && !state.ok && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{state.message}</p>}
        <div ref={endRef} />
      </div>

      <div className="sticky bottom-20 rounded-2xl border border-line bg-white p-2 shadow-[var(--shadow-soft)] lg:bottom-4">
        <div className="flex items-end gap-2">
          <textarea
            name="message"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (input.trim()) formRef.current?.requestSubmit();
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Öğretmenine bir şey sor..."
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-slate-400 [field-sizing:content]"
            aria-label="Mesaj"
          />
          <SendButton />
        </div>
        <p className="px-2 pt-1 text-[11px] text-slate-400">Mesaj başına {cost} kredi · Enter gönderir, Shift+Enter yeni satır</p>
      </div>
    </form>
  );
}
