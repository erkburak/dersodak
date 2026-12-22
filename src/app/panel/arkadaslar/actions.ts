"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { userMessage } from "@/lib/errors";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { cancelRequest, findUser, removeFriend, respondRequest, sendRequest, type PublicUser } from "@/lib/social/friends";

const uuid = z.string().uuid();

async function me(): Promise<PublicUser> {
  const user = await actionUser();
  const [p] = await sql<PublicUser[]>`select id, display_name, username::text, user_code from profiles where id = ${user.id}`;
  return p;
}

export async function addFriend(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const self = await me();
    const raw = String(form.get("kim") ?? "");
    const target = uuid.safeParse(form.get("userId")).success
      ? (await sql<PublicUser[]>`select id, display_name, username::text, user_code from profiles where id = ${String(form.get("userId"))} and is_active`)[0]
      : await findUser(raw);
    if (!target) return fail("Bu kod veya kullanıcı adıyla kimse bulunamadı.");
    const r = await sendRequest(self, target);
    revalidatePath("/panel/arkadaslar");
    return ok(r === "arkadas_olundu" ? "Artık arkadaşsınız!" : "Arkadaşlık isteği gönderildi.");
  } catch (e) {
    return fail(userMessage(e));
  }
}

export async function answerRequest(form: FormData) {
  const self = await me();
  const accept = z.enum(["kabul", "red"]).parse(form.get("karar")) === "kabul";
  await respondRequest(self, uuid.parse(form.get("requestId")), accept).catch(() => undefined);
  revalidatePath("/panel/arkadaslar");
  revalidatePath("/panel");
}

export async function withdrawRequest(form: FormData) {
  const self = await me();
  await cancelRequest(self.id, uuid.parse(form.get("requestId")));
  revalidatePath("/panel/arkadaslar");
}

export async function unfriend(form: FormData) {
  const self = await me();
  await removeFriend(self.id, uuid.parse(form.get("friendId")));
  revalidatePath("/panel/arkadaslar");
}

export async function markNotificationsRead() {
  const user = await actionUser();
  await sql`update notifications set read_at = now() where user_id = ${user.id} and read_at is null`;
  revalidatePath("/panel", "layout");
}
