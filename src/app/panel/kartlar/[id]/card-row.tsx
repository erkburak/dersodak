"use client";
import { useActionState, useState } from "react";
import { PencilLine, Star, Trash2, X } from "lucide-react";
import { Input, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteCard, toggleFavorite, updateCard } from "../actions";

type Card = { id: string; front: string; back: string; explanation: string | null; is_favorite: boolean; due_label: string };

export function CardRow({ card }: { card: Card }) {
  const [editing, setEditing] = useState(false);
  const [fav, setFav] = useState(card.is_favorite);
  const [state, action] = useActionState(updateCard, null);
  const [handled, setHandled] = useState<number | undefined>();
  if (state?.ok && state.at !== handled) {
    setHandled(state.at);
    setEditing(false);
  }

  if (editing) {
    return (
      <form action={action} className="space-y-2 rounded-2xl border border-brand-200 bg-brand-50/30 p-4">
        <input type="hidden" name="cardId" value={card.id} />
        <Input name="front" defaultValue={card.front} required maxLength={1000} aria-label="Ön yüz" />
        <Textarea name="back" defaultValue={card.back} required rows={3} maxLength={3000} aria-label="Arka yüz" />
        <Textarea name="explanation" defaultValue={card.explanation ?? ""} rows={2} maxLength={3000} placeholder="Açıklama (isteğe bağlı)" aria-label="Açıklama" />
        {state && !state.ok && <p className="text-sm text-red-600">{state.message}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}><X className="size-4" /> Vazgeç</Button>
          <SubmitButton size="sm" pendingText="Kaydediliyor">Kaydet</SubmitButton>
        </div>
      </form>
    );
  }

  return (
    <div className="group flex gap-3 rounded-2xl border border-line bg-white p-4">
      <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2 sm:gap-4">
        <p className="font-semibold text-ink">{card.front}</p>
        <div>
          <p className="text-sm text-slate-700">{card.back}</p>
          {card.explanation && <p className="mt-1 text-xs text-slate-500">{card.explanation}</p>}
          <p className="mt-1.5 text-[11px] font-medium text-slate-400">{card.due_label}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-1">
        <button onClick={async () => setFav(await toggleFavorite(card.id))} className={`flex size-8 items-center justify-center rounded-lg hover:bg-slate-100 ${fav ? "text-amber-500" : "text-slate-300"}`} aria-label="Favori" aria-pressed={fav}>
          <Star className={`size-4 ${fav ? "fill-amber-400" : ""}`} />
        </button>
        <button onClick={() => setEditing(true)} className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-ink" aria-label="Kartı düzenle"><PencilLine className="size-4" /></button>
        <form action={deleteCard}>
          <input type="hidden" name="cardId" value={card.id} />
          <button onClick={(e) => { if (!window.confirm("Bu kart silinsin mi?")) e.preventDefault(); }} className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Kartı sil"><Trash2 className="size-4" /></button>
        </form>
      </div>
    </div>
  );
}
