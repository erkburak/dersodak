import Link from "next/link";
import { LogoImage } from "@/components/logo";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { BOOKLET_THEMES, type BookletContent, type BookletTheme } from "@/lib/generators/booklet";
import { Markdown } from "@/components/markdown";
import { PrintButton } from "@/components/print-button";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteBooklet, setBookletTheme } from "../actions";

export const metadata = { title: "Çalışma kitapçığı" };

type Look = {
  root: string;
  cover: string;
  coverTitle: string;
  h2: string;
  num: string;
  h3: string;
  important: string;
  formula: string;
  example: string;
  mistake: string;
  extra: string;
  card: string;
  test: string;
};

const LOOKS: Record<BookletTheme, Look> = {
  minimal: {
    root: "font-sans text-slate-800",
    cover: "border-b border-line",
    coverTitle: "text-4xl font-extrabold tracking-tight text-ink",
    h2: "text-2xl font-extrabold tracking-tight text-ink",
    num: "text-slate-300",
    h3: "mb-2 text-xs font-bold uppercase tracking-widest text-slate-500",
    important: "border-l-2 border-slate-300 pl-4",
    formula: "rounded-lg border border-line",
    example: "border-l-2 border-slate-200 pl-4",
    mistake: "border-l-2 border-slate-300 pl-4",
    extra: "rounded-lg border border-dashed border-slate-300 p-4",
    card: "rounded-lg border border-line",
    test: "",
  },
  akademik: {
    root: "font-serif text-slate-900",
    cover: "border-y-4 border-double border-slate-800",
    coverTitle: "text-4xl font-bold text-slate-900",
    h2: "border-b border-slate-800 pb-1 text-2xl font-bold text-slate-900",
    num: "text-slate-900",
    h3: "mb-2 text-sm font-bold italic text-slate-700",
    important: "border-l-4 border-slate-800 bg-slate-50 py-3 pl-4 pr-3",
    formula: "border border-slate-800",
    example: "border border-slate-300 p-4",
    mistake: "border-l-4 border-slate-500 py-2 pl-4",
    extra: "border border-dashed border-slate-500 p-4",
    card: "border border-slate-400",
    test: "",
  },
  sinav: {
    root: "font-sans text-slate-800",
    cover: "bg-slate-900 text-white",
    coverTitle: "text-4xl font-extrabold tracking-tight text-white",
    h2: "rounded-lg bg-slate-900 px-4 py-2 text-xl font-extrabold text-white",
    num: "text-amber-400",
    h3: "mb-2 text-xs font-extrabold uppercase tracking-widest text-slate-900",
    important: "rounded-xl border-2 border-amber-400 bg-amber-50 p-4",
    formula: "rounded-xl border-2 border-slate-900",
    example: "rounded-xl border border-slate-300 bg-slate-50 p-4",
    mistake: "rounded-xl border-2 border-red-300 bg-red-50 p-4",
    extra: "rounded-xl border border-dashed border-slate-400 p-4",
    card: "rounded-lg border-2 border-slate-200",
    test: "rounded-xl border-2 border-slate-900 p-4",
  },
  renkli: {
    root: "font-sans text-slate-800",
    cover: "bg-[linear-gradient(transparent_31px,#d6edf3_32px)] bg-[length:100%_32px] border-l-8 border-rose-300",
    coverTitle: "text-4xl font-extrabold tracking-tight text-brand-700",
    h2: "text-2xl font-extrabold tracking-tight text-brand-700",
    num: "rounded-lg bg-brand-100 px-2 text-brand-700",
    h3: "mb-2 text-sm font-extrabold text-slate-700",
    important: "rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200",
    formula: "rounded-2xl bg-brand-50 ring-1 ring-brand-200",
    example: "rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200",
    mistake: "rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-200",
    extra: "rounded-2xl bg-violet-50 p-4 ring-1 ring-violet-200",
    card: "rounded-xl bg-white ring-1 ring-amber-200",
    test: "rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200",
  },
};

const LETTERS = "ABCDE";

export default async function BookletPage({ params }: PageProps<"/panel/kitapciklar/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [b] = await sql<{ id: string; title: string; theme: BookletTheme; content: BookletContent; document_id: string | null; created_at: Date; source_type: string | null }[]>`
    select b.id, b.title, b.theme, b.content, b.document_id, b.created_at, d.source_type
    from study_booklets b left join documents d on d.id = b.document_id and d.user_id = b.user_id
    where b.id = ${id} and b.user_id = ${profile.id}`;
  if (!b) notFound();
  const look = LOOKS[b.theme] ?? LOOKS.minimal;
  const sections = b.content.bolumler ?? [];
  const docId = b.source_type ? b.document_id : null; // Belge silindiyse kaynak bağlantıları gösterilmez
  const unit = b.source_type === "youtube" ? "b." : "s.";

  // Sorular kitapçık genelinde numaralanır (cevap anahtarı ve çözümler için)
  let n = 0;
  const numbered = sections.map((s) => s.sorular.map((q) => ({ ...q, no: ++n })));
  const all = numbered.flat();

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/panel/kitapciklar" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Kitapçıklarım</Link>
        <div className="flex flex-wrap items-center gap-2">
          <form action={setBookletTheme} className="flex flex-wrap gap-1 rounded-xl border border-line bg-white p-1">
            <input type="hidden" name="id" value={b.id} />
            {(Object.keys(BOOKLET_THEMES) as BookletTheme[]).map((t) => (
              <button
                key={t}
                name="theme"
                value={t}
                aria-pressed={b.theme === t}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${b.theme === t ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {BOOKLET_THEMES[t].label}
              </button>
            ))}
          </form>
          <PrintButton variant="primary" />
          <form action={deleteBooklet}>
            <input type="hidden" name="id" value={b.id} />
            <SubmitButton variant="ghost" size="sm" className="text-slate-500 hover:bg-red-50 hover:text-red-600" confirm="Kitapçık kalıcı olarak silinecek. Devam edilsin mi?">
              <Trash2 className="size-4" /> Sil
            </SubmitButton>
          </form>
        </div>
      </div>
      <p className="no-print mb-4 text-xs text-slate-500">PDF için “PDF olarak indir”e bas ve yazdırma penceresinde hedef olarak “PDF olarak kaydet”i seç. Arka plan renkleri için “Arka plan grafikleri” seçeneğini aç.</p>

      <article className={`booklet rounded-2xl border border-line bg-white shadow-[var(--shadow-soft)] ${look.root}`}>
        {/* Kapak */}
        <header className={`booklet-cover flex min-h-[420px] flex-col justify-between rounded-t-2xl p-8 sm:p-12 ${look.cover}`}>
          <p className="text-sm font-semibold uppercase tracking-widest opacity-70">Çalışma kitapçığı</p>
          <div>
            <h1 className={look.coverTitle}>{b.title}</h1>
            <p className="mt-3 text-lg opacity-80">{b.content.alt_baslik}</p>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-2 text-sm opacity-80">
            <span>{profile.display_name} · {formatDate(b.created_at)}</span>
            <LogoImage className="h-10" white={look.cover.includes("text-white")} />
          </div>
        </header>

        <div className="space-y-12 p-6 sm:p-10">
          {/* İçindekiler */}
          <nav className="print-break" aria-label="İçindekiler">
            <h2 className={look.h2}>İçindekiler</h2>
            <ol className="mt-4 space-y-1.5">
              {sections.map((s, i) => (
                <li key={i}>
                  <a href={`#bolum-${i + 1}`} className="flex items-baseline gap-2 hover:underline">
                    <span className="font-bold tabular-nums">{i + 1}.</span>
                    <span className="flex-1">{s.baslik}</span>
                    <span className="text-xs text-slate-500">{s.sorular.length ? `${s.sorular.length} soru` : ""}</span>
                  </a>
                </li>
              ))}
              {all.length > 0 && (
                <>
                  <li><a href="#cevap-anahtari" className="flex gap-2 hover:underline"><span className="font-bold">{sections.length + 1}.</span> Cevap anahtarı</a></li>
                  <li><a href="#cozumler" className="flex gap-2 hover:underline"><span className="font-bold">{sections.length + 2}.</span> Açıklamalı çözümler</a></li>
                </>
              )}
            </ol>
          </nav>

          {sections.map((s, i) => (
            <section key={i} id={`bolum-${i + 1}`} className="print-break scroll-mt-20 space-y-6">
              <h2 className={look.h2}><span className={`mr-2 ${look.num}`}>{i + 1}</span>{s.baslik}</h2>

              {s.anlatim && <Markdown documentId={docId} citeLabel={unit}>{s.anlatim}</Markdown>}

              {s.onemli_bilgiler.length > 0 && (
                <div className={`print-avoid ${look.important}`}>
                  <h3 className={look.h3}>Önemli bilgiler</h3>
                  <ul className="list-disc space-y-1 pl-5">{s.onemli_bilgiler.map((x, j) => <li key={j}><Markdown documentId={docId} citeLabel={unit} className="booklet-inline">{x}</Markdown></li>)}</ul>
                </div>
              )}

              {s.formuller.length > 0 && (
                <div className="print-avoid">
                  <h3 className={look.h3}>Formüller</h3>
                  <div className={`divide-y divide-slate-200 overflow-hidden ${look.formula}`}>
                    {s.formuller.map((f, j) => (
                      <div key={j} className="grid gap-1 p-3 sm:grid-cols-[1fr_1.4fr] sm:gap-4">
                        <div>
                          {f.ad && <p className="text-sm font-semibold">{f.ad}</p>}
                          <div className="text-[15px]"><Markdown>{f.formul.includes("$") ? f.formul : `\`${f.formul.replace(/`/g, "")}\``}</Markdown></div>
                        </div>
                        {f.aciklama && <p className="text-sm text-slate-600">{f.aciklama}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {s.ornekler.length > 0 && (
                <div className="space-y-3">
                  <h3 className={look.h3}>Çözümlü örnekler</h3>
                  {s.ornekler.map((o, j) => (
                    <div key={j} className={`print-avoid ${look.example}`}>
                      <p className="font-semibold">Örnek {j + 1}</p>
                      <Markdown documentId={docId} citeLabel={unit}>{o.soru}</Markdown>
                      <p className="mt-2 text-sm font-semibold text-slate-600">Çözüm</p>
                      <Markdown documentId={docId} citeLabel={unit}>{o.cozum}</Markdown>
                    </div>
                  ))}
                </div>
              )}

              {s.sik_karistirilanlar.length > 0 && (
                <div className={`print-avoid ${look.mistake}`}>
                  <h3 className={look.h3}>Sık karıştırılanlar</h3>
                  <ul className="list-disc space-y-1 pl-5">{s.sik_karistirilanlar.map((x, j) => <li key={j}><Markdown documentId={docId} citeLabel={unit} className="booklet-inline">{x}</Markdown></li>)}</ul>
                </div>
              )}

              {s.ek_bilgi && (
                <div className={`print-avoid ${look.extra}`}>
                  <h3 className={look.h3}>Ek bilgi · kaynakta yer almıyor</h3>
                  <Markdown>{s.ek_bilgi}</Markdown>
                </div>
              )}

              {s.kartlar.length > 0 && (
                <div>
                  <h3 className={look.h3}>Bilgi kartları</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {s.kartlar.map((k, j) => (
                      <div key={j} className={`print-avoid p-3 text-sm ${look.card}`}>
                        <p className="font-semibold">{k.on}</p>
                        <p className="mt-1 border-t border-dashed border-slate-200 pt-1 text-slate-600">{k.arka}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {numbered[i].length > 0 && (
                <div className={look.test}>
                  <h3 className={look.h3}>Test · {s.baslik}</h3>
                  <ol className="space-y-4">
                    {numbered[i].map((q) => (
                      <li key={q.no} className="print-avoid">
                        <p className="font-medium"><span className="mr-1 font-bold">{q.no}.</span>{q.soru}</p>
                        <ul className={`mt-1.5 grid gap-1 text-[15px] ${q.secenekler.length === 2 ? "grid-cols-2" : "sm:grid-cols-1"}`}>
                          {q.secenekler.map((o, j) => <li key={j}><span className="mr-1.5 font-semibold">{LETTERS[j]})</span>{o}</li>)}
                        </ul>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          ))}

          {all.length > 0 && (
            <>
              <section id="cevap-anahtari" className="print-break scroll-mt-20">
                <h2 className={look.h2}>Cevap anahtarı</h2>
                <div className="mt-4 grid grid-cols-5 gap-1.5 sm:grid-cols-8 md:grid-cols-10">
                  {all.map((q) => (
                    <div key={q.no} className="rounded-md border border-slate-200 px-2 py-1 text-center text-sm tabular-nums">
                      <span className="text-slate-500">{q.no}.</span> <b>{LETTERS[q.dogru]}</b>
                    </div>
                  ))}
                </div>
              </section>

              <section id="cozumler" className="print-break scroll-mt-20">
                <h2 className={look.h2}>Açıklamalı çözümler</h2>
                <ol className="mt-4 space-y-3">
                  {all.map((q) => (
                    <li key={q.no} className="print-avoid text-sm">
                      <p>
                        <b>{q.no}. {LETTERS[q.dogru]}) {q.secenekler[q.dogru]}</b>
                        {q.kaynak_sayfa && docId ? (
                          <Link href={`/panel/dosyalar/${docId}/sayfa/${q.kaynak_sayfa}`} className="ml-2 rounded bg-brand-50 px-1.5 text-xs font-semibold text-brand-700">{unit} {q.kaynak_sayfa}</Link>
                        ) : q.kaynak_sayfa ? (
                          <span className="ml-2 text-xs text-slate-500">({unit} {q.kaynak_sayfa})</span>
                        ) : null}
                      </p>
                      {q.aciklama && <p className="mt-0.5 text-slate-600">{q.aciklama}</p>}
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}

          <p className="border-t border-line pt-4 text-xs text-slate-500">
            Kaynak: {b.content.kaynak}. Bu kitapçık yapay zekâ ile kaynağından hazırlandı; önemli bilgileri kaynağınla karşılaştırarak doğrula.
          </p>
        </div>
      </article>
    </div>
  );
}
