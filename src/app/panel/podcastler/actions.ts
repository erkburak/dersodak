"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function deletePodcast(form: FormData) {
  const user = await actionUser();
  const id = z.string().uuid().parse(form.get("id"));
  const [row] = await sql<{ storage_path: string | null; document_id: string | null }[]>`
    select storage_path, document_id from audio_generations where id = ${id} and user_id = ${user.id}`;
  if (row?.storage_path) {
    const supabase = await createClient();
    const { error } = await supabase.storage.from("sesler").remove([row.storage_path]);
    if (error) console.error("[depo] ses silme hatası:", error.message);
  }
  await sql`delete from audio_generations where id = ${id} and user_id = ${user.id}`;
  revalidatePath("/panel/podcastler");
  if (row?.document_id) revalidatePath(`/panel/dosyalar/${row.document_id}`);
  redirect("/panel/podcastler");
}
