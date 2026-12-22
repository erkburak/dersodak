"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ProgressBar } from "@/components/ui/badge";
import { pollJobs } from "./actions";

type Job = { id: string; label: string; status: string; progress: number };

/** Çalışan işleri 2,5 sn'de bir sorgular; biri bitince sayfayı yeniler. */
export function JobWatcher({ jobs }: { jobs: Job[] }) {
  const router = useRouter();
  const [state, setState] = useState(jobs);
  const key = jobs.map((j) => j.id).join(",");

  useEffect(() => {
    if (!jobs.length) return;
    let stopped = false;
    const timer = setInterval(async () => {
      try {
        const rows = await pollJobs(jobs.map((j) => j.id));
        if (stopped) return;
        setState((cur) => cur.map((j) => ({ ...j, ...(rows.find((r) => r.id === j.id) ?? {}) })));
        if (rows.some((r) => r.status === "tamamlandi" || r.status === "hata")) {
          clearInterval(timer);
          router.refresh();
        }
      } catch {
        /* geçici ağ hatası: bir sonraki turda tekrar denenir */
      }
    }, 2500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!state.length) return null;
  return (
    <div className="space-y-2">
      {state.map((j) => (
        <div key={j.id} className="rounded-xl border border-brand-200 bg-brand-50/50 p-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-brand-800">
            <Loader2 className="size-4 animate-spin" /> {j.label}
            <span className="ml-auto tabular-nums text-xs font-medium text-brand-600">%{j.progress}</span>
          </div>
          <div className="mt-2"><ProgressBar value={j.progress} /></div>
        </div>
      ))}
    </div>
  );
}
