"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { Input, Label, FormError } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { requestPasswordReset, signIn, signUp, updatePassword } from "./actions";

function PasswordInput({ name = "password", autoComplete, id }: { name?: string; autoComplete: string; id: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} required minLength={8} className="pr-11" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label={show ? "Şifreyi gizle" : "Şifreyi göster"}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function SignInForm({ next }: { next: string }) {
  const [state, action] = useActionState(signIn, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="sonra" value={next} />
      <div>
        <Label htmlFor="email">E-posta</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="ornek@eposta.com" />
      </div>
      <div>
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Şifre</Label>
          <Link href="/sifremi-unuttum" className="mb-1.5 text-sm font-medium text-brand-600 hover:underline">Şifremi unuttum</Link>
        </div>
        <PasswordInput id="password" autoComplete="current-password" />
      </div>
      <FormError message={state && !state.ok ? state.message : null} />
      <SubmitButton className="w-full" pendingText="Giriş yapılıyor">Giriş yap</SubmitButton>
    </form>
  );
}

function Sent({ message }: { message: string }) {
  return (
    <div className="text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><MailCheck className="size-6" /></div>
      <p className="mt-4 text-sm leading-relaxed text-slate-600">{message}</p>
      <p className="mt-3 text-xs text-slate-400">E-posta gelmediyse istenmeyen (spam) klasörünü kontrol et.</p>
    </div>
  );
}

export function SignUpForm() {
  const [state, action] = useActionState(signUp, null);
  if (state?.ok) return <Sent message={state.message} />;
  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="email">E-posta</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="ornek@eposta.com" />
      </div>
      <div>
        <Label htmlFor="password">Şifre</Label>
        <PasswordInput id="password" autoComplete="new-password" />
        <p className="mt-1.5 text-xs text-slate-500">En az 8 karakter.</p>
      </div>
      <label className="flex items-start gap-2.5 text-sm text-slate-600">
        <input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-brand-600" />
        <span>
          <Link href="/kullanim-kosullari" className="font-medium text-brand-600 hover:underline" target="_blank">Kullanım koşullarını</Link> ve{" "}
          <Link href="/gizlilik" className="font-medium text-brand-600 hover:underline" target="_blank">gizlilik politikasını</Link> okudum, kabul ediyorum.
        </span>
      </label>
      <FormError message={state && !state.ok ? state.message : null} />
      <SubmitButton className="w-full" pendingText="Hesap oluşturuluyor">Ücretsiz hesap oluştur</SubmitButton>
    </form>
  );
}

export function ForgotForm() {
  const [state, action] = useActionState(requestPasswordReset, null);
  if (state?.ok) return <Sent message={state.message} />;
  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="email">E-posta</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <FormError message={state && !state.ok ? state.message : null} />
      <SubmitButton className="w-full" pendingText="Gönderiliyor">Sıfırlama bağlantısı gönder</SubmitButton>
    </form>
  );
}

export function ResetForm() {
  const [state, action] = useActionState(updatePassword, null);
  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="password">Yeni şifre</Label>
        <PasswordInput id="password" autoComplete="new-password" />
      </div>
      <div>
        <Label htmlFor="password2">Yeni şifre (tekrar)</Label>
        <PasswordInput id="password2" name="password2" autoComplete="new-password" />
      </div>
      <FormError message={state && !state.ok ? state.message : null} />
      <SubmitButton className="w-full" pendingText="Kaydediliyor">Şifreyi güncelle</SubmitButton>
    </form>
  );
}
