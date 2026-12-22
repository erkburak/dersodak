"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { fail, ok, type ActionState } from "@/lib/action-state";

export async function saveNote(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("noteId"));
  const title = String(form.get("title") ?? "").trim().slice(0, 200);
  const content = String(form.get("content") ?? "");
  if (!title) return fail("Başlık boş olamaz.");
  if (content.trim().length < 10) return fail("Not içeriği çok kısa.");
  if (content.length > 400_000) return fail("Not çok uzun.");
  const res = await sql`
    update generated_notes set title = ${title}, content_md = ${content}, is_edited = true, updated_at = now()
    where id = ${id} and user_id = ${user.id}`;
  if (!res.count) return fail("Not bulunamadı.");
  revalidatePath(`/panel/notlar/${id}`);
  return ok("Not kaydedildi.");
}

export async function deleteNote(form: FormData) {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("noteId"));
  const [n] = await sql<{ document_id: string | null }[]>`delete from generated_notes where id = ${id} and user_id = ${user.id} returning document_id`;
  revalidatePath("/panel/notlar");
  redirect(n?.document_id ? `/panel/dosyalar/${n.document_id}` : "/panel/notlar");
}
