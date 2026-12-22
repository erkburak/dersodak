import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// E-posta doğrulama, şifre sıfırlama ve Google OAuth dönüşü
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const rawNext = url.searchParams.get("sonra") ?? "/panel";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/panel";
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const supabase = await createClient();

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  }
  const target = new URL(ok ? next : "/giris?hata=dogrulama", url.origin);
  return NextResponse.redirect(target);
}
