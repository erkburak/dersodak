import { AudioLines, Camera, ChartColumnIncreasing, FileText, GraduationCap, Layers, ListChecks, Trophy, MonitorPlay } from "lucide-react";
import type { Feature } from "@/lib/content/site";

const ICONS = {
  camera: Camera,
  file: FileText,
  teacher: GraduationCap,
  cards: Layers,
  quiz: ListChecks,
  video: MonitorPlay,
  audio: AudioLines,
  trophy: Trophy,
  chart: ChartColumnIncreasing,
} as const;

const TONES = {
  camera: "bg-yellow-100 text-yellow-800",
  file: "bg-brand-50 text-brand-600",
  teacher: "bg-teal-50 text-teal-600",
  cards: "bg-amber-50 text-amber-600",
  quiz: "bg-emerald-50 text-emerald-600",
  video: "bg-rose-50 text-rose-600",
  audio: "bg-sky-50 text-sky-600",
  trophy: "bg-orange-50 text-orange-600",
  chart: "bg-brand-50 text-brand-700",
} as const;

export function FeatureIcon({ icon, className = "size-11" }: { icon: Feature["icon"]; className?: string }) {
  const Icon = ICONS[icon];
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-xl ${TONES[icon]} ${className}`}>
      <Icon className="size-5" />
    </span>
  );
}
