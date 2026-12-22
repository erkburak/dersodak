"use server";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { userMessage } from "@/lib/errors";
import { fail, type ActionState } from "@/lib/action-state";
import type { PublicUser } from "@/lib/social/friends";
import { cancelChallenge, createChallenge, respondChallenge, startChallengeAttempt } from "@/lib/social/challenges";

const uuid = z.string().uuid();

async function me(): Promise<PublicUser> {
  const user = await actionUser();
  const [p] = await sql<PublicUser[]>`select id, display_name, username::text, user_code from profiles where id = ${user.id}`;
  return p;
}

export async function newChallenge(_: ActionState, form: FormData): Promise<ActionState> {
  let id: string;
  try {
    const self = await me();
    const parsed = z
      .object({
        friendId: uuid,
        quizId: uuid,
        count: z.coerce.number().int().min(3).max(40),
        minutes: z.union([z.literal(""), z.coerce.number().int().min(1).max(120)]),
      })
      .safeParse({ friendId: form.get("friendId"), quizId: form.get("quizId"), count: form.get("count"), minutes: form.get("minutes") ?? "" });
    if (!parsed.success) return fail("Arkadaş, quiz ve soru sayısını seç.");
    const d = parsed.data;
    id = await createChallenge(self, { friendId: d.friendId, sourceQuizId: d.quizId, questionCount: d.count, minutes: d.minutes === "" ? null : d.minutes });
  } catch (e) {
    unstable_rethrow(e);
    return fail(userMessage(e));
  }
  revalidatePath("/panel/yarismalar");
  redirect(`/panel/yarismalar/${id}`);
}

export async function answerChallenge(form: FormData) {
  const self = await me();
  const id = uuid.parse(form.get("challengeId"));
  const accept = z.enum(["kabul", "red"]).parse(form.get("karar")) === "kabul";
  await respondChallenge(self, id, accept).catch(() => undefined);
  revalidatePath(`/panel/yarismalar/${id}`);
  revalidatePath("/panel/yarismalar");
}

export async function withdrawChallenge(form: FormData) {
  const self = await me();
  const id = uuid.parse(form.get("challengeId"));
  await cancelChallenge(self.id, id).catch(() => undefined);
  revalidatePath(`/panel/yarismalar/${id}`);
  revalidatePath("/panel/yarismalar");
}

export async function playChallenge(form: FormData) {
  const self = await me();
  const id = uuid.parse(form.get("challengeId"));
  let target: string;
  try {
    const r = await startChallengeAttempt(self.id, id);
    target = r.finished ? `/panel/quiz/${r.quizId}/sonuc/${r.attemptId}` : `/panel/quiz/${r.quizId}/coz/${r.attemptId}`;
  } catch {
    target = `/panel/yarismalar/${id}`;
  }
  redirect(target);
}
