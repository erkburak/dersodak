import { NextResponse } from "next/server";
import { z } from "zod";
import { getProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";

/**
 * Podcast sesi: sahibine kısa süreli imzalı bağlantıya yönlendirir.
 * Dosya özel depoda durur; bağlantı bir saat geçerlidir ve ileri/geri sarma (Range) desteklenir.
 */
export async function GET(req: Request, ctx: RouteContext<"/panel/podcastler/[id]/ses">) {
  const profile = await getProfile();
  if (!profile) return new NextResponse(null, { status: 401 });
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse(null, { status: 404 });
  const [row] = await sql<{ storage_path: string | null; title: string }[]>`
    select storage_path, title from audio_generations where id = ${id} and user_id = ${profile.id} and status = 'hazir'`;
  if (!row?.storage_path) return new NextResponse(null, { status: 404 });

  const download = new URL(req.url).searchParams.get("indir") === "1";
  const fileName = `${row.title.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "podcast"}.mp3`;
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("sesler").createSignedUrl(row.storage_path, 3600, download ? { download: fileName } : undefined);
  if (error || !data?.signedUrl) {
    console.error("[depo] imzalı bağlantı:", error?.message);
    return new NextResponse("Ses dosyasına şu anda ulaşılamıyor.", { status: 502 });
  }
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "private, no-store" } });
}
