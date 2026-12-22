import { Lock } from "lucide-react";
import { categoryInfo } from "@/lib/gamification/badges";

/** Rozet madalyonu: kazanılınca kategori renginde, kazanılmamışsa soluk ve kilitli. */
export function BadgeMedal({
  icon,
  category,
  earned,
  secret = false,
  size = "md",
}: {
  icon: string | null;
  category: string;
  earned: boolean;
  secret?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const dims = { sm: "size-11 text-xl", md: "size-16 text-3xl", lg: "size-24 text-5xl" }[size];
  const tone = categoryInfo(category).tone;
  const hidden = secret && !earned;
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={`flex ${dims} items-center justify-center rounded-full bg-gradient-to-br p-[3px] ${earned ? `${tone} shadow-md` : "from-slate-200 to-slate-300"}`}
      >
        <span className={`flex size-full items-center justify-center rounded-full ${earned ? "bg-white/90" : "bg-slate-50"}`}>
          <span className={earned ? "" : "opacity-40 grayscale"} aria-hidden>
            {hidden ? "❔" : (icon ?? "🏅")}
          </span>
        </span>
      </span>
      {!earned && (
        <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-white bg-slate-400 text-white">
          <Lock className="size-2.5" />
        </span>
      )}
    </span>
  );
}
