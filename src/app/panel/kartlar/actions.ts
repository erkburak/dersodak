"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { schedule, type Rating } from "@/lib/srs";
import { checkDailyBonuses, pointsForCardReview } from "@/lib/gamification/points";
import { fail, ok, type ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();

/** Aralıklı tekrar: kartın bir sonraki gösterim zamanını sunucuda hesaplar. */
export async function reviewCard(cardId: string, rating: Rating) {
  const user = await actionUser();
  const id = uuid.parse(cardId);
  const r = z.enum(["ogrenmedim", "zorlandim", "ogrendim"]).parse(rating);
  const result = await sql.begin(async (tx) => {
    const [c] = await tx<{ ease: string; interval_days: string; repetitions: number; lapses: number }[]>`
      select ease, interval_days, repetitions, lapses from flashcards where id = ${id} and user_id = ${user.id} for update`;
    if (!c) throw new Error("Kart bulunamadı.");
    const next = schedule({ ease: Number(c.ease), intervalDays: Number(c.interval_days), repetitions: c.repetitions, lapses: c.lapses }, r);
    await tx`
      update flashcards set ease = ${next.ease}, interval_days = ${next.intervalDays}, repetitions = ${next.repetitions}, lapses = ${next.lapses},
        due_at = ${next.dueAt}, last_reviewed_at = now(), updated_at = now()
      where id = ${id}`;
    await tx`
      insert into flashcard_reviews (flashcard_id, user_id, rating, prev_interval, new_interval)
      values (${id}, ${user.id}, ${r}, ${Number(c.interval_days)}, ${next.intervalDays})`;
    const points = await pointsForCardReview(tx, user.id);
    return { dueAt: next.dueAt.toISOString(), intervalDays: next.intervalDays, points };
  });
  await checkDailyBonuses(user.id).catch((e) => console.error("Günlük bonus", e));
  return result;
}

export async function toggleFavorite(cardId: string) {
  const user = await actionUser();
  const [c] = await sql<{ is_favorite: boolean }[]>`
    update flashcards set is_favorite = not is_favorite where id = ${uuid.parse(cardId)} and user_id = ${user.id} returning is_favorite`;
  return c?.is_favorite ?? false;
}

export async function updateCard(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  const id = uuid.parse(form.get("cardId"));
  const front = String(form.get("front") ?? "").trim().slice(0, 1000);
  const back = String(form.get("back") ?? "").trim().slice(0, 3000);
  const explanation = String(form.get("explanation") ?? "").trim().slice(0, 3000) || null;
  if (!front || !back) return fail("Ön ve arka yüz boş olamaz.");
  const [c] = await sql<{ set_id: string }[]>`
    update flashcards set front = ${front}, back = ${back}, explanation = ${explanation}, updated_at = now()
    where id = ${id} and user_id = ${user.id} returning set_id`;
  if (!c) return fail("Kart bulunamadı.");
  revalidatePath(`/panel/kartlar/${c.set_id}`);
  return ok("Kart güncellendi.");
}

export async function addCard(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  const setId = uuid.parse(form.get("setId"));
  const front = String(form.get("front") ?? "").trim().slice(0, 1000);
  const back = String(form.get("back") ?? "").trim().slice(0, 3000);
  if (!front || !back) return fail("Ön ve arka yüz boş olamaz.");
  const [s] = await sql<{ id: string }[]>`select id from flashcard_sets where id = ${setId} and user_id = ${user.id}`;
  if (!s) return fail("Set bulunamadı.");
  await sql`
    insert into flashcards (set_id, user_id, position, front, back)
    values (${setId}, ${user.id}, (select coalesce(max(position),0)+1 from flashcards where set_id = ${setId}), ${front}, ${back})`;
  revalidatePath(`/panel/kartlar/${setId}`);
  return ok("Kart eklendi.");
}

export async function deleteCard(form: FormData) {
  const user = await actionUser();
  const [c] = await sql<{ set_id: string }[]>`delete from flashcards where id = ${uuid.parse(form.get("cardId"))} and user_id = ${user.id} returning set_id`;
  if (c) revalidatePath(`/panel/kartlar/${c.set_id}`);
}

export async function deleteSet(form: FormData) {
  const user = await actionUser();
  await sql`delete from flashcard_sets where id = ${uuid.parse(form.get("setId"))} and user_id = ${user.id}`;
  revalidatePath("/panel/kartlar");
  redirect("/panel/kartlar");
}

export async function renameSet(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  const id = uuid.parse(form.get("setId"));
  const title = String(form.get("title") ?? "").trim().slice(0, 160);
  if (!title) return fail("Başlık boş olamaz.");
  await sql`update flashcard_sets set title = ${title}, updated_at = now() where id = ${id} and user_id = ${user.id}`;
  revalidatePath(`/panel/kartlar/${id}`);
  return ok("Başlık güncellendi.");
}

/** Paylaşım bağlantısını açar/kapatır. Bağlantı tahmin edilemez rastgele bir kimlik içerir. */
export async function toggleShare(form: FormData) {
  const user = await actionUser();
  const id = uuid.parse(form.get("setId"));
  const [s] = await sql<{ is_public: boolean; share_slug: string | null }[]>`select is_public, share_slug from flashcard_sets where id = ${id} and user_id = ${user.id}`;
  if (!s) return;
  const slug = s.share_slug ?? randomBytes(9).toString("base64url");
  await sql`update flashcard_sets set is_public = ${!s.is_public}, share_slug = ${slug}, updated_at = now() where id = ${id} and user_id = ${user.id}`;
  revalidatePath(`/panel/kartlar/${id}`);
}

/** Paylaşılan bir seti kendi kartlarına kopyalar. */
export async function copySharedSet(form: FormData) {
  const user = await actionUser();
  const slug = z.string().min(6).max(40).parse(form.get("slug"));
  const newId = await sql.begin(async (tx) => {
    const [s] = await tx<{ id: string; title: string; description: string | null }[]>`select id, title, description from flashcard_sets where share_slug = ${slug} and is_public`;
    if (!s) throw new Error("Paylaşılan set bulunamadı.");
    const [n] = await tx<{ id: string }[]>`insert into flashcard_sets (user_id, title, description) values (${user.id}, ${s.title}, ${s.description}) returning id`;
    await tx`
      insert into flashcards (set_id, user_id, position, front, back, explanation, topic)
      select ${n.id}, ${user.id}, position, front, back, explanation, topic from flashcards where set_id = ${s.id}`;
    return n.id;
  });
  redirect(`/panel/kartlar/${newId}`);
}
