import Link from "next/link";
import { ArrowLeft, Captions, Clock, Link2, ShieldCheck } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getBalance, getCreditCost } from "@/lib/credits";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { addYouTube } from "../actions";

export const metadata = { title: "YouTube videosu ekle" };

export const maxDuration = 300;

export default async function YouTubePage() {
  const profile = await requireProfile();
  const [[r], cost, balance] = await Promise.all([
    sql<{ v: number }[]>`select (value)::text::int as v from admin_settings where key = 'max_video_dakika'`,
    getCreditCost("youtube_analizi"),
    getBalance(profile.id),
  ]);
  const maxMin = r?.v ?? 60;
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/panel/dosyalar" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Dosyalarım</Link>
      <h1 className="text-2xl font-extrabold tracking-tight">YouTube videosu ekle</h1>
      <p className="mb-6 mt-1 text-slate-600">
        Ders videosunun bağlantısını yapıştır. Konuşmaları zaman damgalarıyla yazıya döküp bölümlere ayıralım; ardından not, bilgi kartı, quiz ve AI öğretmenle çalış.
      </p>
      <Card className="p-5 sm:p-6">
        <ActionForm action={addYouTube}>
          <Label htmlFor="url">Video bağlantısı</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input id="url" name="url" type="url" inputMode="url" required placeholder="https://www.youtube.com/watch?v=..." autoComplete="off" className="flex-1" />
            <SubmitButton pendingText="Video kontrol ediliyor">Analiz et · {cost} kredi</SubmitButton>
          </div>
        </ActionForm>
        <ul className="mt-5 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" /> Yalnızca herkese açık videolar analiz edilir; video indirilmez.</li>
          <li className="flex gap-2"><Captions className="mt-0.5 size-4 shrink-0 text-brand-600" /> Konuşmalar yazıya dökülür; konuşmasız videolar analiz edilemez.</li>
          <li className="flex gap-2"><Clock className="mt-0.5 size-4 shrink-0 text-amber-600" /> En fazla {maxMin} dakika işlenir; daha uzun videoların ilk {maxMin} dakikası kullanılır.</li>
          <li className="flex gap-2"><Link2 className="mt-0.5 size-4 shrink-0 text-brand-600" /> Notlardaki kaynak etiketleri seni videonun ilgili dakikasına götürür.</li>
        </ul>
      </Card>
      <p className="mt-6 text-center text-sm text-slate-500">Bakiyen: <b className="text-ink">{balance} kredi</b></p>
    </div>
  );
}
