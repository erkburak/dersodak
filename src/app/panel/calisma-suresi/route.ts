import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { recordStudyTime } from "@/lib/study-time";

/** Sayfa kapanırken navigator.sendBeacon ile gönderilen çalışma süresi. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return new NextResponse(null, { status: 403 });
  try {
    const body = JSON.parse(await req.text()) as { activity?: unknown; refId?: unknown; seconds?: unknown };
    await recordStudyTime(user.id, body.activity, body.refId, body.seconds);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  return new NextResponse(null, { status: 204 });
}
