"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { BarChart3, Bot, Coins, FileText, LayoutDashboard, ListTree, Megaphone, Route, Trophy, Users } from "lucide-react";

const items = [
  { href: "/yonetim", label: "Genel bakış", icon: LayoutDashboard, exact: true },
  { href: "/yonetim/yapay-zeka", label: "Yapay Zekâ Yönetimi", icon: Bot, exact: true },
  { href: "/yonetim/yapay-zeka/modeller", label: "Model kataloğu", icon: ListTree },
  { href: "/yonetim/yapay-zeka/gorevler", label: "Görev yönlendirme", icon: Route },
  { href: "/yonetim/yapay-zeka/promptlar", label: "Promptlar", icon: FileText },
  { href: "/yonetim/yapay-zeka/kullanim", label: "Kullanım ve maliyet", icon: BarChart3 },
  { href: "/yonetim/kullanicilar", label: "Kullanıcılar", icon: Users },
  { href: "/yonetim/krediler", label: "Kredi kuralları", icon: Coins },
  { href: "/yonetim/duyurular", label: "Duyurular", icon: Megaphone },
  { href: "/yonetim/oyunlastirma", label: "Oyunlaştırma", icon: Trophy },
];

export function AdminNav() {
  const path = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // Mobilde yatay menüde etkin bağlantıyı görünür alana kaydır.
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && el && nav.scrollWidth > nav.clientWidth) {
      nav.scrollTo({ left: el.offsetLeft - nav.clientWidth / 2 + el.clientWidth / 2 });
    }
  }, [path]);
  return (
    <nav ref={navRef} className="relative flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
              active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-ink"
            }`}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
