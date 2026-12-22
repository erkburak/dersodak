import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { LogoImage } from "@/components/logo";
import { AdminNav } from "./nav";

export const metadata: Metadata = { title: { default: "Yönetim", template: "%s · Yönetim | Dersodak" }, robots: { index: false } };

export default async function AdminLayout({ children }: LayoutProps<"/yonetim">) {
  const admin = await requireAdmin();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <LogoImage className="h-9" />
            <span className="flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
              <ShieldCheck className="size-3" /> Yönetim
            </span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-slate-500 sm:inline">{admin.email}</span>
            <Link href="/panel" className="flex items-center gap-1 font-medium text-slate-600 hover:text-ink">
              <ArrowLeft className="size-4" /> Panele dön
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          <AdminNav />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
