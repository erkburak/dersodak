import type { Metadata } from "next";
import { ArrowRight, Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Üniversite vize ve final hazırlığı — Ders notlarından quiz",
  description: "Ders slaytlarından ve notlarından yapay zekâ ile vize/final soruları, bilgi kartları ve özet çıkar. Üniversite öğrencileri için ders çalışma uygulaması.",
  alternates: { canonical: "/universite/vize-final" },
};

export default function UniversityPage() {
  const items = [
    "Hocanın slaytlarını ya da tahtanın fotoğrafını yükle; kaynak referanslı özet çıkar.",
    "Vize haftasında hızlı özet, finalde detaylı konu anlatımı seviyesinde not al.",
    "Ders notlarından açık uçlu sorular üret ve örnek cevaplarla kendini dene.",
    "Tanımları ve formülleri bilgi kartlarına dök, sınava kadar aralıklı tekrar et.",
    "Anlamadığın konuyu AI öğretmene sor; cevap slaytlarındaki ilgili sayfayı gösterir.",
  ];
  return (
    <article className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Üniversite vize ve final hazırlığı</h1>
      <p className="mt-6 text-lg leading-relaxed text-slate-700">
        Üniversitede her dersin kaynağı farklıdır: slaytlar, hocanın notları, kitap bölümleri. Dersodak hangi kaynağı yüklersen onunla çalışır. Ders ders klasörleme ve üniversite ders kütüphanesi ilerleyen sürümlerde eklenecek.
      </p>
      <ul className="mt-10 space-y-3">
        {items.map((i) => (
          <li key={i} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-4 text-slate-700">
            <Check className="mt-0.5 size-5 shrink-0 text-emerald-500" /> {i}
          </li>
        ))}
      </ul>
      <ButtonLink href="/kayit" size="lg" className="mt-10">Ücretsiz başla <ArrowRight className="size-4" /></ButtonLink>
    </article>
  );
}
