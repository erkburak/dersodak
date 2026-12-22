"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionState } from "@/lib/action-state";

export async function updateProfile(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  const name = String(form.get("display_name") ?? "").trim().slice(0, 40);
  const usernameRaw = String(form.get("username") ?? "").trim().toLowerCase();
  const goal = z.coerce.number().int().min(5).max(600).safeParse(form.get("daily_goal_minutes"));
  if (name.length < 2) return fail("Hitap adın en az 2 karakter olmalı.");
  if (!goal.success) return fail("Günlük hedef 5–600 dakika arasında olmalı.");
  let username: string | null = null;
  if (usernameRaw) {
    if (!/^[a-z0-9_.]{3,24}$/.test(usernameRaw)) return fail("Kullanıcı adı 3–24 karakter olmalı; yalnızca küçük harf, rakam, nokta ve alt çizgi içerebilir.");
    const [taken] = await sql`select 1 from profiles where username = ${usernameRaw} and id <> ${user.id}`;
    if (taken) return fail("Bu kullanıcı adı alınmış.");
    username = usernameRaw;
  }
  await sql`update profiles set display_name = ${name}, username = ${username}, daily_goal_minutes = ${goal.data}, updated_at = now() where id = ${user.id}`;
  revalidatePath("/panel", "layout");
  return ok("Profilin güncellendi.");
}

export async function updatePrivacy(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  const visibility = z.enum(["herkes", "arkadaslar", "gizli"]).catch("arkadaslar").parse(form.get("profile_visibility"));
  await sql`
    insert into user_preferences (user_id, profile_visibility, allow_friend_requests, show_in_leaderboards, email_notifications, updated_at)
    values (${user.id}, ${visibility}, ${form.get("allow_friend_requests") === "on"}, ${form.get("show_in_leaderboards") === "on"}, ${form.get("email_notifications") === "on"}, now())
    on conflict (user_id) do update set profile_visibility = excluded.profile_visibility, allow_friend_requests = excluded.allow_friend_requests,
      show_in_leaderboards = excluded.show_in_leaderboards, email_notifications = excluded.email_notifications, updated_at = now()`;
  revalidatePath("/panel/profil");
  return ok("Gizlilik tercihlerin kaydedildi.");
}

/**
 * Hesabı ve tüm verileri kalıcı olarak siler (KVKK - unutulma hakkı).
 * Önce depodaki dosyalar silinir, ardından auth kaydı; profil ve bağlı tüm tablolar cascade ile silinir.
 */
export async function deleteAccount(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  if (String(form.get("onay") ?? "").trim().toLocaleUpperCase("tr") !== "SİL") return fail("Onaylamak için kutuya SİL yaz.");
  const supabase = await createClient();

  const paths = new Set<string>((await sql<{ storage_path: string }[]>`select storage_path from documents where user_id = ${user.id} and storage_path is not null`).map((r) => r.storage_path));
  const { data: listed } = await supabase.storage.from("belgeler").list(user.id, { limit: 1000 });
  for (const f of listed ?? []) paths.add(`${user.id}/${f.name}`);
  const all = [...paths].filter((p) => p.startsWith(`${user.id}/`));
  for (let i = 0; i < all.length; i += 100) {
    const { error } = await supabase.storage.from("belgeler").remove(all.slice(i, i + 100));
    if (error) return fail("Dosyaların silinemedi, hesabın silinmedi. Lütfen tekrar dene.");
  }

  await sql`delete from auth.users where id = ${user.id}`;
  await supabase.auth.signOut().catch(() => {});
  redirect("/?hesap=silindi");
}
