import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { SignUpForm } from "../auth-forms";
import { Divider, GoogleButton } from "../google-button";

export const metadata: Metadata = {
  title: "Ücretsiz kayıt ol",
  description: "Dersodak'a ücretsiz kayıt ol; not fotoğraflarını, PDF'lerini ve videolarını yapay zekâ destekli çalışma materyallerine dönüştürmeye başla.",
  alternates: { canonical: "/kayit" },
};

export default function SignUpPage() {
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Çalışmaya başlayalım</h1>
      <p className="mt-1 text-sm text-slate-500">Bir dakikadan kısa sürer. Kredi kartı gerekmez.</p>
      <div className="mt-6"><GoogleButton next="/hosgeldin" label="Google ile kayıt ol" /></div>
      <Divider />
      <SignUpForm />
      <p className="mt-6 text-center text-sm text-slate-500">
        Zaten hesabın var mı? <Link href="/giris" className="font-semibold text-brand-600 hover:underline">Giriş yap</Link>
      </p>
    </Card>
  );
}
