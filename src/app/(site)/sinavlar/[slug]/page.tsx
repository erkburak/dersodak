import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Lightbulb } from "lucide-react";
import { EXAMS, FEATURES } from "@/lib/content/site";
import { FeatureIcon } from "@/components/site/feature-icon";
import { ButtonLink } from "@/components/ui/button";

export function generateStaticParams() {
  return EXAMS.map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: PageProps<"/sinavlar/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const e = EXAMS.find((x) => x.slug === slug);
  if (!e) return {};
  return { title: e.seoTitle, description: e.seoDescription, alternates: { canonical: `/sinavlar/${e.slug}` }, openGraph: { images: "/opengraph-image.png", title: e.seoTitle, description: e.seoDescription } };
}

export default async function ExamPage({ params }: PageProps<"/sinavlar/[slug]">) {
  const { slug } = await params;
  const e = EXAMS.find((x) => x.slug === slug);
  if (!e) notFound();
  const ready = FEATURES.filter((f) => f.status === "hazir");
  return (
    <article className="mx-auto max-w-4xl px-4 py-16">
      <nav className="text-sm text-slate-500"><Link href="/sinavlar" className="hover:text-ink">Sınavlar</Link> / <span className="text-ink">{e.name}</span></nav>
      <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-5xl">{e.name} çalışma uygulaması</h1>
      <p className="mt-2 text-lg font-semibold text-slate-500">{e.fullName}</p>
      <p className="mt-6 text-lg leading-relaxed text-slate-700">{e.intro}</p>
      <ButtonLink href="/kayit" size="lg" className="mt-8">{e.name} için ücretsiz başla <ArrowRight className="size-4" /></ButtonLink>

      <section className="mt-14">
        <h2 className="text-2xl font-extrabold">{e.name} dersleri</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {e.subjects.map((s) => <span key={s} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium">{s}</span>)}
        </div>
        <p className="mt-3 text-sm text-slate-500">Kendi notlarını, konu anlatımlarını veya ders kitabı bölümlerini yükleyerek her dersten materyal oluşturabilirsin.</p>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl font-extrabold">{e.name} için çalışma önerileri</h2>
        <ul className="mt-5 grid gap-3">
          {e.tips.map((t) => (
            <li key={t} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-4 text-slate-700">
              <Lightbulb className="mt-0.5 size-5 shrink-0 text-amber-500" /> {t}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14">
        <h2 className="text-2xl font-extrabold">Kullanabileceğin araçlar</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {ready.map((f) => (
            <Link key={f.slug} href={`/ozellikler/${f.slug}`} className="flex gap-3 rounded-2xl border border-line bg-white p-4 hover:shadow-[var(--shadow-soft)]">
              <FeatureIcon icon={f.icon} className="size-10" />
              <div>
                <p className="font-bold">{f.seoTitle.split(" — ")[0]}</p>
                <p className="mt-0.5 text-sm text-slate-500">{f.short}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </article>
  );
}
