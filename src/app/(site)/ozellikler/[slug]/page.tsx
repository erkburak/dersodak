import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { FEATURES, EXAMS } from "@/lib/content/site";
import { FeatureIcon } from "@/components/site/feature-icon";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export function generateStaticParams() {
  return FEATURES.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({ params }: PageProps<"/ozellikler/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const f = FEATURES.find((x) => x.slug === slug);
  if (!f) return {};
  return {
    title: f.seoTitle,
    description: f.seoDescription,
    alternates: { canonical: `/ozellikler/${f.slug}` },
    openGraph: { images: "/opengraph-image.png", title: f.seoTitle, description: f.seoDescription, url: `/ozellikler/${f.slug}` },
  };
}

export default async function FeaturePage({ params }: PageProps<"/ozellikler/[slug]">) {
  const { slug } = await params;
  const f = FEATURES.find((x) => x.slug === slug);
  if (!f) notFound();
  const others = FEATURES.filter((x) => x.slug !== f.slug).slice(0, 3);

  return (
    <article className="mx-auto max-w-4xl px-4 py-16">
      <nav className="text-sm text-slate-500"><Link href="/ozellikler" className="hover:text-ink">Özellikler</Link> / <span className="text-ink">{f.seoTitle.split(" — ")[0]}</span></nav>
      <div className="mt-6 flex items-center gap-3">
        <FeatureIcon icon={f.icon} className="size-12" />
        {f.status === "yakinda" && <Badge tone="amber">Geliştirme aşamasında — yakında</Badge>}
      </div>
      <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">{f.seoTitle.split(" — ")[0]}</h1>
      <p className="mt-2 text-xl font-semibold text-slate-600">{f.title}</p>
      <p className="mt-6 text-lg leading-relaxed text-slate-700">{f.intro}</p>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        {f.status === "hazir" ? (
          <ButtonLink href="/kayit" size="lg">Ücretsiz dene <ArrowRight className="size-4" /></ButtonLink>
        ) : (
          <ButtonLink href="/kayit" size="lg">Hesap oluştur, hazır olunca ilk sen kullan</ButtonLink>
        )}
      </div>

      <section className="mt-14">
        <h2 className="text-2xl font-extrabold">Nasıl çalışır?</h2>
        <ol className="mt-5 grid gap-3">
          {f.steps.map((s, i) => (
            <li key={s} className="flex items-start gap-4 rounded-2xl border border-line bg-white p-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
              <span className="pt-1 text-slate-700">{s}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl font-extrabold">Neden Dersodak?</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {f.benefits.map((b) => (
            <div key={b.title} className="rounded-2xl border border-line bg-white p-5">
              <p className="flex items-center gap-2 font-bold"><Check className="size-4 text-emerald-500" /> {b.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{b.text}</p>
            </div>
          ))}
        </div>
      </section>

      {f.example && (
        <section className="mt-14 rounded-3xl border border-line bg-white p-6">
          <h2 className="text-xl font-extrabold">Örnek kullanım</h2>
          <p className="mt-2 text-sm text-slate-500">Girdi: {f.example.input}</p>
          <ul className="mt-4 space-y-2">
            {f.example.output.map((o) => <li key={o} className="rounded-xl bg-surface px-4 py-2.5 text-sm text-slate-700">{o}</li>)}
          </ul>
        </section>
      )}

      <section className="mt-14">
        <h2 className="text-xl font-extrabold">Hangi sınavlar için?</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {EXAMS.map((e) => <Link key={e.slug} href={`/sinavlar/${e.slug}`} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium hover:border-brand-300">{e.name}</Link>)}
        </div>
      </section>

      <section className="mt-14 border-t border-line pt-10">
        <h2 className="text-xl font-extrabold">Diğer özellikler</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {others.map((o) => (
            <Link key={o.slug} href={`/ozellikler/${o.slug}`} className="rounded-2xl border border-line bg-white p-4 hover:shadow-[var(--shadow-soft)]">
              <FeatureIcon icon={o.icon} className="size-9" />
              <p className="mt-3 text-sm font-bold">{o.seoTitle.split(" — ")[0]}</p>
            </Link>
          ))}
        </div>
      </section>
    </article>
  );
}
