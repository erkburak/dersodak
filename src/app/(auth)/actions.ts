"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { fail, ok, type ActionState } from "@/lib/action-state";

function translate(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-posta veya şifre hatalı.";
  if (m.includes("email not confirmed")) return "E-posta adresini henüz doğrulamadın. Gelen kutundaki bağlantıya tıkla.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı dene.";
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes")) return "Çok fazla deneme yapıldı. Lütfen birkaç dakika sonra tekrar dene.";
  if (m.includes("password") && m.includes("weak")) return "Şifren çok zayıf. Harf, rakam ve sembol içeren daha uzun bir şifre seç.";
  if (m.includes("same password") || m.includes("different from the old")) return "Yeni şifren eskisinden farklı olmalı.";
  if (m.includes("provider is not enabled") || m.includes("unsupported provider")) return "Google ile giriş henüz etkinleştirilmedi.";
  return "İşlem tamamlanamadı. Lütfen tekrar dene.";
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : publicEnv.siteUrl;
}

const safeNext = (v: FormDataEntryValue | null, fallback: string) => {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : fallback;
};

const Credentials = z.object({
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta adresi gir."),
  password: z.string().min(8, "Şifren en az 8 karakter olmalı.").max(72, "Şifre en fazla 72 karakter olabilir."),
});

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = Credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return fail(translate(error.message));
  redirect(safeNext(form.get("sonra"), "/panel"));
}

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = Credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  if (form.get("terms") !== "on") return fail("Devam etmek için kullanım koşullarını ve gizlilik politikasını kabul etmelisin.");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${await origin()}/giris/dogrula?sonra=/hosgeldin` },
  });
  if (error) return fail(translate(error.message));
  if (data.session) redirect("/hosgeldin");
  // Var olan doğrulanmış hesaplarda Supabase güvenlik nedeniyle hata vermez; boş kimlik listesi döner.
  if (data.user && data.user.identities?.length === 0) return fail("Bu e-posta adresiyle zaten bir hesap var. Giriş yapmayı dene.");
  return ok(`Doğrulama bağlantısını ${parsed.data.email} adresine gönderdik. E-postandaki bağlantıya tıklayarak hesabını etkinleştir.`);
}

export async function signInWithGoogle(form: FormData) {
  const supabase = await createClient();
  const next = safeNext(form.get("sonra"), "/panel");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/giris/dogrula?sonra=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect(`/giris?hata=${encodeURIComponent(translate(error?.message ?? ""))}`);
  redirect(data.url);
}

export async function requestPasswordReset(_: ActionState, form: FormData): Promise<ActionState> {
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!email.success) return fail("Geçerli bir e-posta adresi gir.");
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${await origin()}/giris/dogrula?sonra=/sifre-yenile`,
  });
  if (error && translate(error.message).startsWith("Çok fazla")) return fail(translate(error.message));
  // Hesap varlığını sızdırmamak için her durumda aynı mesaj
  return ok("Bu e-posta adresiyle kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderildi.");
}

export async function updatePassword(_: ActionState, form: FormData): Promise<ActionState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return fail("Şifren en az 8 karakter olmalı.");
  if (password !== form.get("password2")) return fail("Şifreler eşleşmiyor.");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail("Bağlantının süresi dolmuş. Lütfen yeniden şifre sıfırlama iste.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return fail(translate(error.message));
  redirect("/panel?bildirim=sifre-guncellendi");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
