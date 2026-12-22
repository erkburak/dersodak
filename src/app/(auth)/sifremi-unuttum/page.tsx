import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { ForgotForm } from "../auth-forms";

export const metadata: Metadata = { title: "Şifremi unuttum", robots: { index: false } };

export default function ForgotPage() {
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Şifreni mi unuttun?</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">E-posta adresini yaz, sana şifre sıfırlama bağlantısı gönderelim.</p>
      <ForgotForm />
      <p className="mt-6 text-center text-sm text-slate-500"><Link href="/giris" className="font-semibold text-brand-600 hover:underline">Girişe dön</Link></p>
    </Card>
  );
}
