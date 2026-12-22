import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/form";
import { AdminPageHeader } from "../page-header";

export const metadata = { title: "Kullanıcılar" };

export default async function UsersPage({ searchParams }: PageProps<"/yonetim/kullanicilar">) {
  const sp = await searchParams;
  const q = typeof sp.ara === "string" ? sp.ara.trim() : "";
  const like = `%${q}%`;
  const users = await sql<{ id: string; display_name: string | null; email: string; user_code: string; role: string; is_active: boolean; plan_slug: string; balance: number; created_at: Date }[]>`
    select p.id, p.display_name, u.email, p.user_code, p.role, p.is_active, p.plan_slug, coalesce(w.balance,0) as balance, p.created_at
    from profiles p join auth.users u on u.id = p.id left join credit_wallets w on w.user_id = p.id
    ${q ? sql`where u.email ilike ${like} or p.display_name ilike ${like} or p.user_code ilike ${like} or p.username::text ilike ${like}` : sql``}
    order by p.created_at desc limit 100`;
  return (
    <>
      <AdminPageHeader title="Kullanıcılar" description="E-posta, ad veya kullanıcı koduyla ara." />
      <form className="mb-4 flex max-w-md gap-2">
        <Input name="ara" defaultValue={q} placeholder="Ara..." />
        <button className="flex items-center gap-1.5 rounded-xl bg-ink px-4 text-sm font-semibold text-white"><Search className="size-4" /> Ara</button>
      </form>
      <Card className="divide-y divide-line">
        {users.length === 0 && <p className="p-8 text-center text-sm text-slate-500">Kullanıcı bulunamadı.</p>}
        {users.map((u) => (
          <Link key={u.id} href={`/yonetim/kullanicilar/${u.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
              {(u.display_name ?? u.email).slice(0, 1).toLocaleUpperCase("tr")}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{u.display_name ?? "İsimsiz"} <span className="font-normal text-slate-500">· {u.email}</span></p>
              <p className="text-xs text-slate-500">#{u.user_code} · {formatDate(u.created_at)} · {u.balance} kredi</p>
            </div>
            <div className="hidden gap-1.5 sm:flex">
              {u.role === "admin" && <Badge tone="brand">Admin</Badge>}
              {u.plan_slug === "premium" && <Badge tone="teal">Premium</Badge>}
              {!u.is_active && <Badge tone="red">Pasif</Badge>}
            </div>
            <ChevronRight className="size-4 text-slate-400" />
          </Link>
        ))}
      </Card>
    </>
  );
}
