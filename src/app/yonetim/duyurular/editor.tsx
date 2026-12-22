"use client";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { ANNOUNCEMENT_THEMES, BODY_MAX, LINK_LABEL_MAX, TITLE_MAX, type AnnouncementTheme } from "@/lib/announcement-form";
import { AnnouncementView, THEME_STYLE } from "@/components/announcement";
import { Button } from "@/components/ui/button";
import { FormError, FormSuccess, Input, Label } from "@/components/ui/form";
import type { ActionState } from "@/lib/action-state";
import { saveAnnouncement } from "../actions";

export type EditorValues = {
  emoji: string; title: string; body: string; theme: AnnouncementTheme;
  link_url: string; link_label: string; starts_at: string; ends_at: string;
};

const EMPTY: EditorValues = { emoji: "📣", title: "", body: "", theme: "sari", link_url: "", link_label: "", starts_at: "", ends_at: "" };
const EMOJIS = ["📣", "🎉", "📸", "🏆", "🔥", "🎁", "📚", "⏰", "🛠️", "💡"];

function Counter({ value, max }: { value: string; max: number }) {
  return <span className="ml-1 font-normal tabular-nums text-slate-500">{value.length}/{max}</span>;
}

export function AnnouncementEditor({ id, initial = EMPTY }: { id?: string; initial?: EditorValues }) {
  const [v, setV] = useState(initial);
  const [state, setState] = useState<ActionState>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof EditorValues>(k: K, value: EditorValues[K]) => { setV((o) => ({ ...o, [k]: value })); setState(null); };
  const f = (k: string) => `${id ?? "yeni"}-${k}`;

  const preview = {
    emoji: v.emoji || "📣",
    title: v.title || "Duyuru başlığın burada görünür",
    body: v.body || (v.title ? "" : "Kısa açıklaman da hemen altında yer alır."),
    theme: v.theme,
    link_url: v.link_url ? "#" : null,
    link_label: v.link_label || "İncele",
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const form = new FormData();
    if (id) form.set("id", id);
    for (const [k, value] of Object.entries(v)) form.set(k, value);
    start(async () => {
      // Bağlantı koparsa ya da oturum biterse yazılanlar kaybolmasın.
      const res = await saveAnnouncement(null, form).catch((): ActionState => ({ ok: false, message: "Kaydedilemedi. Bağlantını ve oturumunu kontrol edip tekrar dene." }));
      setState(res);
      if (res?.ok && !id) setV(EMPTY);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {/* Önizlemedeki düğme yalnızca görünüm içindir. */}
      <div inert className="grid gap-4 rounded-2xl bg-surface p-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <p className="mb-2 text-xs font-semibold text-slate-500">Bilgisayarda</p>
          <div className="flex h-14 items-center justify-center rounded-xl border border-line bg-white px-3"><AnnouncementView item={preview} layout="bar" /></div>
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-xs font-semibold text-slate-500">Telefonda</p>
          <AnnouncementView item={preview} layout="card" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={f("title")}>Başlık <Counter value={v.title} max={TITLE_MAX} /></Label>
          <Input id={f("title")} value={v.title} maxLength={TITLE_MAX} required onChange={(e) => set("title", e.target.value)} placeholder="Örneğin: Hafta sonu yarışması başladı" />
        </div>
        <div>
          <Label htmlFor={f("body")}>Açıklama <Counter value={v.body} max={BODY_MAX} /></Label>
          <Input id={f("body")} value={v.body} maxLength={BODY_MAX} onChange={(e) => set("body", e.target.value)} placeholder="İsteğe bağlı, tek cümle" />
        </div>
        <div>
          <Label htmlFor={f("emoji")}>Emoji</Label>
          <div className="flex flex-wrap items-center gap-1">
            <Input id={f("emoji")} value={v.emoji} maxLength={16} onChange={(e) => set("emoji", e.target.value)} className="!w-16 text-center !text-lg" />
            {EMOJIS.map((e) => (
              <button key={e} type="button" onClick={() => set("emoji", e)} aria-label={`${e} seç`} aria-pressed={v.emoji === e} className={`flex size-9 items-center justify-center rounded-lg text-lg transition ${v.emoji === e ? "bg-brand-100" : "hover:bg-slate-100"}`}>{e}</button>
            ))}
          </div>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-slate-700">Renk</legend>
          <div className="flex flex-wrap gap-2">
            {ANNOUNCEMENT_THEMES.map((t) => (
              <button key={t} type="button" onClick={() => set("theme", t)} aria-pressed={v.theme === t} className={`h-11 rounded-xl px-3.5 text-sm font-bold ${THEME_STYLE[t].box} ${v.theme === t ? "ring-2 ring-brand-600 ring-offset-2" : ""}`}>{THEME_STYLE[t].label}</button>
            ))}
          </div>
        </fieldset>
        <div>
          <Label htmlFor={f("link_url")}>Bağlantı <span className="font-normal text-slate-500">(isteğe bağlı)</span></Label>
          <Input id={f("link_url")} value={v.link_url} maxLength={500} onChange={(e) => set("link_url", e.target.value)} placeholder="/panel/lig veya https://..." />
        </div>
        <div>
          <Label htmlFor={f("link_label")}>Düğme yazısı</Label>
          <Input id={f("link_label")} value={v.link_label} maxLength={LINK_LABEL_MAX} disabled={!v.link_url} onChange={(e) => set("link_label", e.target.value)} placeholder="İncele" />
        </div>
        <div>
          <Label htmlFor={f("starts_at")}>Başlangıç <span className="font-normal text-slate-500">(boşsa hemen)</span></Label>
          <Input id={f("starts_at")} type="datetime-local" value={v.starts_at} onChange={(e) => set("starts_at", e.target.value)} />
        </div>
        <div>
          <Label htmlFor={f("ends_at")}>Bitiş <span className="font-normal text-slate-500">(boşsa süresiz)</span></Label>
          <Input id={f("ends_at")} type="datetime-local" value={v.ends_at} onChange={(e) => set("ends_at", e.target.value)} />
        </div>
      </div>
      {state && (state.ok ? <FormSuccess message={state.message} /> : <FormError message={state.message} />)}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {id && <p className="mr-auto text-xs text-slate-500">Kaydettiğinde duyuruyu kapatmış olanlar da yeni hâlini görür.</p>}
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />} {id ? "Değişiklikleri kaydet" : "Duyuruyu ekle"}</Button>
      </div>
    </form>
  );
}
