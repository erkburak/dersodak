import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { ResetForm } from "../auth-forms";

export const metadata: Metadata = { title: "Yeni şifre belirle", robots: { index: false } };

export default function ResetPage() {
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Yeni şifreni belirle</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">Hesabın için yeni ve güçlü bir şifre seç.</p>
      <ResetForm />
    </Card>
  );
}
