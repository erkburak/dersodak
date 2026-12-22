import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { sql } from "./db";
import { serverEnv } from "./env";

export type Profile = {
  id: string;
  display_name: string | null;
  username: string | null;
  user_code: string;
  role: "user" | "admin";
  is_active: boolean;
  onboarding_completed: boolean;
  daily_goal_minutes: number | null;
  plan_slug: string;
  email: string;
};

/** Doğrulanmış oturum kullanıcısı (Auth sunucusu/JWKS ile doğrulanır). */
export const getSessionUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub as string, email: (data.claims.email as string | undefined) ?? "" };
});

export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const rows = await sql<Omit<Profile, "email">[]>`
    select id, display_name, username::text, user_code, role, is_active, onboarding_completed, daily_goal_minutes, plan_slug
    from profiles where id = ${user.id}`;
  let profile = rows[0];
  if (!profile) return null;

  // .env'deki ADMIN_EMAILS listesindeki hesaplara admin rolü ver
  if (profile.role !== "admin" && user.email && serverEnv.adminEmails.includes(user.email.toLowerCase())) {
    await sql`update profiles set role = 'admin' where id = ${user.id}`;
    profile = { ...profile, role: "admin" };
  }
  return { ...profile, email: user.email };
});

export async function requireProfile(opts: { allowOnboarding?: boolean } = {}): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/giris");
  if (!profile.is_active) redirect("/giris?hata=hesap-pasif");
  if (!opts.allowOnboarding && !profile.onboarding_completed) redirect("/hosgeldin");
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await requireProfile({ allowOnboarding: true });
  if (profile.role !== "admin") redirect("/panel");
  return profile;
}

/** Server Action'lar için: yönlendirme yerine hata fırlatır. */
export async function actionUser(): Promise<Profile> {
  const profile = await getProfile();
  if (!profile || !profile.is_active) throw new Error("Oturumun sona ermiş. Lütfen tekrar giriş yap.");
  return profile;
}

export async function actionAdmin(): Promise<Profile> {
  const profile = await actionUser();
  if (profile.role !== "admin") throw new Error("Bu işlem için yetkin yok.");
  return profile;
}
