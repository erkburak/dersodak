import type { Metadata } from "next";
import Link from "next/link";
import { EXAMS } from "@/lib/content/site";

export const metadata: Metadata = {
  title: "Sınavlar — TYT, AYT, KPSS, YDS ve daha fazlası",
  description: "TYT, AYT, YDS, YÖKDİL, KPSS, ALES, DGS, LGS ve üniversite sınavları için yapay zekâ destekli çalışma.",
  alternates: { canonical: "/sinavlar" },
};

export default function ExamsIndex() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <h1 className="text-4xl font-extrabold tracking-tight">Desteklenen sınavlar</h1>
      <p className="mt-3 max-w-2xl text-lg text-slate-600">Hangi sınava hazırlanırsan hazırlan, kendi kaynağınla çalış.</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {EXAMS.map((e) => (
          <Link key={e.slug} href={`/sinavlar/${e.slug}`} className="rounded-2xl border border-line bg-white p-5 transition hover:shadow-[var(--shadow-lift)]">
            <p className="text-xl font-extrabold">{e.name}</p>
            <p className="text-sm text-slate-500">{e.fullName}</p>
            <p className="mt-3 line-clamp-3 text-sm text-slate-600">{e.intro}</p>
          </Link>
        ))}
        <Link href="/universite/vize-final" className="rounded-2xl border border-line bg-white p-5 transition hover:shadow-[var(--shadow-lift)]">
          <p className="text-xl font-extrabold">Üniversite</p>
          <p className="text-sm text-slate-500">Vize ve final sınavları</p>
          <p className="mt-3 text-sm text-slate-600">Ders slaytlarından ve hocanın notlarından vize ve final hazırlığı.</p>
        </Link>
      </div>
    </div>
  );
}
