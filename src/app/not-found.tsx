import type { Metadata } from "next";
import { Compass } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sayfa bulunamadı", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Compass className="size-7" /></span>
      <h1 className="mt-5 text-2xl font-extrabold tracking-tight">Aradığın sayfayı bulamadık</h1>
      <p className="mt-2 max-w-sm text-slate-600">Bağlantı hatalı olabilir ya da içerik silinmiş olabilir.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <ButtonLink href="/panel">Panelime git</ButtonLink>
        <ButtonLink href="/" variant="secondary">Ana sayfa</ButtonLink>
      </div>
    </div>
  );
}
