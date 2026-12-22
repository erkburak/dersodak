import type { Metadata } from "next";
import Link from "next/link";
import { Coins, LogOut, ShieldCheck } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { getBalance } from "@/lib/credits";
import { getLiveAnnouncements } from "@/lib/announcements";
import { Announcements } from "@/components/announcement";
import { Logo } from "@/components/logo";
import { signOut } from "@/app/(auth)/actions";
import { BottomNav, SideNav } from "./nav";

export const metadata: Metadata = { title: { default: "Panelim", template: "%s | Dersodak" }, robots: { index: false } };

export default async function PanelLayout({ children }: LayoutProps<"/panel">) {
  const profile = await requireProfile();
  const [balance, announcements] = await Promise.all([getBalance(profile.id), getLiveAnnouncements()]);
  const initial = (profile.display_name ?? profile.email).slice(0, 1).toLocaleUpperCase("tr");

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-white px-4 py-5 lg:flex no-print">
        <Logo href="/panel" className="h-12" />
        <div className="mt-8 flex-1"><SideNav /></div>
        {profile.role === "admin" && (
          <Link href="/yonetim" className="mb-2 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">
            <ShieldCheck className="size-[18px]" /> Yönetim paneli
          </Link>
        )}
        <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{initial}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{profile.display_name}</p>
            <p className="text-xs text-slate-500">#{profile.user_code}</p>
          </div>
          <form action={signOut}>
            <button className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-ink" aria-label="Çıkış yap" title="Çıkış yap">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur lg:grid lg:grid-cols-[1fr_minmax(0,auto)_1fr] lg:gap-4 lg:px-8 no-print">
          <div className="flex lg:hidden"><Logo href="/panel" className="h-9" /></div>
          <div className="hidden min-w-0 lg:col-start-2 lg:block"><Announcements items={announcements} layout="bar" /></div>
          <div className="flex items-center gap-2 lg:col-start-3 lg:justify-self-end">
            {profile.role === "admin" && (
              <Link href="/yonetim" className="flex size-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Yönetim"><ShieldCheck className="size-5" /></Link>
            )}
            <Link href="/panel/profil#krediler" className="flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-sm font-bold tabular-nums hover:bg-slate-50" title="Kredi bakiyen">
              <Coins className="size-4 text-amber-500" /> {balance}
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 lg:px-8 lg:pb-12">
          <div className="lg:hidden no-print [&>section]:mb-4"><Announcements items={announcements} layout="card" /></div>
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
