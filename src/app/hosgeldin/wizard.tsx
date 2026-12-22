"use client";
import { useActionState, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormError, Input, Label, Select } from "@/components/ui/form";
import { ProgressBar } from "@/components/ui/badge";
import { completeOnboarding } from "./actions";

type Exam = { slug: string; name: string };
type Field = { key: string; label: string; type: "text" | "number" | "select"; options?: string[]; placeholder?: string };

const GROUPS: { slugs: string[]; title: string; fields: Field[] }[] = [
  {
    slugs: ["tyt", "ayt"],
    title: "TYT / AYT",
    fields: [
      { key: "sinif", label: "Sınıf", type: "select", options: ["9. sınıf", "10. sınıf", "11. sınıf", "12. sınıf", "Mezun"] },
      { key: "hedef_bolum", label: "Hedeflediğin bölüm", type: "text", placeholder: "Ör. Bilgisayar Mühendisliği" },
      { key: "hedef_siralama", label: "Hedef sıralama", type: "number", placeholder: "Ör. 25000" },
      { key: "hazirlik", label: "Hazırlık durumun", type: "select", options: ["Yeni başlıyorum", "Konuların bir kısmını bitirdim", "Deneme çözüyorum, eksik kapatıyorum"] },
    ],
  },
  {
    slugs: ["yds", "yokdil"],
    title: "YDS / YÖKDİL",
    fields: [
      { key: "hedef_puan", label: "Hedef puan", type: "number", placeholder: "Ör. 70" },
      { key: "seviye", label: "Mevcut seviyen", type: "select", options: ["Başlangıç (A1-A2)", "Orta (B1-B2)", "İleri (C1-C2)", "Emin değilim"] },
    ],
  },
  {
    slugs: ["kpss"],
    title: "KPSS",
    fields: [
      { key: "duzey", label: "Düzey", type: "select", options: ["Lisans", "Ön lisans", "Ortaöğretim"] },
      { key: "alan", label: "Hazırlandığın alan", type: "select", options: ["Genel Yetenek - Genel Kültür", "Eğitim Bilimleri", "Alan Bilgisi (A Grubu)", "ÖABT"] },
      { key: "hedef_puan", label: "Hedef puan", type: "number", placeholder: "Ör. 85" },
    ],
  },
  {
    slugs: ["ales", "dgs"],
    title: "ALES / DGS",
    fields: [{ key: "hedef_puan", label: "Hedef puan", type: "number", placeholder: "Ör. 80" }],
  },
  {
    slugs: ["universite"],
    title: "Üniversite",
    fields: [
      { key: "universite", label: "Üniversite", type: "text", placeholder: "Ör. Ege Üniversitesi" },
      { key: "bolum", label: "Bölüm", type: "text", placeholder: "Ör. İktisat" },
      { key: "sinif", label: "Sınıf", type: "select", options: ["Hazırlık", "1. sınıf", "2. sınıf", "3. sınıf", "4. sınıf", "5. sınıf ve üzeri", "Yüksek lisans"] },
      { key: "dersler", label: "Bu dönemki derslerin", type: "text", placeholder: "Virgülle ayır: Mikroekonomi, İstatistik" },
    ],
  },
];

const GOALS = [
  { v: 15, label: "15 dakika", hint: "Hafif tempo" },
  { v: 30, label: "30 dakika", hint: "Düzenli" },
  { v: 60, label: "1 saat", hint: "Ciddi" },
  { v: 120, label: "2 saat", hint: "Yoğun" },
  { v: 180, label: "3 saat veya üzeri", hint: "Maraton" },
];

export function OnboardingWizard({ exams, initialName }: { exams: Exam[]; initialName: string }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName);
  const [selected, setSelected] = useState<string[]>([]);
  const [details, setDetails] = useState<Record<string, Record<string, string>>>({});
  const [goal, setGoal] = useState<number | null>(null);
  const [state, action, pending] = useActionState(completeOnboarding, null);

  const groups = useMemo(() => GROUPS.filter((g) => g.slugs.some((s) => selected.includes(s))), [selected]);
  const steps = 5;
  const toggle = (slugs: string[]) =>
    setSelected((cur) => {
      const allOn = slugs.every((s) => cur.includes(s));
      return allOn ? cur.filter((s) => !slugs.includes(s)) : [...new Set([...cur, ...slugs])];
    });

  const setDetail = (group: string[], key: string, value: string) =>
    setDetails((d) => {
      const next = { ...d };
      for (const s of group.filter((x) => selected.includes(x))) next[s] = { ...next[s], [key]: value };
      return next;
    });

  const chips: { label: string; slugs: string[] }[] = [
    ...exams.filter((e) => e.slug !== "genel" && e.slug !== "universite").map((e) => ({ label: e.name, slugs: [e.slug] })),
  ];
  chips.splice(2, 0, { label: "TYT + AYT", slugs: ["tyt", "ayt"] });
  chips.push({ label: "Üniversite vize / final", slugs: ["universite"] }, { label: "Genel öğrenme", slugs: ["genel"] });

  const canNext = [name.trim().length > 0, selected.length > 0, true, goal != null, true][step];
  const firstName = name.trim();

  return (
    <div className="w-full max-w-xl">
      <div className="mb-8">
        <div className="mb-2 flex justify-between text-xs font-semibold text-slate-500">
          <span>Adım {step + 1} / {steps}</span>
          {step > 0 && step < 4 && (
            <button type="button" onClick={() => setStep(step - 1)} className="flex items-center gap-1 hover:text-ink"><ArrowLeft className="size-3.5" /> Geri</button>
          )}
        </div>
        <ProgressBar value={((step + 1) / steps) * 100} />
      </div>

      <div key={step} className="animate-fade-up">
        {step === 0 && (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight">Merhaba! Önce seni tanıyalım. 👋</h1>
            <p className="mt-2 text-slate-600">Sana nasıl hitap edelim?</p>
            <Input autoFocus className="mt-6 h-14 text-lg" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder="Adın veya takma adın" onKeyDown={(e) => e.key === "Enter" && canNext && setStep(1)} />
            {firstName && <p className="mt-4 text-lg font-semibold text-brand-700">Harika, {firstName}! Birlikte çalışmaya hazır mıyız?</p>}
          </>
        )}

        {step === 1 && (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight">Hangi sınava hazırlanıyorsun?</h1>
            <p className="mt-2 text-slate-600">Birden fazla sınav seçebilirsin.</p>
            <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {chips.map((c) => {
                const on = c.slugs.every((s) => selected.includes(s));
                return (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => toggle(c.slugs)}
                    aria-pressed={on}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${on ? "border-brand-500 bg-brand-50 text-brand-800 ring-2 ring-brand-100" : "border-line bg-white text-slate-700 hover:border-slate-300"}`}
                  >
                    {c.label}
                    {on && <Check className="size-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight">Biraz daha detay</h1>
            <p className="mt-2 text-slate-600">Planını buna göre kişiselleştireceğiz. İstersen boş bırakabilirsin.</p>
            {groups.length === 0 && <p className="mt-6 rounded-xl bg-white p-4 text-sm text-slate-600 ring-1 ring-line">Seçtiğin hedef için ek bilgiye ihtiyacımız yok. Devam edebilirsin.</p>}
            <div className="mt-6 space-y-6">
              {groups.map((g) => {
                const sample = g.slugs.find((s) => selected.includes(s))!;
                return (
                  <fieldset key={g.title} className="rounded-2xl border border-line bg-white p-5">
                    <legend className="px-1 text-sm font-bold text-brand-700">{g.title}</legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {g.fields.map((f) => {
                        const id = `${g.title}-${f.key}`;
                        const value = details[sample]?.[f.key] ?? "";
                        return (
                          <div key={f.key} className={f.key === "dersler" ? "sm:col-span-2" : ""}>
                            <Label htmlFor={id}>{f.label}</Label>
                            {f.type === "select" ? (
                              <Select id={id} value={value} onChange={(e) => setDetail(g.slugs, f.key, e.target.value)}>
                                <option value="">Seç</option>
                                {f.options!.map((o) => <option key={o}>{o}</option>)}
                              </Select>
                            ) : (
                              <Input id={id} type={f.type} inputMode={f.type === "number" ? "numeric" : undefined} value={value} placeholder={f.placeholder} onChange={(e) => setDetail(g.slugs, f.key, e.target.value.slice(0, 200))} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="text-3xl font-extrabold tracking-tight">Her gün ne kadar çalışmayı hedefliyorsun?</h1>
            <p className="mt-2 text-slate-600">Bunu daha sonra profilinden değiştirebilirsin.</p>
            <div className="mt-6 grid gap-2.5">
              {GOALS.map((g) => (
                <button
                  key={g.v}
                  type="button"
                  onClick={() => setGoal(g.v)}
                  aria-pressed={goal === g.v}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left transition ${goal === g.v ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-line bg-white hover:border-slate-300"}`}
                >
                  <span className="font-semibold">{g.label}</span>
                  <span className="text-sm text-slate-500">{g.hint}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 4 && (
          <div className="text-center">
            <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-emerald-50 text-3xl">🎯</div>
            <h1 className="mt-6 text-3xl font-extrabold tracking-tight">Harika, {firstName}! Artık seni tanıyoruz.</h1>
            <p className="mx-auto mt-3 max-w-md text-lg text-slate-600">Hedefine ulaşman için birlikte çalışacağız.</p>
            <form action={action} className="mt-8">
              <input type="hidden" name="payload" value={JSON.stringify({ name: firstName, exams: selected, details, goal })} />
              <FormError message={state && !state.ok ? state.message : null} />
              <Button type="submit" size="lg" className="mt-4 w-full sm:w-auto" disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" /> : null} Çalışmaya başla <ArrowRight className="size-4" />
              </Button>
            </form>
          </div>
        )}
      </div>

      {step < 4 && (
        <Button type="button" size="lg" className="mt-8 w-full" disabled={!canNext} onClick={() => setStep(step + 1)}>
          Devam et <ArrowRight className="size-4" />
        </Button>
      )}
    </div>
  );
}
