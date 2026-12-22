import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { FormError } from "@/components/ui/form";
import { SignInForm } from "../auth-forms";
import { Divider, GoogleButton } from "../google-button";

export const metadata: Metadata = { title: "Giriş yap", alternates: { canonical: "/giris" } };

const ERRORS: Record<string, string> = {
  "hesap-pasif": "Hesabın yönetici tarafından pasife alınmış. Destek için bizimle iletişime geç.",
  "dogrulama": "Doğrulama bağlantısı geçersiz veya süresi dolmuş. Lütfen tekrar dene.",
};

export default async function SignInPage({ searchParams }: PageProps<"/giris">) {
  const sp = await searchParams;
  const next = typeof sp.sonra === "string" && sp.sonra.startsWith("/") && !sp.sonra.startsWith("//") ? sp.sonra : "/panel";
  const err = typeof sp.hata === "string" ? (ERRORS[sp.hata] ?? sp.hata.slice(0, 200)) : null;
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Tekrar hoş geldin!</h1>
      <p className="mt-1 text-sm text-slate-500">Çalışmaya kaldığın yerden devam et.</p>
      {err && <div className="mt-5"><FormError message={err} /></div>}
      <div className="mt-6"><GoogleButton next={next} /></div>
      <Divider />
      <SignInForm next={next} />
      <p className="mt-6 text-center text-sm text-slate-500">
        Hesabın yok mu? <Link href="/kayit" className="font-semibold text-brand-600 hover:underline">Ücretsiz kayıt ol</Link>
      </p>
    </Card>
  );
}
