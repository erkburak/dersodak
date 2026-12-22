import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getBalance, getCreditCost } from "@/lib/credits";
import { OCR_PAGES_PER_CREDIT_UNIT } from "@/lib/documents/ocr-cost";
import { Uploader } from "./uploader";

export const metadata = { title: "Fotoğraf veya dosya ekle" };

export const maxDuration = 300;

export default async function UploadPage() {
  const profile = await requireProfile();
  const [r] = await sql<{ v: number }[]>`select (value)::text::int as v from admin_settings where key = 'max_dosya_mb'`;
  const [cost, photoUnitCost, balance] = await Promise.all([getCreditCost("belge_analizi"), getCreditCost("ocr_sayfa"), getBalance(profile.id)]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/panel/dosyalar" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Dosyalarım</Link>
      <h1 className="text-2xl font-extrabold tracking-tight">Ne çalışmak istersin?</h1>
      <p className="mb-6 mt-1 text-slate-600">Fotoğraf da olur, dosya da. Okuyup konularını çıkaralım; sonra nota, bilgi kartına ya da soruya dönüştür.</p>
      <Uploader userId={profile.id} maxMb={r?.v ?? 25} cost={cost} photoUnitCost={photoUnitCost} photosPerUnit={OCR_PAGES_PER_CREDIT_UNIT} />
      <p className="mt-2 text-center text-sm text-slate-500">YouTube videosu mu çalışacaksın? <Link href="/panel/dosyalar/youtube" className="font-semibold text-brand-700 hover:underline">Bağlantısını ekle</Link></p>
      <p className="mt-6 text-center text-sm text-slate-500">Bakiyen: <b className="text-ink">{balance} kredi</b></p>
    </div>
  );
}
