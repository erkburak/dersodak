"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Bookmark, ChevronLeft, ChevronRight, Clock, Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/form";
import { finishAttempt, saveAnswer } from "../../../actions";

export type PlayerQuestion = { id: string; type: string; prompt: string; topic: string | null; options: { id: string; label: string; text: string }[] };
type Answer = { optionId: string | null; text: string | null; marked: boolean };

const TYPE_LABEL: Record<string, string> = { coktan_secmeli: "Çoktan seçmeli", dogru_yanlis: "Doğru / yanlış", bosluk_doldurma: "Boşluk doldurma", acik_uclu: "Açık uçlu" };

function fmt(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function Player({ attemptId, title, questions, initial, deadline }: { attemptId: string; title: string; questions: PlayerQuestion[]; initial: Record<string, Answer>; deadline: number | null }) {
  const [idx, setIdx] = useState(() => {
    const first = questions.findIndex((q) => !initial[q.id]?.optionId && !initial[q.id]?.text);
    return first === -1 ? 0 : first;
  });
  const [answers, setAnswers] = useState<Record<string, Answer>>(initial);
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finishing, startFinish] = useTransition();
  const finished = useRef(false);
  const q = questions[idx];
  const a = answers[q.id] ?? { optionId: null, text: null, marked: false };
  const remaining = deadline ? (deadline - now) / 1000 : null;
  const answeredCount = questions.filter((x) => answers[x.id]?.optionId || answers[x.id]?.text?.trim()).length;

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    startFinish(async () => {
      await finishAttempt(attemptId);
    });
  }, [attemptId]);

  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline]);
  useEffect(() => {
    if (remaining != null && remaining <= 0) finish();
  }, [remaining, finish]);

  async function persist(qid: string, patch: Partial<Answer>) {
    setAnswers((s) => ({ ...s, [qid]: { ...(s[qid] ?? { optionId: null, text: null, marked: false }), ...patch } }));
    setError(null);
    try {
      const res = await saveAnswer({ attemptId, questionId: qid, ...(patch.optionId !== undefined ? { optionId: patch.optionId } : {}), ...(patch.text !== undefined ? { text: patch.text } : {}), ...(patch.marked !== undefined ? { marked: patch.marked } : {}) });
      if (!res.ok) {
        if (res.reason === "sure" || res.reason === "bitti") finish();
        else setError("Cevap kaydedilemedi.");
      }
    } catch {
      setError("Cevap kaydedilemedi. Bağlantını kontrol et.");
    }
  }

  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function onText(v: string) {
    setAnswers((s) => ({ ...s, [q.id]: { ...a, text: v } }));
    if (textTimer.current) clearTimeout(textTimer.current);
    const qid = q.id;
    textTimer.current = setTimeout(() => persist(qid, { text: v }), 800);
  }

  if (finishing) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-slate-500">
        <Loader2 className="size-8 animate-spin text-brand-600" />
        <p className="mt-3 font-semibold">Sonuçların hesaplanıyor...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="sticky top-14 z-20 -mx-4 mb-5 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur lg:top-14">
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 truncate text-sm font-bold">{title}</p>
          {remaining != null && (
            <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tabular-nums ${remaining < 60 ? "bg-red-50 text-red-700" : "bg-white text-ink ring-1 ring-line"}`}>
              <Clock className="size-4" /> {fmt(remaining)}
            </span>
          )}
          <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}><Flag className="size-4" /> Bitir</Button>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span className="text-xs font-semibold tabular-nums text-slate-500">Soru {idx + 1}/{questions.length}</span>
          <div className="flex-1"><ProgressBar value={(answeredCount / questions.length) * 100} /></div>
          <span className="text-xs text-slate-500">{answeredCount} cevaplandı</span>
        </div>
      </div>

      <div className="rounded-3xl border border-line bg-white p-5 shadow-[var(--shadow-soft)] sm:p-7">
        <div className="mb-4 flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">{TYPE_LABEL[q.type]}{q.topic ? ` · ${q.topic}` : ""}</span>
          <button onClick={() => persist(q.id, { marked: !a.marked })} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${a.marked ? "bg-amber-50 text-amber-700" : "text-slate-500 hover:bg-slate-100"}`} aria-pressed={a.marked}>
            <Bookmark className={`size-3.5 ${a.marked ? "fill-amber-400" : ""}`} /> {a.marked ? "İşaretlendi" : "İşaretle"}
          </button>
        </div>
        <p className="whitespace-pre-line text-lg font-semibold leading-relaxed text-ink">{q.prompt}</p>

        {q.type === "acik_uclu" ? (
          <Textarea className="mt-5" rows={6} value={a.text ?? ""} onChange={(e) => onText(e.target.value)} onBlur={(e) => persist(q.id, { text: e.target.value })} placeholder="Cevabını buraya yaz. Bitirince örnek cevapla karşılaştırıp kendini değerlendireceksin." maxLength={5000} />
        ) : (
          <div className="mt-5 space-y-2" role="radiogroup">
            {q.options.map((o) => {
              const selected = a.optionId === o.id;
              return (
                <button
                  key={o.id}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => persist(q.id, { optionId: selected ? null : o.id })}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition ${selected ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-line hover:border-slate-300 hover:bg-slate-50"}`}
                >
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${selected ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600"}`}>{o.label}</span>
                  <span className="pt-0.5 text-[15px] text-ink">{o.text}</span>
                </button>
              );
            })}
          </div>
        )}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <Button variant="secondary" disabled={idx === 0} onClick={() => setIdx(idx - 1)}><ChevronLeft className="size-4" /> Önceki</Button>
        {idx < questions.length - 1 ? (
          <Button onClick={() => setIdx(idx + 1)}>Sonraki <ChevronRight className="size-4" /></Button>
        ) : (
          <Button onClick={() => setConfirming(true)}><Flag className="size-4" /> Sınavı bitir</Button>
        )}
      </div>

      <div className="mt-6 flex flex-wrap gap-1.5">
        {questions.map((x, i) => {
          const ans = answers[x.id];
          const done = ans?.optionId || ans?.text?.trim();
          return (
            <button key={x.id} onClick={() => setIdx(i)} aria-label={`Soru ${i + 1}`} className={`relative size-9 rounded-lg text-xs font-bold tabular-nums ${i === idx ? "ring-2 ring-brand-500" : ""} ${done ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-line"}`}>
              {i + 1}
              {ans?.marked && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-amber-400 ring-2 ring-white" />}
            </button>
          );
        })}
      </div>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-extrabold">Sınavı bitirmek istiyor musun?</h2>
            <p className="mt-2 text-sm text-slate-600">
              {questions.length - answeredCount > 0 ? `${questions.length - answeredCount} soru boş kalacak.` : "Tüm soruları cevapladın."}
              {questions.some((x) => answers[x.id]?.marked) ? " İşaretlediğin sorular var." : ""}
            </p>
            <div className="mt-5 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)}>Devam et</Button>
              <Button className="flex-1" onClick={finish}>Bitir</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
