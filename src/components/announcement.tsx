"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronRight, X } from "lucide-react";
import { DISMISSED_COOKIE, type AnnouncementContent, type AnnouncementTheme, type LiveAnnouncement } from "@/lib/announcement-form";

export const THEME_STYLE: Record<AnnouncementTheme, { label: string; box: string; muted: string; cta: string; icon: string }> = {
  sari: { label: "Sarı", box: "bg-[#fff3b0] text-ink", muted: "text-ink/70", cta: "bg-ink text-white hover:bg-slate-700", icon: "hover:bg-ink/10" },
  mavi: { label: "Turkuaz", box: "bg-brand-100 text-ink", muted: "text-ink/70", cta: "bg-brand-600 text-white hover:bg-brand-700", icon: "hover:bg-ink/10" },
  yesil: { label: "Yeşil", box: "bg-[#c9f5d5] text-ink", muted: "text-ink/70", cta: "bg-emerald-800 text-white hover:bg-emerald-900", icon: "hover:bg-ink/10" },
  pembe: { label: "Pembe", box: "bg-[#ffdfe2] text-ink", muted: "text-ink/70", cta: "bg-rose-700 text-white hover:bg-rose-800", icon: "hover:bg-ink/10" },
  koyu: { label: "Koyu", box: "bg-ink text-white", muted: "text-white/75", cta: "bg-[#ffe66b] text-ink hover:bg-[#fff3b0]", icon: "hover:bg-white/15" },
};

/** Duyurunun görünümü. `bar`: masaüstü üst çubuğu, `card`: mobil ana sayfa. */
export function AnnouncementView({ item, layout, controls }: { item: AnnouncementContent; layout: "bar" | "card"; controls?: ReactNode }) {
  const t = THEME_STYLE[item.theme];
  const bar = layout === "bar";
  const ctaClass = `inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-bold transition ${t.cta} ${bar ? "h-8 px-3.5 text-[13px]" : "mt-3 h-10 px-4 text-sm"}`;
  const cta = item.link_url && (
    item.link_url.startsWith("/")
      ? <Link href={item.link_url} className={ctaClass}>{item.link_label} <ArrowRight className="size-3.5" /></Link>
      : <a href={item.link_url} target="_blank" rel="noopener noreferrer" className={ctaClass}>{item.link_label} <ArrowRight className="size-3.5" /></a>
  );
  return (
    <div className={`wiggle-hover flex min-w-0 ${t.box} ${bar ? "h-11 items-center gap-3 rounded-full pl-1.5 pr-2" : "items-start gap-3 rounded-3xl p-4"}`}>
      <span aria-hidden className={`wiggle flex shrink-0 items-center justify-center rounded-full bg-white ${bar ? "size-8 text-lg" : "size-11 text-2xl"}`}>{item.emoji}</span>
      <div className={`min-w-0 ${bar ? "" : "flex-1"}`}>
        <div className="flex items-start gap-1">
          <p className={`min-w-0 flex-1 font-extrabold tracking-tight ${bar ? "truncate text-[13px] leading-[1.35] xl:text-sm xl:leading-[1.3]" : "leading-snug"}`}>{item.title}</p>
          {!bar && controls && <div className="-mr-2 -mt-2 flex shrink-0 items-center">{controls}</div>}
        </div>
        {item.body && <p className={`${t.muted} ${bar ? "truncate text-xs leading-[1.35] xl:text-[13px] xl:leading-[1.3]" : "mt-0.5 text-sm leading-relaxed"}`}>{item.body}</p>}
        {!bar && cta}
      </div>
      {bar && cta && <div className="ml-1 flex">{cta}</div>}
      {bar && controls && <div className="flex shrink-0 items-center">{controls}</div>}
    </div>
  );
}

export function Announcements({ items, layout }: { items: LiveAnnouncement[]; layout: "bar" | "card" }) {
  const path = usePathname();
  const [closed, setClosed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const visible = items.filter((i) => !closed.includes(i.key));
  // Soru çözerken dikkat dağıtmasın; mobilde yalnızca ana sayfada yer kaplasın.
  const hidden = path.startsWith("/panel/quiz/") || (layout === "card" && path !== "/panel");
  const count = hidden ? 0 : visible.length;

  useEffect(() => {
    // Mobil kartların yüksekliği farklı olabilir; kendiliğinden değişip sayfayı kaydırmasın.
    if (layout === "card" || count < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setIndex((i) => i + 1), 7000);
    return () => clearInterval(t);
  }, [layout, count, paused, index]);

  if (!count) return null;
  const at = index % count;
  const item = visible[at];
  const t = THEME_STYLE[item.theme];
  const size = layout === "bar" ? "size-8" : "size-10";

  function close() {
    const saved = document.cookie.split("; ").find((c) => c.startsWith(`${DISMISSED_COOKIE}=`))?.split("=")[1] ?? "";
    const keys = [...saved.split("_").filter(Boolean), item.key].slice(-20);
    document.cookie = `${DISMISSED_COOKIE}=${keys.join("_")}; path=/; max-age=${180 * 86400}; samesite=lax`;
    setClosed((c) => [...c, item.key]);
    setIndex(at);
  }

  return (
    <section
      aria-label="Duyuru"
      className="min-w-0"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div key={item.key} className="min-w-0 animate-fade-up motion-reduce:animate-none">
        <AnnouncementView
          item={item}
          layout={layout}
          controls={
            <>
              {count > 1 && (
                <button type="button" onClick={() => setIndex(at + 1)} className={`flex ${layout === "bar" ? "h-8" : "h-10"} items-center gap-0.5 rounded-full px-2 text-xs font-bold tabular-nums transition ${t.icon}`} aria-label={`Sonraki duyuru (${at + 1} / ${count})`}>
                  {at + 1}/{count} <ChevronRight className="size-3.5" />
                </button>
              )}
              <button type="button" onClick={close} className={`flex ${size} items-center justify-center rounded-full transition ${t.icon}`} aria-label="Duyuruyu kapat" title="Kapat"><X className="size-4" /></button>
            </>
          }
        />
      </div>
    </section>
  );
}
