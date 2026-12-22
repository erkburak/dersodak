"use server";
import { actionUser } from "@/lib/auth";
import { recordStudyTime } from "@/lib/study-time";

export async function logStudyTime(activity: string, refId: string | null, seconds: number) {
  const user = await actionUser();
  await recordStudyTime(user.id, activity, refId, seconds);
}
