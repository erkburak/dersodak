"use client";
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { AudioLines, BookOpen, Camera, Check, FileText, GraduationCap, Layers, ListChecks, MonitorPlay, RotateCcw, X } from "lucide-react";

const SOURCES = {
  foto: {
    label: "Fotoğraf", icon: Camera, file: "defter.jpg", place: "2. fotoğraf", cite: "s. 2",
    lines: [
      "Mayoz: üreme ana hücrelerinde. Kromozom sayısı yarıya iner!",
      "Profaz I: homolog kromozomlar yan yana gelir (4 kromatit) = sinaps",
      "Krossing-over: homologların kardeş olmayan kromatitleri arasında parça değişimi",
      "Anafaz I: homologlar zıt kutuplara. Kardeş kromatitler ayrılmaz!",
    ],
  },
  pdf: {
    label: "PDF", icon: FileText, file: "hucre-bolunmesi.pdf", place: "Sayfa 9", cite: "s. 9",
    lines: [
      "Mayoz bölünme üreme ana hücrelerinde görülür ve kromozom sayısını yarıya indirir.",
      "Profaz I evresinde homolog kromozomlar yan yana gelerek dört kromatitli bir yapı oluşturur. Bu eşleşmeye sinaps denir.",
      "Homolog kromozomların kardeş olmayan kromatitleri arasındaki parça değişimi krossing-over olarak adlandırılır.",
      "Anafaz I'de homolog kromozomlar birbirinden ayrılarak zıt kutuplara çekilir; kardeş kromatitler bu evrede ayrılmaz.",
    ],
  },
  video: {
    label: "YouTube", icon: MonitorPlay, file: "Mayoz konu anlatımı", place: "4. bölüm", cite: "b. 4",
    lines: [
      "Mayoz üreme ana hücrelerinde oluyor arkadaşlar, kromozom sayısı yarıya iniyor.",
      "Profaz birde homologlar yan yana geliyor, dört kromatit bir arada. Buna sinaps diyoruz.",
      "Kardeş olmayan kromatitler arasında parça değişimi oluyor, bu da krossing-over.",
      "Anafaz birde homologlar ayrılıp zıt kutuplara gidiyor. Kardeş kromatitler daha ayrılmadı, dikkat.",
    ],
  },
} as const;
const TIMES = ["12:04", "12:31", "13:02", "13:40"];
type SourceId = keyof typeof SOURCES;

const CiteLabel = createContext("s. 2");

const TABS = [
  { id: "not", label: "Ders notu", icon: BookOpen, marker: "#a9dcea", lines: [0, 3] },
  { id: "kart", label: "Bilgi kartı", icon: Layers, marker: "#ffe76b", lines: [1] },
  { id: "quiz", label: "Quiz", icon: ListChecks, marker: "#aeeec2", lines: [3] },
  { id: "ogretmen", label: "AI öğretmen", icon: GraduationCap, marker: "#ffc8da", lines: [2] },
  { id: "podcast", label: "Podcast", icon: AudioLines, marker: "#ffd3a1", lines: [1, 2] },
] as const;

type TabId = (typeof TABS)[number]["id"];

function Cite() {
  const label = useContext(CiteLabel);
  return <span className="ml-1 whitespace-nowrap rounded bg-brand-50 px-1.5 py-0.5 text-xs font-bold text-brand-700">{label}</span>;
}

function NotePanel() {
  return (
    <div>
      <h3 className="text-xl font-extrabold tracking-tight">Mayoz I: homologlar ayrılır</h3>
      <p className="mt-3 leading-relaxed text-slate-700">Mayoz, kromozom sayısını <b className="text-ink">yarıya indiren</b> bölünmedir ve yalnızca üreme ana hücrelerinde görülür.<Cite /></p>
      <div className="mt-4 rounded-xl border-l-4 border-amber-400 bg-amber-50 px-4 py-3">
        <p className="text-sm font-bold text-amber-900">Sık karıştırılır</p>
        <p className="mt-1 text-sm leading-relaxed text-amber-950/80">Anafaz I&apos;de ayrılan kardeş kromatitler değil, homolog kromozomlardır.<Cite /></p>
      </div>
      <p className="mt-4 text-sm text-slate-500">Notu düzenleyebilir ve PDF olarak indirebilirsin.</p>
    </div>
  );
}

function CardPanel() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex min-h-48 w-full flex-col items-center justify-center rounded-2xl border border-amber-200 bg-[#fffbe6] px-6 py-8 text-center transition hover:border-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
      >
        <span className="text-xl font-extrabold tracking-tight text-ink">{open ? "Homolog kromozomların eşleşmesi" : "Sinaps nedir?"}</span>
        {open
          ? <span className="mt-3 max-w-xs text-sm leading-relaxed text-slate-600">Profaz I evresinde gerçekleşir ve dört kromatitli yapıyı oluşturur.<Cite /></span>
          : <span className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-amber-800"><RotateCcw className="size-4" /> Cevabı görmek için dokun</span>}
      </button>
      <p className="mt-4 text-sm leading-relaxed text-slate-500">Zorlandığın kartlar kısa sürede, öğrendiklerin giderek seyrekleşen aralıklarla yeniden karşına çıkar.</p>
    </div>
  );
}

const OPTIONS = ["Profaz I", "Anafaz I", "Metafaz II", "Anafaz II"];

function QuizPanel() {
  const [pick, setPick] = useState<number | null>(null);
  const answered = pick !== null;
  return (
    <div>
      <h3 className="text-lg font-extrabold leading-snug tracking-tight">Homolog kromozomlar hangi evrede birbirinden ayrılır?</h3>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((o, i) => {
          const right = answered && i === 1;
          const wrong = answered && pick === i && i !== 1;
          return (
            <button
              key={o}
              type="button"
              disabled={answered}
              onClick={() => setPick(i)}
              className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 text-left font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${right ? "border-emerald-400 bg-emerald-50 text-emerald-900" : wrong ? "border-red-300 bg-red-50 text-red-800" : answered ? "border-line text-slate-400" : "border-line bg-white hover:border-brand-400 hover:bg-brand-50"}`}
            >
              <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${right ? "bg-emerald-600 text-white" : wrong ? "bg-red-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                {right ? <Check className="size-4" /> : wrong ? <X className="size-4" /> : "ABCD"[i]}
              </span>
              {o}
            </button>
          );
        })}
      </div>
      <div className="mt-4 min-h-20" aria-live="polite">
        {answered ? (
          <p className="text-sm leading-relaxed text-slate-700">
            <b className={pick === 1 ? "text-emerald-700" : "text-red-700"}>{pick === 1 ? "Doğru." : "Bu sefer olmadı."}</b> Anafaz I&apos;de homolog kromozomlar zıt kutuplara çekilir; kardeş kromatitler ancak Anafaz II&apos;de ayrılır.<Cite />
            <button type="button" onClick={() => setPick(null)} className="ml-2 font-bold text-brand-700 hover:underline">Tekrar dene</button>
          </p>
        ) : (
          <p className="text-sm text-slate-500">Bir seçenek işaretle; açıklaması ve kaynağı hemen altında çıksın.</p>
        )}
      </div>
    </div>
  );
}

function TeacherPanel() {
  return (
    <div className="space-y-3 text-[15px] leading-relaxed">
      <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-white">Krossing-over neden önemli?</p>
      <p className="w-fit max-w-[92%] rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3 text-slate-800">
        Homolog kromozomlar arasında parça değişimi olur.<Cite /> Böylece oluşan hücreler birbirinin kopyası olmaz. Sence bu değişim kardeş kromatitler arasında olsaydı çeşitlilik artar mıydı?
      </p>
      <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-4 py-2.5 text-white">Artmazdı, çünkü onlar zaten aynı.</p>
      <p className="w-fit max-w-[92%] rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3 text-slate-800">Evet, tam olarak bu yüzden.</p>
    </div>
  );
}

const WAVE = [30, 52, 74, 46, 88, 62, 38, 70, 94, 58, 42, 80, 66, 34, 56, 90, 72, 48, 64, 84, 40, 60, 76, 50, 92, 68, 36, 54, 78, 44, 62, 86, 58, 32, 70, 48];

function PodcastPanel() {
  return (
    <div>
      <div className="flex h-20 items-center gap-1" aria-hidden="true">
        {WAVE.map((h, i) => <span key={i} className={`flex-1 rounded-full ${i < 13 ? "bg-brand-600" : "bg-slate-200"}`} style={{ height: `${h}%` }} />)}
      </div>
      <dl className="mt-5 space-y-3 text-[15px] leading-relaxed">
        <div><dt className="inline font-extrabold text-brand-700">Öğretmen: </dt><dd className="inline text-slate-700">Profaz I&apos;de homolog kromozomlar yan yana geliyor. Buna sinaps diyoruz.</dd></div>
        <div><dt className="inline font-extrabold text-orange-700">Öğrenci: </dt><dd className="inline text-slate-700">Parça değişimi de bu sırada mı oluyor hocam?</dd></div>
        <div><dt className="inline font-extrabold text-brand-700">Öğretmen: </dt><dd className="inline text-slate-700">Evet, ona da krossing-over adını veriyoruz.</dd></div>
      </dl>
      <p className="mt-4 text-sm text-slate-500">İki yapay zekâ sesiyle, kaynağına dayanan bir sohbet. Tek kişilik anlatım da seçebilirsin.</p>
    </div>
  );
}

const PANELS: Record<TabId, () => ReactNode> = { not: NotePanel, kart: CardPanel, quiz: QuizPanel, ogretmen: TeacherPanel, podcast: PodcastPanel };

/** Anasayfanın denenebilir örneği: kaynak (fotoğraf, PDF, video) değişse de aynı materyaller çıkar; dayandığı cümle kaynakta işaretlenir. */
export function DemoStage({ handClass }: { handClass: string }) {
  const [source, setSource] = useState<SourceId>("foto");
  const src = SOURCES[source];
  const [active, setActive] = useState<TabId>("quiz");
  const tab = TABS.find((t) => t.id === active)!;
  const Panel = PANELS[active];
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-[0_2px_4px_rgb(15_23_42/0.04),0_32px_80px_-24px_rgb(15_84_104/0.35)]" style={{ "--marker": tab.marker } as CSSProperties}>
      <div className="flex gap-1 overflow-x-auto border-b border-line p-2 [scrollbar-width:none]" role="group" aria-label="Çalışma materyali seç">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={t.id === active}
            onClick={() => setActive(t.id)}
            className={`flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 lg:px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-brand-500 sm:flex-1 sm:justify-center ${t.id === active ? "bg-[var(--marker)] text-ink" : "text-slate-600 hover:bg-slate-100 hover:text-ink"}`}
          >
            <t.icon className="size-4" /> {t.label}
          </button>
        ))}
      </div>
      <div className="grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="min-w-0 border-b border-line bg-surface p-4 sm:p-6 md:border-b-0 md:border-r">
          <div className="flex rounded-xl bg-slate-200/70 p-1" role="group" aria-label="Kaynak türü seç">
            {(Object.keys(SOURCES) as SourceId[]).map((id) => {
              const o = SOURCES[id];
              return (
                <button key={id} type="button" aria-pressed={id === source} onClick={() => setSource(id)} className={`flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-brand-500 ${id === source ? "bg-white text-ink shadow-sm" : "text-slate-600 hover:text-ink"}`}>
                  <o.icon className="size-4" /> {o.label}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <span className="truncate font-bold">{src.file}</span>
            <span className="shrink-0 text-slate-500">{src.place}</span>
          </div>
          {source === "foto" ? (
            <div className="mt-3 overflow-hidden rounded-2xl bg-[#6b5341] px-4 py-5 sm:px-6">
              <div className={`defter -rotate-[1.5deg] ${handClass}`}>
                {src.lines.map((s, i) => <p key={s}><span className="marker !font-bold" data-on={(tab.lines as readonly number[]).includes(i)}>{s}</span></p>)}
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4 text-[15px] leading-[1.75] text-slate-700">
              {src.lines.map((s, i) => {
                const on = (tab.lines as readonly number[]).includes(i);
                return (
                  <p key={s} className={`gap-3 ${on ? "flex" : "hidden sm:flex"}`}>
                    {source === "video" && <span className="mt-1 h-fit shrink-0 rounded bg-red-600 px-1.5 text-xs font-bold leading-5 tabular-nums text-white">{TIMES[i]}</span>}
                    <span><span className="marker" data-on={on}>{s}</span></span>
                  </p>
                );
              })}
            </div>
          )}
        </div>
        <div className="min-h-[22rem] p-5 sm:p-7"><CiteLabel value={src.cite}><Panel key={active} /></CiteLabel></div>
      </div>
    </div>
  );
}
