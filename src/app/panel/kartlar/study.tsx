"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw, Shuffle, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/badge";
import { StudyTimer } from "@/components/study-timer";
import { reviewCard, toggleFavorite } from "./actions";

export type StudyCard = { id: string; front: string; back: string; explanation: string | null; source_page: number | null; is_favorite: boolean; document_id: string | null };
type Rating = "ogrenmedim" | "zorlandim" | "ogrendim";

const RATINGS: { key: Rating; label: string; hint: string; cls: string }[] = [
  { key: "ogrenmedim", label: "Öğrenmedim", hint: "1", cls: "border-red-200 bg-red-50 text-red-700 hover:bg-red-100" },
  { key: "zorlandim", label: "Zorlandım", hint: "2", cls: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100" },
  { key: "ogrendim", label: "Öğrendim", hint: "3", cls: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100" },
];

function shuffled<T>(a: T[]) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export function Study({ cards, backHref, refId }: { cards: StudyCard[]; backHref: string; refId?: string }) {
  const router = useRouter();
  const [queue, setQueue] = useState(cards);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [favs, setFavs] = useState(() => new Set(cards.filter((c) => c.is_favorite).map((c) => c.id)));
  const [tally, setTally] = useState<Record<Rating, number>>({ ogrenmedim: 0, zorlandim: 0, ogrendim: 0 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const touch = useRef<number | null>(null);
  const total = useMemo(() => new Set(queue.map((c) => c.id)).size, [queue]);
  const card = queue[pos];
  const done = pos >= queue.length;

  const rate = useCallback(
    async (r: Rating) => {
      if (!card || !flipped || busy) return;
      setBusy(true);
      setError(null);
      try {
        await reviewCard(card.id, r);
        setTally((t) => ({ ...t, [r]: t[r] + 1 }));
        // Öğrenilemeyen kart bu oturumun sonunda tekrar gösterilir.
        if (r === "ogrenmedim") setQueue((q) => [...q, card]);
        setFlipped(false);
        setPos((p) => p + 1);
      } catch {
        setError("Değerlendirme kaydedilemedi. Bağlantını kontrol edip tekrar dene.");
      } finally {
        setBusy(false);
      }
    },
    [card, flipped, busy],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && ["1", "2", "3"].includes(e.key)) rate(RATINGS[Number(e.key) - 1].key);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, rate]);

  async function fav() {
    if (!card) return;
    const now = await toggleFavorite(card.id);
    setFavs((s) => {
      const n = new Set(s);
      if (now) n.add(card.id);
      else n.delete(card.id);
      return n;
    });
  }

  if (!cards.length) return null;

  if (done) {
    const reviewed = tally.ogrenmedim + tally.zorlandim + tally.ogrendim;
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-line bg-white p-8 text-center shadow-[var(--shadow-soft)]">
        <StudyTimer activity="flashcard" refId={refId} />
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="size-7" /></span>
        <h2 className="mt-4 text-xl font-extrabold">Tebrikler, oturum tamamlandı!</h2>
        <p className="mt-1 text-sm text-slate-500">{total} kart, {reviewed} değerlendirme</p>
        <div className="mt-6 grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-xl bg-emerald-50 p-3"><p className="text-xl font-extrabold text-emerald-700">{tally.ogrendim}</p>Öğrendim</div>
          <div className="rounded-xl bg-amber-50 p-3"><p className="text-xl font-extrabold text-amber-700">{tally.zorlandim}</p>Zorlandım</div>
          <div className="rounded-xl bg-red-50 p-3"><p className="text-xl font-extrabold text-red-700">{tally.ogrenmedim}</p>Öğrenmedim</div>
        </div>
        <p className="mt-5 text-sm text-slate-500">Zorlandığın kartlar aralıklı tekrar sistemiyle daha sık karşına çıkacak.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={() => { setQueue(shuffled(cards)); setPos(0); setTally({ ogrenmedim: 0, zorlandim: 0, ogrendim: 0 }); }}><RotateCcw className="size-4" /> Tekrar çalış</Button>
          <Button onClick={() => { router.push(backHref); router.refresh(); }}>Bitir</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <StudyTimer activity="flashcard" refId={refId} />
      <div className="mb-3 flex items-center gap-3">
        <span className="text-sm font-semibold tabular-nums text-slate-500">{Math.min(pos + 1, queue.length)} / {queue.length}</span>
        <div className="flex-1"><ProgressBar value={(pos / queue.length) * 100} /></div>
        <button onClick={() => { setQueue((q) => [...q.slice(0, pos), ...shuffled(q.slice(pos))]); setFlipped(false); }} className="flex size-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100" title="Kalan kartları karıştır" aria-label="Kalan kartları karıştır"><Shuffle className="size-4" /></button>
        <button onClick={fav} className={`flex size-9 items-center justify-center rounded-xl hover:bg-slate-100 ${favs.has(card.id) ? "text-amber-500" : "text-slate-400"}`} title="Favorilere ekle" aria-label="Favorilere ekle" aria-pressed={favs.has(card.id)}>
          <Star className={`size-4 ${favs.has(card.id) ? "fill-amber-400" : ""}`} />
        </button>
      </div>

      <div
        className="[perspective:1600px]"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current == null || !flipped) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (dx > 80) rate("ogrendim");
          else if (dx < -80) rate("ogrenmedim");
        }}
      >
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? "Ön yüzü göster" : "Cevabı göster"}
          className={`relative block min-h-[300px] w-full transition-transform duration-500 [transform-style:preserve-3d] sm:min-h-[340px] ${flipped ? "[transform:rotateY(180deg)]" : ""}`}
        >
          <span aria-hidden={flipped} className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-line bg-white p-8 text-center shadow-[var(--shadow-soft)] [backface-visibility:hidden]">
            <span className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">Soru / kavram</span>
            <span className="text-xl font-bold leading-snug text-ink sm:text-2xl">{card.front}</span>
            <span className="absolute bottom-4 text-xs text-slate-400">Cevabı görmek için dokun</span>
          </span>
          <span aria-hidden={!flipped} className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto rounded-3xl border border-brand-200 bg-brand-50/40 p-8 text-center shadow-[var(--shadow-soft)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
            <span className="mb-3 text-xs font-bold uppercase tracking-wider text-brand-600">Cevap</span>
            <span className="text-lg font-semibold leading-snug text-ink sm:text-xl">{card.back}</span>
            {card.explanation && <span className="mt-4 text-sm leading-relaxed text-slate-600">{card.explanation}</span>}
          </span>
        </button>
      </div>
      {flipped && card.source_page && card.document_id && (
        <p className="mt-2 text-center text-xs">
          <Link href={`/panel/dosyalar/${card.document_id}/sayfa/${card.source_page}`} className="font-semibold text-brand-600 hover:underline">Kaynak: sayfa {card.source_page}</Link>
        </p>
      )}

      <div className="mt-5">
        {!flipped ? (
          <Button size="lg" className="w-full" onClick={() => setFlipped(true)}>Cevabı göster</Button>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {RATINGS.map((r) => (
              <button key={r.key} disabled={busy} onClick={() => rate(r.key)} className={`flex h-14 flex-col items-center justify-center rounded-2xl border text-sm font-bold transition active:scale-[0.98] disabled:opacity-50 ${r.cls}`}>
                {r.label}
                <span className="hidden text-[10px] font-medium opacity-60 sm:block">Kısayol {r.hint}</span>
              </button>
            ))}
          </div>
        )}
        {error && <p className="mt-3 text-center text-sm text-red-600">{error}</p>}
        <p className="mt-3 hidden text-center text-xs text-slate-400 sm:block">Boşluk: kartı çevir · 1/2/3: değerlendir</p>
        <p className="mt-3 text-center text-xs text-slate-400 sm:hidden">Cevaptan sonra sağa kaydır: öğrendim · sola kaydır: öğrenmedim</p>
      </div>
    </div>
  );
}
