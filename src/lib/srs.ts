// Aralıklı tekrar: SM-2 tabanlı, üç düğmeli sadeleştirilmiş sürüm.
export type Rating = "ogrenmedim" | "zorlandim" | "ogrendim";

export type CardState = { ease: number; intervalDays: number; repetitions: number; lapses: number };

export function schedule(state: CardState, rating: Rating, now = new Date()) {
  let { ease, intervalDays, repetitions, lapses } = state;
  let dueMs: number;

  if (rating === "ogrenmedim") {
    repetitions = 0;
    lapses += 1;
    ease = Math.max(1.3, ease - 0.2);
    intervalDays = 0;
    dueMs = 10 * 60 * 1000; // 10 dakika sonra tekrar
  } else if (rating === "zorlandim") {
    ease = Math.max(1.3, ease - 0.15);
    intervalDays = repetitions === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2 * 10) / 10);
    repetitions += 1;
    dueMs = intervalDays * 86400000;
  } else {
    ease = Math.min(3.0, ease + 0.1);
    intervalDays = repetitions === 0 ? 1 : repetitions === 1 ? 3 : Math.round(intervalDays * ease * 10) / 10;
    repetitions += 1;
    dueMs = intervalDays * 86400000;
  }
  return { ease: Math.round(ease * 100) / 100, intervalDays, repetitions, lapses, dueAt: new Date(now.getTime() + dueMs) };
}
