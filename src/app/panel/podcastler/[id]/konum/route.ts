import { NextResponse } from "next/server";
import { z } from "zod";
import { getProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { recordStudyTime } from "@/lib/study-time";

const Body = z.object({
  position: z.number().min(0).max(24 * 3600),
  listened: z.number().min(0).max(3600).default(0),
});

/**
 * Oynatıcının kaldığı yeri ve dinleme süresini kaydeder. Sayfa kapanırken navigator.sendBeacon
 * ile de çağrılır. Dinleme süresi çalışma süresine "podcast" olarak eklenir.
 */
export async function POST(req: Request, ctx: RouteContext<"/panel/podcastler/[id]/konum">) {
  const profile = await getProfile();
  if (!profile) return new NextResponse(null, { status: 401 });
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return new NextResponse(null, { status: 403 });
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return new NextResponse(null, { status: 404 });
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(JSON.parse(await req.text()));
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const listened = Math.min(300, Math.round(body.listened));
  const rows = await sql`
    update audio_generations
       set last_position_seconds = least(${Math.round(body.position)}, coalesce(duration_seconds, ${Math.round(body.position)})),
           listened_seconds = listened_seconds + ${listened}
     where id = ${id} and user_id = ${profile.id}
     returning id`;
  if (!rows.length) return new NextResponse(null, { status: 404 });
  if (listened >= 5) await recordStudyTime(profile.id, "podcast", id, listened).catch((e) => console.error("Çalışma süresi", e));
  return new NextResponse(null, { status: 204 });
}
