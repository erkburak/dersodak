"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { BOOKLET_THEMES, type BookletTheme } from "@/lib/generators/booklet";

export async function setBookletTheme(form: FormData) {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("id"));
  const theme = z.enum(Object.keys(BOOKLET_THEMES) as [BookletTheme, ...BookletTheme[]]).parse(form.get("theme"));
  await sql`update study_booklets set theme = ${theme} where id = ${id} and user_id = ${user.id}`;
  revalidatePath(`/panel/kitapciklar/${id}`);
}

export async function deleteBooklet(form: FormData) {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("id"));
  await sql`delete from study_booklets where id = ${id} and user_id = ${user.id}`;
  revalidatePath("/panel/kitapciklar");
  redirect("/panel/kitapciklar");
}
