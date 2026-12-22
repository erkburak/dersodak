"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheck, FolderOpen, GraduationCap, Headphones, House, Layers, ListChecks, Medal, Trophy, UserRound, Users } from "lucide-react";

const ITEMS = [
  { href: "/panel", label: "Ana sayfa", icon: House, exact: true },
  { href: "/panel/dosyalar", label: "Dosyalarım", icon: FolderOpen },
  { href: "/panel/ogretmen", label: "AI öğretmen", icon: GraduationCap },
  { href: "/panel/kartlar", label: "Bilgi kartları", icon: Layers },
  { href: "/panel/quizler", label: "Quizler", icon: ListChecks },
  { href: "/panel/kitapciklar", label: "Kitapçıklar", icon: BookOpenCheck },
  { href: "/panel/podcastler", label: "Podcastler", icon: Headphones },
  { href: "/panel/arkadaslar", label: "Arkadaşlar", icon: Users },
  { href: "/panel/lig", label: "Haftalık lig", icon: Trophy },
  { href: "/panel/rozetler", label: "Rozetler", icon: Medal },
  { href: "/panel/profil", label: "Profil", icon: UserRound },
];

const MOBILE = ["/panel", "/panel/dosyalar", "/panel/ogretmen", "/panel/arkadaslar", "/panel/profil"];

function isActive(path: string, href: string, exact?: boolean) {
  if (exact) return path === href;
  if (href === "/panel/quizler") return path.startsWith("/panel/quiz");
  if (href === "/panel/arkadaslar") return path.startsWith("/panel/arkadaslar") || path.startsWith("/panel/yarismalar");
  return path.startsWith(href);
}

export function SideNav() {
  const path = usePathname();
  return (
    <nav className="space-y-1">
      {ITEMS.map(({ href, label, icon: Icon, exact }) => {
        const active = isActive(path, href, exact);
        return (
          <Link key={href} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-ink"}`}>
            <Icon className="size-[18px]" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden no-print">
      <div className="grid grid-cols-5">
        {ITEMS.filter((i) => MOBILE.includes(i.href)).map(({ href, label, icon: Icon, exact }) => {
          const active = isActive(path, href, exact);
          return (
            <Link key={href} href={href} className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${active ? "text-brand-600" : "text-slate-500"}`}>
              <Icon className="size-5" />
              {label.replace("Bilgi kartları", "Kartlar").replace("Dosyalarım", "Dosyalar").replace("AI öğretmen", "Öğretmen")}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
