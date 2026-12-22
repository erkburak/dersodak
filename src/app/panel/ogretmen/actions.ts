"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { askTeacher, TEACHER_MODES, type TeacherMode } from "@/lib/teacher";
import { userMessage } from "@/lib/errors";
import { fail, ok, type ActionState } from "@/lib/action-state";

const modeSchema = z.enum(Object.keys(TEACHER_MODES) as [TeacherMode, ...TeacherMode[]]);

export async function startConversation(form: FormData) {
  const user = await actionUser();
  const docRaw = String(form.get("documentId") ?? "");
  const documentId = z.string().uuid().safeParse(docRaw).success ? docRaw : null;
  const mode = modeSchema.catch("anlat").parse(form.get("mode"));
  const konu = String(form.get("konu") ?? "").trim().slice(0, 120);

  let title = "Genel sohbet";
  if (documentId) {
    const [d] = await sql<{ title: string; status: string }[]>`select title, status from documents where id = ${documentId} and user_id = ${user.id}`;
    if (!d) redirect("/panel/ogretmen");
    if (d.status !== "hazir") redirect(`/panel/dosyalar/${documentId}`);
    title = d.title;
  }
  if (konu) title = `${konu} — ${title}`;
  const [c] = await sql<{ id: string }[]>`
    insert into ai_conversations (user_id, document_id, title, mode) values (${user.id}, ${documentId}, ${title.slice(0, 200)}, ${mode}) returning id`;
  redirect(`/panel/ogretmen/${c.id}${konu ? `?konu=${encodeURIComponent(konu)}` : ""}`);
}

export async function sendTeacherMessage(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const conversationId = z.string().uuid().parse(form.get("conversationId"));
    const message = String(form.get("message") ?? "").trim();
    if (message.length < 2) return fail("Mesajını yaz.");
    if (message.length > 4000) return fail("Mesaj en fazla 4000 karakter olabilir.");
    await askTeacher({ userId: user.id, userName: user.display_name, conversationId, message });
    revalidatePath(`/panel/ogretmen/${conversationId}`);
    return ok("");
  } catch (e) {
    return fail(userMessage(e));
  }
}

export async function setConversationMode(form: FormData) {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("conversationId"));
  const mode = modeSchema.parse(form.get("mode"));
  await sql`update ai_conversations set mode = ${mode}, updated_at = now() where id = ${id} and user_id = ${user.id}`;
  revalidatePath(`/panel/ogretmen/${id}`);
}

export async function deleteConversation(form: FormData) {
  const user = await actionUser();
  await sql`delete from ai_conversations where id = ${z.string().uuid().parse(form.get("conversationId"))} and user_id = ${user.id}`;
  revalidatePath("/panel/ogretmen");
  redirect("/panel/ogretmen");
}
