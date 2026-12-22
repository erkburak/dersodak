"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { fail, type ActionState } from "@/lib/action-state";

const Payload = z.object({
  name: z.string().trim().min(1, "Sana nasıl hitap edelim?").max(40, "Hitap adın en fazla 40 karakter olabilir."),
  exams: z.array(z.string().regex(/^[a-z]+$/)).min(1, "En az bir sınav seç.").max(10),
  details: z.record(z.string(), z.record(z.string(), z.string().max(200))).default({}),
  goal: z.coerce.number().int().refine((n) => [15, 30, 60, 120, 180].includes(n), "Günlük hedefini seç."),
});

export async function completeOnboarding(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("payload") ?? "{}"));
  } catch {
    return fail("Bilgiler okunamadı. Lütfen tekrar dene.");
  }
  const parsed = Payload.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Eksik bilgi var.");
  const { name, exams, details, goal } = parsed.data;

  await sql.begin(async (tx) => {
    await tx`update profiles set display_name = ${name}, daily_goal_minutes = ${goal}, onboarding_completed = true where id = ${user.id}`;
    const rows = await tx<{ id: string; slug: string }[]>`select id, slug from exams where slug in ${tx(exams)} and is_active`;
    await tx`delete from user_exam_targets where user_id = ${user.id}`;
    for (const r of rows) {
      await tx`insert into user_exam_targets (user_id, exam_id, details) values (${user.id}, ${r.id}, ${tx.json(details[r.slug] ?? {})})`;
    }
  });
  redirect("/panel?hosgeldin=1");
}
