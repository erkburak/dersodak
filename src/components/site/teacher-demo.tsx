"use client";
import { useState, type ReactNode } from "react";

const cite = (n: number) => <span className="ml-1 whitespace-nowrap rounded bg-brand-50 px-1.5 py-0.5 text-xs font-bold text-brand-700">s. {n}</span>;

const MODES: { label: string; ask: string; reply: ReactNode }[] = [
  { label: "Bana anlat", ask: "Tanzimat Fermanı'nı kısaca anlatır mısın?", reply: <>1839&apos;da, Sultan Abdülmecid döneminde ilan edildi. Padişah ilk kez kendi gücünün üstünde kanun gücü olduğunu kabul etti; can, mal ve namus güvenliği herkes için devlet güvencesine alındı.{cite(14)}</> },
  { label: "Soru sorarak öğret", ask: "Bana soru sorarak öğret.", reply: <>Başlayalım: Padişah bu fermanla kendi yetkisini neyle sınırlamayı kabul etti? İpucu istersen ilk paragrafa bak.{cite(14)}</> },
  { label: "Sınava hazırla", ask: "Sınavda nerede tuzak var?", reply: <>Islahat Fermanı ile karıştırma. Tanzimat bütün halkı kapsar.{cite(14)} 1856 tarihli Islahat ise ağırlıkla gayrimüslimlerin haklarını genişletir.{cite(17)}</> },
  { label: "Eksiklerimi bul", ask: "Nerede eksiğim var?", reply: <>Üç kısa soruyla bakalım. İlki: Ferman, vergi konusunda hangi ilkeyi getirdi? Cevabına göre hangi bölümü tekrar etmen gerektiğini söyleyeceğim.</> },
  { label: "Örneklerle açıkla", ask: "“Gelire göre vergi” ne demek?", reply: <>Herkes kazancıyla orantılı vergi öder.{cite(15)} 100 kuruş kazananla 1.000 kuruş kazananın aynı tutarı ödemediğini düşün. <span className="mt-2 block rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>Kaynak dışı:</b> Bu sayısal örnek belgende yok, ben ekledim.</span></> },
  { label: "Hızlı tekrar yaptır", ask: "İki dakikada tekrar edelim.", reply: <>1839, Abdülmecid dönemi. Hazırlayan: Mustafa Reşit Paşa. Üç anahtar: kanun üstünlüğü, can ve mal güvenliği, gelire göre vergi.{cite(14)} Şimdi sen say, ben kontrol edeyim.</> },
];

/** Öğretmen modlarını denetir: mod değişince aynı kaynağa verilen cevap değişir. */
export function TeacherDemo() {
  const [i, setI] = useState(2);
  const m = MODES[i];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-10">
      <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-1" role="group" aria-label="Öğretmen modu seç">
        {MODES.map((x, k) => (
          <button
            key={x.label}
            type="button"
            aria-pressed={k === i}
            onClick={() => setI(k)}
            className={`min-h-11 rounded-xl px-4 text-left text-base font-bold transition focus-visible:outline-2 focus-visible:outline-brand-500 lg:min-h-13 lg:text-lg ${k === i ? "bg-ink text-white" : "bg-white text-slate-600 hover:text-ink lg:bg-transparent lg:hover:bg-white"}`}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="min-h-72 rounded-3xl bg-white p-5 shadow-[var(--shadow-lift)] sm:p-8" aria-live="polite">
        <p className="text-sm font-semibold text-slate-500">Kaynak: kpss-tarih-notlari.pdf</p>
        <p className="ml-auto mt-5 w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-5 py-3 text-white">{m.ask}</p>
        <div className="mt-4 w-fit max-w-[92%] rounded-2xl rounded-bl-md bg-slate-100 px-5 py-4 text-[17px] leading-relaxed text-slate-800">{m.reply}</div>
      </div>
    </div>
  );
}
