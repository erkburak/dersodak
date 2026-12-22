"use client";
import { useEffect, useState } from "react";

const COLORS = ["#f59e0b", "#10b981", "#3b82f6", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

/**
 * Hafif konfeti kutlaması. Aynı `id` için cihazda yalnızca bir kez oynar;
 * "hareketi azalt" tercihi olan kullanıcılarda hiç oynamaz.
 */
export function Celebrate({ id }: { id: string }) {
  const [pieces, setPieces] = useState<{ left: number; delay: number; dur: number; color: string; rot: number; size: number }[]>([]);
  useEffect(() => {
    const key = `kutlama:${id}`;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    const timer = setTimeout(() => {
      setPieces(
        Array.from({ length: 70 }, (_, i) => ({
          left: Math.random() * 100,
          delay: Math.random() * 0.6,
          dur: 1.8 + Math.random() * 1.4,
          color: COLORS[i % COLORS.length],
          rot: Math.random() * 360,
          size: 6 + Math.random() * 6,
        })),
      );
    }, 0);
    const clear = setTimeout(() => setPieces([]), 4000);
    return () => {
      clearTimeout(timer);
      clearTimeout(clear);
    };
  }, [id]);
  if (!pieces.length) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece absolute top-0 block rounded-[2px]"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.45,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            transform: `rotate(${p.rot}deg)`,
          }}
        />
      ))}
    </div>
  );
}
