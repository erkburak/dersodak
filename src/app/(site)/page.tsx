import type { ReactNode } from "react";
import { Caveat } from "next/font/google";
import Link from "next/link";
import { ArrowRight, Camera, ChevronDown, Flame, Gem, Medal } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { DemoStage } from "@/components/site/demo-stage";
import { TeacherDemo } from "@/components/site/teacher-demo";
import { getCreditCost } from "@/lib/credits";
import { sql } from "@/lib/db";
import { EXAMS, FAQ, FEATURES, type Feature } from "@/lib/content/site";

/** Örnek defter fotoğrafındaki el yazısı. */
const hand = Caveat({ subsets: ["latin", "latin-ext"], weight: "700", display: "swap" });

const feature = (icon: Feature["icon"]) => FEATURES.find((f) => f.icon === icon)!;

const H2 = "text-balance text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-[2.75rem]";

function Heading({ title, text }: { title: string; text?: string }) {
  return (
    <div className="max-w-2xl">
      <h2 className={H2}>{title}</h2>
      {text && <p className="mt-4 text-lg leading-relaxed text-slate-700">{text}</p>}
    </div>
  );
}

/** Özellik kutusu: metin üstte, ürünün kendisinden bir kesit altta. */
function Tile({ icon, className, children }: { icon: Feature["icon"]; className: string; children: ReactNode }) {
  const f = feature(icon);
  return (
    <Link href={`/ozellikler/${f.slug}`} className={`group flex min-w-0 flex-col justify-between gap-8 rounded-3xl p-6 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:p-8 ${className}`}>
      <div>
        <h3 className="flex items-start justify-between gap-4 text-xl font-extrabold leading-snug tracking-tight sm:text-2xl">
          {f.title}
          <ArrowRight className="mt-1 size-5 shrink-0 transition group-hover:translate-x-1" />
        </h3>
        <p className="mt-2 max-w-md leading-relaxed text-ink/75">{f.short}</p>
      </div>
      <div aria-hidden="true">{children}</div>
    </Link>
  );
}

const WEEK: [string, number][] = [["Pzt", 35], ["Sal", 40], ["Çar", 20], ["Per", 45], ["Cum", 30], ["Cmt", 50], ["Paz", 25]];
const LEAGUES = [
  { name: "Bronz", icon: Medal, h: "h-20 sm:h-24", tone: "bg-[#e9a06a]" },
  { name: "Gümüş", icon: Medal, h: "h-28 sm:h-36", tone: "bg-[#d3dbe8]" },
  { name: "Altın", icon: Medal, h: "h-36 sm:h-48", tone: "bg-[#ffd84a]" },
  { name: "Elmas", icon: Gem, h: "h-44 sm:h-60", tone: "bg-[#a8ecff]" },
];

const STEPS: { title: string; text: string; visual: ReactNode }[] = [
  {
    title: "Yükle",
    text: "Defterinin fotoğrafını çek ya da PDF, slayt, Word veya YouTube bağlantısı ekle. Yazıyı okur, sayfa sırasını koruruz.",
    visual: (
      <div className="flex h-full items-end gap-2">
        <div className="flex h-36 w-28 -rotate-3 flex-col justify-between rounded-xl bg-[#6b5341] p-2.5 shadow-[var(--shadow-lift)]">
          <div className={`${hand.className} flex-1 rounded-sm bg-[#fbfaf2] p-2 text-base leading-tight text-[#14485c]`}>Mayoz: 4 hücre, yarıya iner!</div>
          <Camera className="mx-auto mt-2 size-5 text-white" />
        </div>
        {[["PDF", "bg-red-600", "translate-y-0"], ["PPTX", "bg-orange-700", "rotate-6"]].map(([l, c, r]) => (
          <div key={l} className={`flex h-28 w-22 flex-col justify-between rounded-xl border border-line bg-white p-3 shadow-[var(--shadow-lift)] ${r}`}>
            <div className="space-y-1.5">{[100, 80, 92].map((w) => <div key={w} className="h-1.5 rounded bg-slate-200" style={{ width: `${w}%` }} />)}</div>
            <span className={`w-fit rounded-md px-1.5 py-0.5 text-xs font-extrabold text-white ${c}`}>{l}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "Çalış",
    text: "Konuları gör, ne istediğini seç. Aynı belgeden not, kart, quiz, kitapçık ve podcast oluşturabilirsin.",
    visual: (
      <div className="flex h-full flex-col justify-end gap-2">
        {[["Mitozun evreleri", "s. 3-6"], ["Mayoz I ve II", "s. 7-11"], ["Eşeyli üreme", "s. 12-18"]].map(([l, p], i) => (
          <div key={l} className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-bold ${i === 1 ? "border-transparent bg-[#ffe76b] text-ink" : "border-line bg-white text-slate-700"}`}>{l}<span className="font-semibold opacity-75">{p}</span></div>
        ))}
      </div>
    ),
  },
  {
    title: "Yarış",
    text: "Arkadaşına aynı sorularla meydan oku, haftalık ligde yüksel, serini ve zayıf konularını takip et.",
    visual: (
      <div className="flex h-full flex-col justify-end">
        <div className="rounded-2xl bg-ink p-4 text-white">
          <p className="text-sm font-semibold text-slate-300">Hücre bölünmesi, 5 soru</p>
          {([["Sen", 4, "bg-[#ffe76b]"], ["Ece", 3, "bg-slate-400"]] as const).map(([n, v, c]) => (
            <div key={n} className="mt-3 flex items-center gap-3 text-sm font-bold">
              <span className="w-8">{n}</span>
              <span className="h-3 flex-1 overflow-hidden rounded-full bg-white/10"><span className={`block h-full rounded-full ${c}`} style={{ width: `${v * 20}%` }} /></span>
              <span className="tabular-nums">{v}</span>
            </div>
          ))}
        </div>
      </div>
    ),
  },
];

export default async function Home() {
  const [[bonus], analiz, not, kart, quiz, ogretmen] = await Promise.all([
    sql<{ v: number }[]>`select (value)::text::int as v from admin_settings where key = 'kayit_bonusu'`,
    getCreditCost("belge_analizi"), getCreditCost("ders_notu"), getCreditCost("flashcard"), getCreditCost("quiz"), getCreditCost("ogretmen"),
  ]);
  const gift = bonus?.v ?? 0;
  const basket: [string, number][] = [["Belge analizi", analiz], ["Ders notu", not], ["Bilgi kartı seti", kart], ["Quiz", quiz]];
  const basketTotal = basket.reduce((s, [, c]) => s + c, 0);
  const exams = [...EXAMS.map((e) => ({ href: `/sinavlar/${e.slug}`, name: e.name, full: e.fullName })), { href: "/universite/vize-final", name: "Vize ve final", full: "Üniversite sınavları" }];
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebApplication", name: "Dersodak", applicationCategory: "EducationalApplication", inLanguage: "tr", operatingSystem: "Web", offers: { "@type": "Offer", price: "0", priceCurrency: "TRY" } },
      { "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      {/* HERO: slogan + denenebilir örnek */}
      <section className="kareli relative">
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-white to-transparent" />
        <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:pt-16">
          <div className="grid items-end gap-x-10 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)]">
            <h1 className="text-[clamp(1.9rem,10.6vw,3.75rem)] font-extrabold leading-[1.08] tracking-[-0.035em] text-ink sm:text-6xl lg:text-[4.1rem]">
              Yükle. Çalış. Yarış.<br /> <span className="hero-marker whitespace-nowrap">Notunu yükselt.</span>
            </h1>
            <div>
              <p className="text-lg leading-relaxed text-slate-700">
                Defterinin fotoğrafını çek ya da PDF&apos;ini, slaytını, YouTube videonu ekle. Yapay zekâ okusun; soruya, bilgi kartına ve ders notuna dönüştürsün. Kendi AI öğretmeninle öğren, arkadaşlarınla yarış, gelişimini takip et.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <ButtonLink href="/kayit" size="lg" className="whitespace-nowrap !px-5">Ücretsiz çalışmaya başla <ArrowRight className="size-4" /></ButtonLink>
                <ButtonLink href="#nasil-calisir" size="lg" variant="secondary" className="whitespace-nowrap !px-5">Nasıl çalıştığını keşfet</ButtonLink>
              </div>
            </div>
          </div>
          <div className="mt-10 sm:mt-14"><DemoStage handClass={hand.className} /></div>
          <p className="mt-4 text-center text-sm text-slate-600">Örnek içerik. Kaynağı ya da materyali değiştir, soruyu çöz: dayandığı cümle kaynakta işaretlenir.</p>
        </div>
      </section>

      {/* SINAVLAR */}
      <section className="bg-white pb-20 pt-6">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-lg font-bold text-slate-600">Hangi sınava hazırlanıyorsun?</h2>
          <div className="mt-3 flex flex-wrap gap-x-7 gap-y-1 sm:gap-x-10">
            {exams.map((e) => (
              <Link key={e.href} href={e.href} title={e.full} className="exam-link py-1.5 text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">{e.name}</Link>
            ))}
          </div>
        </div>
      </section>

      {/* NASIL ÇALIŞIR */}
      <section id="nasil-calisir" className="scroll-mt-16 border-t border-line bg-surface py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4">
          <Heading title="Üç adımda kişisel çalışma alanın hazır." />
          <ol className="mt-12 grid gap-12 md:grid-cols-3 md:gap-8">
            {STEPS.map((s) => (
              <li key={s.title} className="min-w-0">
                <div className="h-40" aria-hidden="true">{s.visual}</div>
                <h3 className="mt-6 text-2xl font-extrabold tracking-tight">{s.title}</h3>
                <p className="mt-2 leading-relaxed text-slate-600">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ÖZELLİKLER */}
      <section id="ozellikler" className="scroll-mt-16 bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4">
          <Heading title="Ders çalışmanın ihtiyacın olan her şeyi tek yerde." text="Fotoğraf, dosya ya da video; gerisini çalışma tarzına göre sen seç." />
          <div className="mt-12 grid gap-4 md:grid-cols-6">
            <Tile icon="camera" className="bg-[#ffe76b] md:col-span-6">
              <div className="grid items-center gap-4 md:grid-cols-[1.1fr_auto_1fr] md:gap-6">
                <div className="rounded-2xl bg-[#6b5341] px-4 py-5 sm:px-6">
                  <div className={`defter rotate-1 ${hand.className}`}>
                    <p>Osmanlı&apos;da ilk Türk matbaası: 1727</p>
                    <p>İbrahim Müteferrika, Lale Devri</p>
                    <p>İlk basılan kitap: Vankulu Lügati</p>
                  </div>
                </div>
                <ArrowRight className="mx-auto size-8 rotate-90 md:rotate-0" />
                <div className="rounded-2xl bg-white p-5 shadow-[var(--shadow-soft)]">
                  <p className="font-extrabold leading-snug">Osmanlı&apos;da ilk Türk matbaası hangi dönemde kurulmuştur?</p>
                  <div className="mt-3 grid gap-1.5 text-sm font-semibold sm:grid-cols-2">
                    {["Tanzimat Dönemi", "Lale Devri", "Islahat Dönemi", "Meşrutiyet"].map((o, i) => (
                      <span key={o} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${i === 1 ? "border-emerald-400 bg-emerald-50 text-emerald-900" : "border-line text-slate-600"}`}><b>{"ABCD"[i]}</b> {o}</span>
                    ))}
                  </div>
                </div>
              </div>
            </Tile>
            <Tile icon="file" className="bg-brand-100 md:col-span-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div className="-rotate-1 rounded-xl bg-white p-4 shadow-[var(--shadow-soft)]">
                  <p className="text-xs font-bold text-slate-500">Taranmış sayfa</p>
                  <div className="mt-3 space-y-2">{[96, 88, 93, 60].map((w) => <div key={w} className="h-2 rounded-full bg-slate-300" style={{ width: `${w}%` }} />)}</div>
                </div>
                <ArrowRight className="mx-auto size-6 rotate-90 text-brand-600 sm:rotate-0" />
                <div className="rounded-xl bg-white p-4 text-sm shadow-[var(--shadow-soft)]">
                  <p className="font-extrabold">Fotosentezin evreleri</p>
                  <p className="mt-1 leading-relaxed text-slate-600">Işığa bağımlı tepkimeler tilakoit zarda gerçekleşir. <b className="text-brand-700">s. 1</b></p>
                </div>
              </div>
            </Tile>
            <Tile icon="cards" className="bg-[#fff3b0] md:col-span-2">
              <div className="flex gap-2 pt-4 text-center">
                {[["Zorlandım", "1 gün"], ["Öğrendim", "3 gün"], ["Pekişti", "8 gün"]].map(([l, d], i) => (
                  <div key={l} className="min-w-0 flex-1 rounded-xl bg-white px-1 py-3 shadow-[var(--shadow-soft)]" style={{ transform: `translateY(${-i * 8}px)` }}>
                    <p className="text-lg font-extrabold leading-none">{d}</p>
                    <p className="mt-1.5 text-xs font-semibold text-slate-600">{l}</p>
                  </div>
                ))}
              </div>
            </Tile>
            <Tile icon="video" className="bg-[#ffe1dc] md:col-span-3">
              <ul className="space-y-1.5 text-sm">
                {[["0:00", "Türev neyi ölçer?"], ["6:40", "Teğetin eğimi"], ["14:25", "Çözümlü örnekler"]].map(([t, l]) => (
                  <li key={t} className="flex items-center gap-3 rounded-xl bg-white/80 px-3 py-2.5 font-semibold"><span className="w-12 rounded-md bg-red-600 py-0.5 text-center text-xs font-bold tabular-nums text-white">{t}</span>{l}</li>
                ))}
              </ul>
            </Tile>
            <Tile icon="quiz" className="bg-[#d3f5de] md:col-span-3">
              <div className="space-y-3 text-sm font-bold">
                {([["Mitoz", 90], ["Mayoz", 70], ["Eşeyli üreme", 40]] as const).map(([l, v]) => (
                  <div key={l}>
                    <div className="flex justify-between"><span>{l}</span><span className="tabular-nums">%{v}</span></div>
                    <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white"><div className={`h-full rounded-full ${v < 50 ? "bg-orange-500" : "bg-emerald-600"}`} style={{ width: `${v}%` }} /></div>
                  </div>
                ))}
              </div>
            </Tile>
            <Tile icon="audio" className="bg-[#ffe2c2] md:col-span-2">
              <div className="flex h-24 items-center gap-1">
                {[40, 70, 52, 90, 64, 34, 78, 96, 58, 44, 82, 60, 36, 72, 50, 88, 62, 42].map((h, i) => <span key={i} className={`flex-1 rounded-full ${i % 9 < 5 ? "bg-brand-600" : "bg-orange-500"}`} style={{ height: `${h}%` }} />)}
              </div>
            </Tile>
            <Tile icon="chart" className="bg-slate-100 md:col-span-4">
              <div>
                <div className="flex items-baseline justify-between text-sm font-bold"><span>Bu hafta 4 sa 5 dk</span><span className="flex items-center gap-1 text-orange-700"><Flame className="size-4" /> 7 günlük seri</span></div>
                <div className="mt-4 grid grid-cols-7 gap-2 sm:gap-3">
                  {WEEK.map(([d, m]) => (
                    <div key={d} className="text-center text-xs font-semibold text-slate-600">
                      <div className="flex h-24 items-end"><div className={`w-full rounded-lg ${m === 50 ? "bg-brand-600" : "bg-brand-300"}`} style={{ height: `${m * 2}%` }} /></div>
                      <p className="mt-1.5">{d}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Tile>
          </div>
          <p className="mt-4 text-sm text-slate-500">Görsellerdeki veriler örnektir.</p>
        </div>
      </section>

      {/* AI ÖĞRETMEN */}
      <section className="bg-[#ffdfe9] py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4">
          <Heading title="Senin kaynağını bilen bir öğretmen." text="Fotoğrafındaki, dosyandaki ya da videondaki ilgili bölümleri bulur, sayfa numarasıyla anlatır. Kaynakta olmayan bir şey söylediğinde bunu açıkça belirtir. Bir mod seç, farkı gör." />
          <div className="mt-12"><TeacherDemo /></div>
          <Link href={`/ozellikler/${feature("teacher").slug}`} className="mt-8 inline-flex min-h-11 items-center gap-2 font-bold text-ink underline decoration-2 underline-offset-4 hover:text-brand-700">AI öğretmeni incele <ArrowRight className="size-4" /></Link>
        </div>
      </section>

      {/* YARIŞMA */}
      <section className="overflow-hidden bg-brand-600 pt-20 text-white sm:pt-28">
        <div className="mx-auto grid max-w-6xl items-end gap-12 px-4 lg:grid-cols-2">
          <div className="lg:pb-24">
            <h2 className={H2}>Birlikte çalış, ligde yüksel.</h2>
            <p className="mt-4 text-lg leading-relaxed text-white/90">Arkadaşına aynı sorulardan oluşan bir yarış gönder. Quizlerden, kart tekrarından ve günlük hedeflerinden puan topla, hafta sonunda bir üst lige çık.</p>
            <p className="mt-4 leading-relaxed text-white/90">Sonuçlar sunucuda hesaplanır. Ödeme yapmak kimseye puan kazandırmaz.</p>
            <ButtonLink href={`/ozellikler/${feature("trophy").slug}`} variant="secondary" size="lg" className="mt-8 border-transparent">Yarışmayı incele <ArrowRight className="size-4" /></ButtonLink>
          </div>
          <div className="flex items-end gap-2 sm:gap-3" aria-label="Lig basamakları: Bronz, Gümüş, Altın, Elmas" role="img">
            {LEAGUES.map((l) => (
              <div key={l.name} className="min-w-0 flex-1 text-center">
                <l.icon className="mx-auto mb-3 size-9 sm:size-12" strokeWidth={1.75} />
                <div className={`flex items-start justify-center rounded-t-2xl pt-4 text-base font-extrabold text-ink sm:text-lg ${l.h} ${l.tone}`}>{l.name}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ÜCRETSİZ */}
      <section className="bg-white py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 lg:grid-cols-2">
          <div>
            <Heading title={gift ? `Kayıt ol, ${gift} kredi hediyenle hemen başla.` : "Kayıt ol, ücretsiz başla."} text="Her işlemin kaç kredi tuttuğunu başlatmadan önce görürsün. İşlem başarısız olursa kredin otomatik iade edilir." />
            <p className="mt-4 leading-relaxed text-slate-600">Daha yoğun çalışanlar için Premium plan ve kredi paketleri hazırlanıyor.</p>
          </div>
          <div className="rounded-3xl bg-surface p-6 sm:p-8">
            <p className="font-bold">Bir belgeyi baştan sona çalışmak</p>
            <dl className="mt-3 divide-y divide-line">
              {basket.map(([l, c]) => <div key={l} className="flex justify-between py-3"><dt className="text-slate-600">{l}</dt><dd className="font-bold tabular-nums">{c} kredi</dd></div>)}
              <div className="flex items-baseline justify-between pt-4"><dt className="font-extrabold">Toplam</dt><dd className="text-3xl font-extrabold tracking-tight">{basketTotal} kredi</dd></div>
            </dl>
            <p className="mt-3 text-sm text-slate-500">AI öğretmene gönderdiğin her mesaj {ogretmen} kredi.</p>
          </div>
        </div>
      </section>

      {/* SSS */}
      <section id="sss" className="scroll-mt-16 border-t border-line bg-surface py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
          <Heading title="Sık sorulan sorular" />
          <div className="divide-y divide-line border-y border-line">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold text-ink">
                  {f.q}
                  <ChevronDown className="size-5 shrink-0 text-slate-500 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 leading-relaxed text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* KAYIT */}
      <section className="bg-[#ffe76b]">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-4 py-16 sm:py-24 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="max-w-2xl text-balance text-4xl font-extrabold leading-[1.05] tracking-[-0.03em] text-ink sm:text-6xl">Defterini aç, fotoğrafını çek, çalışmaya başla.</h2>
            <p className="mt-4 text-lg text-ink/80">Seni birkaç soruyla tanıyalım, gerisini birlikte planlayalım.</p>
          </div>
          <ButtonLink href="/kayit" size="lg" className="shrink-0">Ücretsiz çalışmaya başla <ArrowRight className="size-4" /></ButtonLink>
        </div>
      </section>
    </>
  );
}
