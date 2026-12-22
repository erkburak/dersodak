"use client";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600"><AlertTriangle className="size-7" /></span>
      <h1 className="mt-5 text-2xl font-extrabold tracking-tight">Bir şeyler ters gitti</h1>
      <p className="mt-2 max-w-sm text-slate-600">Beklenmeyen bir hata oluştu. Sayfayı yenilemeyi dene; sorun sürerse biraz sonra tekrar gel.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={reset}><RotateCcw className="size-4" /> Tekrar dene</Button>
        <ButtonLink href="/panel" variant="secondary">Panelime dön</ButtonLink>
      </div>
    </div>
  );
}
