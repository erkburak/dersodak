"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AudioLines, BookOpen, BookOpenCheck, CheckCircle2, CircleHelp, FileQuestion, GraduationCap, Layers, ListChecks, Timer, ToggleLeft, AlertCircle } from "lucide-react";
import { Input, Label, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { startGeneration } from "../actions";
import { startConversation } from "../../ogretmen/actions";

type Topic = { baslik: string; sayfa_baslangic: number | null; sayfa_bitis: number | null };
type Kind = "ders_notu" | "flashcard" | "quiz" | "dogru_yanlis" | "acik_uclu" | "deneme" | "kitapcik" | "podcast";

const OPTIONS: { kind: Kind | "ogretmen"; label: string; desc: string; icon: React.ElementType; task: string }[] = [
  { kind: "ders_notu", label: "Akıllı ders notu", desc: "Hızlı özet, standart not veya detaylı anlatım", icon: BookOpen, task: "ders_notu" },
  { kind: "flashcard", label: "Bilgi kartları", desc: "Aralıklı tekrarla kalıcı öğren", icon: Layers, task: "flashcard" },
  { kind: "quiz", label: "Quiz", desc: "Karma soru tipleriyle kendini test et", icon: ListChecks, task: "quiz" },
  { kind: "dogru_yanlis", label: "Doğru / yanlış testi", desc: "Hızlı kavram kontrolü", icon: ToggleLeft, task: "quiz" },
  { kind: "acik_uclu", label: "Açık uçlu sorular", desc: "Örnek cevaplarla kendini değerlendir", icon: FileQuestion, task: "quiz" },
  { kind: "deneme", label: "Deneme sınavı", desc: "Süreli, sınav formatında", icon: Timer, task: "quiz" },
  { kind: "kitapcik", label: "Çalışma kitapçığı", desc: "Konu anlatımı, örnekler, testler ve cevap anahtarı", icon: BookOpenCheck, task: "kitapcik" },
  { kind: "podcast", label: "Podcast", desc: "Dinleyerek çalış: özet, sohbet veya sesli ders", icon: AudioLines, task: "podcast" },
  { kind: "ogretmen", label: "AI öğretmen", desc: "Bu kaynak üzerinden ders anlatımı", icon: GraduationCap, task: "ogretmen" },
];

const PODCAST_OPTIONS = [
  ["kisa_ozet", "Kısa sesli özet (~3 dk)"],
  ["hizli_tekrar", "Hızlı tekrar (~3 dk)"],
  ["soru_cevap", "Soru-cevap, iki kişi (~5 dk)"],
  ["sohbet", "Öğretmen-öğrenci sohbeti (~6 dk)"],
  ["detayli_ders", "Detaylı ders anlatımı (~8 dk)"],
] as const;

const THEMES = [
  ["minimal", "Minimal"],
  ["akademik", "Akademik"],
  ["sinav", "Sınav odaklı"],
  ["renkli", "Renkli çalışma defteri"],
] as const;

export function GeneratePanel({ documentId, topics, pageCount, costs, isVideo = false, isPhoto = false }: { documentId: string; topics: Topic[]; pageCount: number; costs: Record<string, number>; isPhoto?: boolean; isVideo?: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind | "ogretmen">("ders_notu");
  const [format, setFormat] = useState<string>("kisa_ozet");
  const [state, action] = useActionState(startGeneration, null);
  // Sonuç mesajı yalnızca gönderildiği seçenek açıkken gösterilir.
  const [submittedKind, setSubmittedKind] = useState<Kind | "ogretmen" | null>(null);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);

  const ranged = topics.filter((t) => t.sayfa_baslangic && t.sayfa_bitis);
  const current = OPTIONS.find((o) => o.kind === kind)!;
  const cost = (kind === "podcast" ? costs[`podcast:${format}`] : costs[current.task]) ?? 0;

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {OPTIONS.map((o) => (
          <button
            key={o.kind}
            type="button"
            onClick={() => setKind(o.kind)}
            aria-pressed={kind === o.kind}
            className={`flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition ${kind === o.kind ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-line bg-white hover:border-slate-300"}`}
          >
            <o.icon className={`size-5 ${kind === o.kind ? "text-brand-600" : "text-slate-500"}`} />
            <span className="text-sm font-bold leading-tight">{o.label}</span>
            <span className="hidden text-xs leading-snug text-slate-500 sm:block">{o.desc}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-white p-5">
        {kind === "ogretmen" ? (
          <form action={startConversation} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <input type="hidden" name="documentId" value={documentId} />
            <div>
              <Label htmlFor="mode">Çalışma modu</Label>
              <Select id="mode" name="mode" defaultValue="anlat">
                <option value="anlat">Bana anlat</option>
                <option value="soru_sorarak">Soru sorarak öğret</option>
                <option value="sinava_hazirla">Sınava hazırla</option>
                <option value="eksiklerimi_bul">Eksiklerimi bul</option>
                <option value="orneklerle">Örneklerle açıkla</option>
                <option value="hizli_tekrar">Hızlı tekrar yaptır</option>
              </Select>
            </div>
            <SubmitButton pendingText="Açılıyor"><GraduationCap className="size-4" /> Derse başla</SubmitButton>
            <p className="text-xs text-slate-500 sm:col-span-2">Her mesaj {cost} kredi.</p>
          </form>
        ) : (
          <form key={kind} action={action} onSubmit={() => setSubmittedKind(kind)} className="space-y-4">
            <input type="hidden" name="documentId" value={documentId} />
            <input type="hidden" name="kind" value={kind} />
            <div className="grid gap-4 sm:grid-cols-2">
              {kind === "ders_notu" && (
                <div>
                  <Label htmlFor="level">Anlatım seviyesi</Label>
                  <Select id="level" name="level" defaultValue="standart">
                    <option value="hizli">Hızlı özet</option>
                    <option value="standart">Standart ders notu</option>
                    <option value="detayli">Detaylı konu anlatımı</option>
                  </Select>
                </div>
              )}
              {kind === "kitapcik" && (
                <>
                  <div>
                    <Label htmlFor="theme">Tasarım</Label>
                    <Select id="theme" name="theme" defaultValue="minimal">
                      {THEMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="questions">Konu başına test sorusu</Label>
                    <Select id="questions" name="questions" defaultValue="5">
                      {[3, 5, 8, 10].map((n) => <option key={n} value={n}>{n} soru</option>)}
                    </Select>
                  </div>
                </>
              )}
              {kind === "podcast" && (
                <div>
                  <Label htmlFor="format">Format</Label>
                  <Select id="format" name="format" value={format} onChange={(e) => setFormat(e.target.value)}>
                    {PODCAST_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l} · {costs[`podcast:${v}`] ?? "?"} kredi</option>)}
                  </Select>
                </div>
              )}
              {kind === "flashcard" && (
                <div>
                  <Label htmlFor="count">Kart sayısı</Label>
                  <Select id="count" name="count" defaultValue="20">
                    {[10, 20, 30, 40, 60].map((n) => <option key={n} value={n}>{n} kart</option>)}
                  </Select>
                </div>
              )}
              {(kind === "quiz" || kind === "dogru_yanlis" || kind === "acik_uclu" || kind === "deneme") && (
                <>
                  <div>
                    <Label htmlFor="count">Soru sayısı</Label>
                    <Select id="count" name="count" defaultValue={kind === "deneme" ? "40" : kind === "acik_uclu" ? "5" : "10"}>
                      {(kind === "deneme" ? [20, 40, 60, 80] : kind === "acik_uclu" ? [3, 5, 10] : [5, 10, 15, 20, 30, 40]).map((n) => <option key={n} value={n}>{n} soru</option>)}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="difficulty">Zorluk</Label>
                    <Select id="difficulty" name="difficulty" defaultValue="karisik">
                      <option value="kolay">Kolay</option>
                      <option value="orta">Orta</option>
                      <option value="zor">Zor</option>
                      <option value="karisik">Karışık</option>
                    </Select>
                  </div>
                </>
              )}
              <div className={kind === "ders_notu" || kind === "flashcard" || kind === "podcast" ? "" : "sm:col-span-2"}>
                <Label htmlFor="range">Konu</Label>
                <Select id="range" name="range" defaultValue="">
                  <option value="">{isVideo ? `Tüm video (${pageCount} bölüm)` : isPhoto ? `Tüm fotoğraflar (${pageCount})` : `Tüm belge (${pageCount} sayfa)`}</option>
                  {ranged.map((t) => (
                    <option key={`${t.baslik}-${t.sayfa_baslangic}`} value={`${t.sayfa_baslangic}-${t.sayfa_bitis}`}>
                      {t.baslik} ({isVideo ? "b." : "s."} {t.sayfa_baslangic}-{t.sayfa_bitis})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {kind === "quiz" && (
              <fieldset>
                <legend className="mb-2 text-sm font-semibold text-slate-700">Soru tipleri</legend>
                <div className="flex flex-wrap gap-2">
                  {[["coktan_secmeli", "Çoktan seçmeli"], ["dogru_yanlis", "Doğru / yanlış"], ["bosluk_doldurma", "Boşluk doldurma"], ["acik_uclu", "Açık uçlu"]].map(([v, l], i) => (
                    <label key={v} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-brand-400 has-[:checked]:bg-brand-50">
                      <input type="checkbox" name="types" value={v} defaultChecked={i < 2} className="size-4 accent-brand-600" /> {l}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {(kind === "quiz" || kind === "dogru_yanlis") && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="timed" className="size-4 accent-brand-600" /> Süreli</label>
                <Input name="minutes" type="number" min={1} max={240} placeholder="Dakika (boş: otomatik)" className="h-9 w-48" />
              </div>
            )}
            {kind === "deneme" && (
              <div className="flex items-center gap-3">
                <Label htmlFor="minutes" className="mb-0">Süre (dakika)</Label>
                <Input id="minutes" name="minutes" type="number" min={5} max={240} defaultValue={50} className="h-9 w-28" />
              </div>
            )}

            {kind === "podcast" && (
              <p className="rounded-xl bg-violet-50 px-3.5 py-2.5 text-xs leading-relaxed text-violet-800">
                Önce kaynağından bir senaryo yazılır, sonra yapay zekâ sesleriyle seslendirilir. Hazırlanması birkaç dakika sürebilir; bu sırada başka işler yapabilirsin. Uzun belgelerde bir konu seçmen daha odaklı bir podcast sağlar.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="flex items-center gap-1.5 text-sm text-slate-500"><CircleHelp className="size-4" /> Bu işlem <b className="text-ink">{cost} kredi</b>. Başarısız olursa iade edilir.</p>
              <SubmitButton pendingText="Başlatılıyor">Oluştur</SubmitButton>
            </div>
            {state?.message && submittedKind === kind && (
              <p className={`flex items-start gap-1.5 text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
                {state.ok ? <CheckCircle2 className="mt-0.5 size-4" /> : <AlertCircle className="mt-0.5 size-4" />} {state.message}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
