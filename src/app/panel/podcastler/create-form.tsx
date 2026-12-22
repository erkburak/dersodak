"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Mic } from "lucide-react";
import { Label, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { startGeneration } from "../dosyalar/actions";

type Doc = { id: string; title: string; source_type: string; page_count: number | null };
type Format = { key: string; label: string; desc: string; cost: number };

/** Hazır bir belge ya da videodan podcast oluşturma formu (tüm kaynak). */
export function CreatePodcastForm({ docs, formats }: { docs: Doc[]; formats: Format[] }) {
  const router = useRouter();
  const [state, action] = useActionState(startGeneration, null);
  const [format, setFormat] = useState(formats[0]?.key ?? "kisa_ozet");
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  const current = formats.find((f) => f.key === format);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="kind" value="podcast" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="documentId">Kaynak</Label>
          <Select id="documentId" name="documentId" required defaultValue={docs[0]?.id}>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.source_type === "youtube" ? "▶ " : ""}{d.title}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="format">Format</Label>
          <Select id="format" name="format" value={format} onChange={(e) => setFormat(e.target.value)}>
            {formats.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </Select>
        </div>
      </div>
      {current && <p className="text-sm text-slate-500">{current.desc}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-sm text-slate-500">Bu işlem <b className="text-ink">{current?.cost ?? "?"} kredi</b>. Başarısız olursa iade edilir.</p>
        <SubmitButton pendingText="Başlatılıyor"><Mic className="size-4" /> Podcast oluştur</SubmitButton>
      </div>
      {state?.message && (
        <p className={`flex items-start gap-1.5 text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
          {state.ok ? <CheckCircle2 className="mt-0.5 size-4" /> : <AlertCircle className="mt-0.5 size-4" />}
          {state.ok ? "Podcast hazırlanıyor. Hazır olduğunda aşağıdaki listede görünecek." : state.message}
        </p>
      )}
    </form>
  );
}
