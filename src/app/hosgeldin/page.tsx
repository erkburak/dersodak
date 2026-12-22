import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { Logo } from "@/components/logo";
import { OnboardingWizard } from "./wizard";

export const metadata: Metadata = { title: "Hoş geldin", robots: { index: false } };

export default async function WelcomePage({ searchParams }: PageProps<"/hosgeldin">) {
  const profile = await requireProfile({ allowOnboarding: true });
  const sp = await searchParams;
  // Profil ayarlarından tekrar açılabilir (?duzenle=1)
  if (profile.onboarding_completed && sp.duzenle !== "1") redirect("/panel");
  const exams = await sql<{ slug: string; name: string }[]>`select slug, name from exams where is_active order by sort_order`;
  return (
    <div className="flex min-h-screen flex-col items-center px-4 py-8">
      <div className="mb-10 self-start sm:self-center"><Logo href="/hosgeldin" className="h-12" /></div>
      <OnboardingWizard exams={exams} initialName={profile.display_name ?? ""} />
    </div>
  );
}
