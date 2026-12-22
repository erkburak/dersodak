"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileText, Pause, Play, RotateCcw, RotateCw } from "lucide-react";

type Chapter = { baslik: string; baslangic_sn: number };
type Script = { bolumler: { baslik: string; satirlar: { konusmaci: "ogretmen" | "ogrenci"; metin: string }[] }[] };

const RATES = [1, 1.25, 1.5, 2, 0.75];

function clock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function PodcastPlayer({
  id,
  title,
  duration,
  chapters,
  script,
  initialPosition,
  duo,
}: {
  id: string;
  title: string;
  duration: number;
  chapters: Chapter[];
  script: Script | null;
  initialPosition: number;
  duo: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [total, setTotal] = useState(duration);
  const [rate, setRate] = useState(1);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resumed, setResumed] = useState<number | null>(null);
  const [showText, setShowText] = useState(false);
  const listened = useRef(0);
  const lastTick = useRef<number | null>(null);

  const save = useCallback(
    (beacon = false) => {
      const el = audio.current;
      if (!el) return;
      const secs = Math.round(listened.current);
      listened.current -= secs;
      const body = JSON.stringify({ position: Math.floor(el.currentTime), listened: secs });
      const url = `/panel/podcastler/${id}/konum`;
      if (beacon) navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }));
      else fetch(url, { method: "POST", body, keepalive: true }).catch(() => {});
    },
    [id],
  );

  // Kaldığı yerden devam
  const onLoaded = () => {
    const el = audio.current!;
    setReady(true);
    if (Number.isFinite(el.duration) && el.duration > 0) setTotal(el.duration);
    if (initialPosition > 5 && initialPosition < (el.duration || duration) - 5) {
      el.currentTime = initialPosition;
      setResumed(initialPosition);
    }
  };

  // Dinleme süresi: yalnızca çalarken geçen gerçek süre sayılır.
  const onTime = () => {
    const el = audio.current!;
    setTime(el.currentTime);
    const now = performance.now();
    if (!el.paused && lastTick.current != null) listened.current += Math.min(2, (now - lastTick.current) / 1000);
    lastTick.current = el.paused ? null : now;
  };

  useEffect(() => {
    const periodic = setInterval(() => {
      if (audio.current && !audio.current.paused) save();
    }, 30_000);
    const onHide = () => save(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      clearInterval(periodic);
      window.removeEventListener("pagehide", onHide);
      save();
    };
  }, [save]);

  // Kilit ekranı / bildirim denetimleri
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: "Dersodak podcast" });
    const jump = (d: number) => () => {
      const el = audio.current;
      if (el) el.currentTime = Math.max(0, Math.min(el.currentTime + d, el.duration || el.currentTime + d));
    };
    navigator.mediaSession.setActionHandler("seekbackward", jump(-10));
    navigator.mediaSession.setActionHandler("seekforward", jump(10));
    return () => {
      navigator.mediaSession.setActionHandler("seekbackward", null);
      navigator.mediaSession.setActionHandler("seekforward", null);
    };
  }, [title]);

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => setError("Ses başlatılamadı. Sayfayı yenileyip tekrar dene."));
    else el.pause();
  }
  function skip(delta: number) {
    const el = audio.current;
    if (!el) return;
    el.currentTime = Math.min(Math.max(0, el.currentTime + delta), el.duration || total);
  }
  function seek(sec: number, play = false) {
    const el = audio.current;
    if (!el) return;
    el.currentTime = sec;
    setTime(sec);
    if (play && el.paused) el.play().catch(() => {});
  }
  function cycleRate() {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    if (audio.current) audio.current.playbackRate = next;
  }

  const current = chapters.reduce((acc, c, i) => (time + 0.25 >= c.baslangic_sn ? i : acc), 0);
  const pct = total ? Math.min(100, (time / total) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-soft">
        <div className="relative bg-gradient-to-br from-brand-50 via-white to-amber-50 px-5 pb-6 pt-6 sm:px-8">
          <audio
            ref={audio}
            src={`/panel/podcastler/${id}/ses`}
            preload="metadata"
            onLoadedMetadata={onLoaded}
            onTimeUpdate={onTime}
            onPlay={() => { setPlaying(true); lastTick.current = performance.now(); }}
            onPause={() => { setPlaying(false); lastTick.current = null; save(); }}
            onEnded={() => { setPlaying(false); save(); }}
            onError={() => setError("Ses dosyası yüklenemedi. Sayfayı yenileyip tekrar dene.")}
          />
          {resumed != null && time < resumed + 15 && (
            <p className="mb-4 flex flex-wrap items-center justify-center gap-2 text-center text-sm text-slate-600">
              Kaldığın yerden devam ediyorsun ({clock(resumed)}).
              <button type="button" onClick={() => { seek(0); setResumed(null); }} className="font-semibold text-brand-700 hover:underline">Baştan başla</button>
            </p>
          )}
          <p className="text-center text-xs font-bold uppercase tracking-wide text-slate-500">{chapters[current]?.baslik ?? "Podcast"}</p>

          {/* İlerleme */}
          <div className="relative mt-4">
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(total))}
              step={1}
              value={Math.floor(time)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="Konum"
              className="podcast-range w-full"
              style={{ ["--pct" as string]: `${pct}%` }}
            />
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2">
              {chapters.slice(1).map((c) => (
                <span key={c.baslangic_sn} className="absolute h-2.5 w-0.5 -translate-y-1/2 rounded bg-white/90" style={{ left: `${total ? (c.baslangic_sn / total) * 100 : 0}%` }} />
              ))}
            </div>
          </div>
          <div className="mt-1 flex justify-between text-xs font-semibold tabular-nums text-slate-500">
            <span>{clock(time)}</span>
            <span>-{clock(total - time)}</span>
          </div>

          {/* Denetimler */}
          <div className="mt-4 flex items-center justify-center gap-4 sm:gap-6">
            <button type="button" onClick={cycleRate} className="w-14 rounded-full border border-line bg-white py-1.5 text-sm font-bold tabular-nums text-slate-700 hover:border-slate-300" aria-label="Oynatma hızı">
              {rate}×
            </button>
            <button type="button" onClick={() => skip(-10)} className="relative flex size-12 items-center justify-center rounded-full text-slate-700 hover:bg-white" aria-label="10 saniye geri">
              <RotateCcw className="size-6" /><span className="absolute text-[9px] font-bold">10</span>
            </button>
            <button
              type="button"
              onClick={toggle}
              disabled={!ready && !error}
              className="flex size-16 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg transition hover:scale-105 hover:bg-brand-700 disabled:opacity-60"
              aria-label={playing ? "Duraklat" : "Oynat"}
            >
              {playing ? <Pause className="size-7" fill="currentColor" /> : <Play className="ml-1 size-7" fill="currentColor" />}
            </button>
            <button type="button" onClick={() => skip(10)} className="relative flex size-12 items-center justify-center rounded-full text-slate-700 hover:bg-white" aria-label="10 saniye ileri">
              <RotateCw className="size-6" /><span className="absolute text-[9px] font-bold">10</span>
            </button>
            <a href={`/panel/podcastler/${id}/ses?indir=1`} className="flex w-14 justify-center rounded-full border border-line bg-white py-1.5 text-slate-700 hover:border-slate-300" aria-label="MP3 olarak indir" title="MP3 olarak indir">
              <Download className="size-4" />
            </a>
          </div>
          {error && <p className="mt-4 text-center text-sm text-red-600">{error}</p>}
        </div>

        {/* Bölümler */}
        {chapters.length > 0 && (
          <ol className="divide-y divide-line border-t border-line">
            {chapters.map((c, i) => (
              <li key={`${c.baslangic_sn}-${i}`}>
                <button
                  type="button"
                  onClick={() => seek(c.baslangic_sn, true)}
                  className={`flex w-full items-center gap-3 px-5 py-3 text-left text-sm transition hover:bg-slate-50 sm:px-8 ${i === current ? "bg-brand-50/60 font-semibold text-brand-800" : ""}`}
                >
                  <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i === current ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500"}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{c.baslik}</span>
                  <span className="text-xs tabular-nums text-slate-500">{clock(c.baslangic_sn)}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      {script && (
        <div className="rounded-3xl border border-line bg-white">
          <button type="button" onClick={() => setShowText((v) => !v)} className="flex w-full items-center gap-2 px-5 py-4 text-left text-sm font-bold sm:px-8" aria-expanded={showText}>
            <FileText className="size-4 text-slate-500" /> {showText ? "Metni gizle" : "Podcast metnini göster"}
          </button>
          {showText && (
            <div className="space-y-6 border-t border-line px-5 py-5 sm:px-8">
              {script.bolumler.map((b, i) => (
                <section key={i} className={i === current ? "" : "opacity-80"}>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-extrabold">
                    {b.baslik}
                    {chapters[i] && <button type="button" onClick={() => seek(chapters[i].baslangic_sn, true)} className="text-xs font-semibold text-brand-700 hover:underline">{clock(chapters[i].baslangic_sn)}</button>}
                  </h3>
                  <div className="space-y-2">
                    {b.satirlar.map((s, j) => (
                      <p key={j} className="text-sm leading-relaxed text-slate-700">
                        {duo && <b className={s.konusmaci === "ogrenci" ? "text-amber-700" : "text-brand-700"}>{s.konusmaci === "ogrenci" ? "Öğrenci: " : "Öğretmen: "}</b>}
                        {s.metin}
                      </p>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
