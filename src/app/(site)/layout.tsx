import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "@/components/logo";
import { ButtonLink } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { EXAMS, FEATURES } from "@/lib/content/site";

const NAV = [
  { href: "/ozellikler", label: "Özellikler" },
  { href: "/sinavlar", label: "Sınavlar" },
  { href: "/#nasil-calisir", label: "Nasıl çalışır?" },
  { href: "/#sss", label: "SSS" },
];

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const user = await getSessionUser();
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Logo />
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="transition hover:text-ink">{n.label}</Link>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <ButtonLink href="/panel" size="sm">Panelime git</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/giris" variant="ghost" size="sm">Giriş yap</ButtonLink>
                <ButtonLink href="/kayit" size="sm">Ücretsiz başla</ButtonLink>
              </>
            )}
          </div>
          <details className="group relative md:hidden">
            <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100" aria-label="Menü">
              <Menu className="size-5" />
            </summary>
            <div className="absolute right-0 top-12 w-64 rounded-2xl border border-line bg-white p-2 shadow-[var(--shadow-lift)]">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">{n.label}</Link>
              ))}
              <div className="mt-2 grid gap-2 border-t border-line p-2 pt-3">
                {user ? (
                  <ButtonLink href="/panel">Panelime git</ButtonLink>
                ) : (
                  <>
                    <ButtonLink href="/kayit">Ücretsiz başla</ButtonLink>
                    <ButtonLink href="/giris" variant="secondary">Giriş yap</ButtonLink>
                  </>
                )}
              </div>
            </div>
          </details>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo className="h-12" />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-500">
              Yapay zekâ destekli kişisel ders çalışma platformu. Yükle. Çalış. Yarış. Notunu yükselt.
            </p>
          </div>
          <div>
            <p className="text-sm font-bold text-ink">Özellikler</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-500">
              {FEATURES.slice(0, 6).map((f) => (
                <li key={f.slug}><Link href={`/ozellikler/${f.slug}`} className="hover:text-ink">{f.seoTitle.split(" — ")[0]}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-bold text-ink">Sınavlar</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-500">
              {EXAMS.slice(0, 5).map((e) => (
                <li key={e.slug}><Link href={`/sinavlar/${e.slug}`} className="hover:text-ink">{e.name} çalışma uygulaması</Link></li>
              ))}
              <li><Link href="/universite/vize-final" className="hover:text-ink">Üniversite vize / final</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-bold text-ink">Kurumsal</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-500">
              <li><Link href="/gizlilik" className="hover:text-ink">Gizlilik politikası</Link></li>
              <li><Link href="/kvkk" className="hover:text-ink">KVKK aydınlatma metni</Link></li>
              <li><Link href="/kullanim-kosullari" className="hover:text-ink">Kullanım koşulları</Link></li>
            </ul>
          </div>
        </div>
        <p className="border-t border-line py-5 text-center text-xs text-slate-400">© {new Date().getFullYear()} Dersodak. Tüm hakları saklıdır.</p>
      </footer>
    </>
  );
}
