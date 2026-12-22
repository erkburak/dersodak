import type { Metadata } from "next";
import Link from "next/link";
import { FEATURES } from "@/lib/content/site";
import { FeatureIcon } from "@/components/site/feature-icon";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Özellikler — Yapay zekâ ders çalışma uygulaması",
  description: "Fotoğraftan soru oluşturma, PDF özetleme, AI öğretmen, flashcard oluşturma, PDF'den quiz, ilerleme takibi ve daha fazlası. Dersodak'ın tüm özellikleri.",
  alternates: { canonical: "/ozellikler" },
};

export default function FeaturesIndex() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <h1 className="text-4xl font-extrabold tracking-tight">Özellikler</h1>
      <p className="mt-3 max-w-2xl text-lg text-slate-600">Ders çalışmanın ihtiyacın olan her şeyi tek yerde.</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <Link key={f.slug} href={`/ozellikler/${f.slug}`} className="flex gap-4 rounded-2xl border border-line bg-white p-5 transition hover:shadow-[var(--shadow-lift)]">
            <FeatureIcon icon={f.icon} />
            <div>
              <p className="font-bold">{f.seoTitle.split(" — ")[0]} {f.status === "yakinda" && <Badge tone="amber" className="ml-1">Yakında</Badge>}</p>
              <p className="mt-1 text-sm text-slate-500">{f.short}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
