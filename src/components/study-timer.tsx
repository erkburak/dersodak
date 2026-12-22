"use client";
import { useEffect, useRef } from "react";
import { logStudyTime } from "@/app/panel/actions";

/** Sayfa görünürken ve kullanıcı etkinken geçen süreyi ölçer, dakikada bir sunucuya yazar. */
export function StudyTimer({ activity, refId }: { activity: "flashcard" | "quiz" | "not" | "ogretmen"; refId?: string | null }) {
  const acc = useRef(0);
  const lastActive = useRef(0);

  useEffect(() => {
    lastActive.current = Date.now();
    const mark = () => (lastActive.current = Date.now());
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));

    const tick = setInterval(() => {
      // Görünür ve son 2 dakikada etkileşim varsa çalışıyor say.
      if (document.visibilityState === "visible" && Date.now() - lastActive.current < 120_000) acc.current += 1;
    }, 1000);

    const flush = () => {
      const s = acc.current;
      if (s >= 5) {
        acc.current = 0;
        logStudyTime(activity, refId ?? null, s).catch(() => {});
      }
    };
    const flusher = setInterval(flush, 60_000);
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    // Sayfa kapanırken / yenilenirken: sunucu eylemi iptal olabileceği için beacon kullanılır.
    const onPageHide = () => {
      const s = acc.current;
      if (s < 5) return;
      acc.current = 0;
      const body = new Blob([JSON.stringify({ activity, refId: refId ?? null, seconds: s })], { type: "text/plain" });
      navigator.sendBeacon("/panel/calisma-suresi", body);
    };
    window.addEventListener("pagehide", onPageHide);

    return () => {
      flush();
      clearInterval(tick);
      clearInterval(flusher);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      events.forEach((e) => window.removeEventListener(e, mark));
    };
  }, [activity, refId]);

  return null;
}
