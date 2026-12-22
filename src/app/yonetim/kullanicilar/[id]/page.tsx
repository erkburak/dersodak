import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { TASKS, type TaskKey } from "@/lib/ai/tasks";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AdminPageHeader, Stat } from "../../page-header";
import { adjustUserCredits, setUserStatus } from "../../actions";

const KIND_LABEL: Record<string, string> = { kayit_bonusu: "Hoş geldin", harcama: "Harcama", iade: "İade", admin: "Yönetici", abonelik: "Abonelik", paket: "Paket" };

function StatusButton({ userId, field, value, children, variant = "secondary" }: { userId: string; field: string; value: string; children: React.ReactNode; variant?: "secondary" | "danger" | "soft" }) {
  return (
    <ActionForm action={setUserStatus} inlineMessage>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={value} />
      <SubmitButton size="sm" variant={variant}>{children}</SubmitButton>
    </ActionForm>
  );
}

export default async function UserDetail({ params }: PageProps<"/yonetim/kullanicilar/[id]">) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const [u] = await sql<{ id: string; display_name: string | null; email: string; user_code: string; role: string; is_active: boolean; plan_slug: string; balance: number; created_at: Date; last_sign_in_at: Date | null; daily_goal_minutes: number | null }[]>`
    select p.id, p.display_name, u.email, p.user_code, p.role, p.is_active, p.plan_slug, coalesce(w.balance,0) as balance, p.created_at, u.last_sign_in_at, p.daily_goal_minutes
    from profiles p join auth.users u on u.id = p.id left join credit_wallets w on w.user_id = p.id where p.id = ${id}`;
  if (!u) notFound();
  const [c] = await sql<{ docs: number; quizzes: number; cards: number; messages: number; cost: number }[]>`
    select (select count(*) from documents where user_id = ${id})::int as docs,
           (select count(*) from quizzes where user_id = ${id})::int as quizzes,
           (select count(*) from flashcards where user_id = ${id})::int as cards,
           (select count(*) from ai_messages where user_id = ${id} and role = 'user')::int as messages,
           (select coalesce(sum(estimated_cost_usd),0) from ai_usage_logs where user_id = ${id})::float as cost`;
  const txs = await sql<{ id: number; amount: number; balance_after: number; kind: string; task: string | null; description: string | null; created_at: Date }[]>`
    select id, amount, balance_after, kind, task, description, created_at from credit_transactions where user_id = ${id} order by id desc limit 30`;
  const usage = await sql<{ task: string; n: number; failed: number }[]>`
    select task, count(*)::int as n, count(*) filter (where not success)::int as failed from ai_usage_logs where user_id = ${id} group by task order by n desc`;

  return (
    <>
      <Link href="/yonetim/kullanicilar" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink">
        <ArrowLeft className="size-4" /> Kullanıcılar
      </Link>
      <AdminPageHeader
        title={u.display_name ?? "İsimsiz kullanıcı"}
        description={`${u.email} · #${u.user_code} · Kayıt: ${formatDate(u.created_at)}${u.last_sign_in_at ? ` · Son giriş: ${formatDate(u.last_sign_in_at, true)}` : ""}`}
        action={
          <div className="flex gap-1.5">
            {u.role === "admin" && <Badge tone="brand">Admin</Badge>}
            <Badge tone={u.plan_slug === "premium" ? "teal" : "slate"}>{u.plan_slug === "premium" ? "Premium" : "Ücretsiz"}</Badge>
            <Badge tone={u.is_active ? "green" : "red"}>{u.is_active ? "Aktif" : "Pasif"}</Badge>
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Kredi" value={u.balance} />
        <Stat label="Belge" value={c.docs} />
        <Stat label="Quiz" value={c.quizzes} />
        <Stat label="Kart" value={c.cards} />
        <Stat label="AI maliyeti" value={`$${c.cost.toFixed(4)}`} hint={`${c.messages} öğretmen mesajı`} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-bold">Kredi ekle / çıkar</h2>
          <ActionForm action={adjustUserCredits} resetOnSuccess className="mt-3 grid gap-3 sm:grid-cols-[120px_1fr_auto] sm:items-end">
            <input type="hidden" name="userId" value={u.id} />
            <div>
              <Label htmlFor="amount">Miktar</Label>
              <Input id="amount" name="amount" type="number" placeholder="+50 / -10" required />
            </div>
            <div>
              <Label htmlFor="desc">Açıklama</Label>
              <Input id="desc" name="desc" placeholder="Ör. Destek talebi telafisi" required minLength={3} />
            </div>
            <SubmitButton>Uygula</SubmitButton>
          </ActionForm>
          <h2 className="mt-6 font-bold">Hesap</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusButton userId={u.id} field="active" value={u.is_active ? "false" : "true"} variant={u.is_active ? "danger" : "soft"}>
              {u.is_active ? "Hesabı pasif yap" : "Hesabı aktif et"}
            </StatusButton>
            <StatusButton userId={u.id} field="plan" value={u.plan_slug === "premium" ? "ucretsiz" : "premium"}>
              {u.plan_slug === "premium" ? "Ücretsiz plana al" : "Premium yap"}
            </StatusButton>
            <StatusButton userId={u.id} field="role" value={u.role === "admin" ? "user" : "admin"}>
              {u.role === "admin" ? "Admin yetkisini kaldır" : "Admin yap"}
            </StatusButton>
          </div>
        </Card>
        <Card>
          <CardHeader title="AI kullanım geçmişi" />
          <ul className="divide-y divide-line p-2 text-sm">
            {usage.length === 0 && <li className="px-3 py-4 text-slate-400">Kayıt yok.</li>}
            {usage.map((r) => (
              <li key={r.task} className="flex justify-between px-3 py-2">
                <span>{TASKS[r.task as TaskKey] ?? r.task}</span>
                <span className="tabular-nums text-slate-600">{r.n} çağrı{r.failed ? ` · ${r.failed} hata` : ""}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Kredi hareketleri" />
        <div className="relative overflow-x-auto p-2">
          <table className="w-full text-sm">
            <thead className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr><th className="px-3 py-2">Tarih</th><th className="px-3 py-2">Tür</th><th className="px-3 py-2">Açıklama</th><th className="px-3 py-2 text-right">Miktar</th><th className="px-3 py-2 text-right">Bakiye</th></tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {txs.map((t) => (
                <tr key={t.id}>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-500">{formatDate(t.created_at, true)}</td>
                  <td className="px-3 py-2">{KIND_LABEL[t.kind] ?? t.kind}</td>
                  <td className="px-3 py-2">{t.description ?? (t.task ? TASKS[t.task as TaskKey] : "")}</td>
                  <td className={`px-3 py-2 text-right font-semibold ${t.amount < 0 ? "text-red-600" : "text-emerald-600"}`}>{t.amount > 0 ? "+" : ""}{t.amount}</td>
                  <td className="px-3 py-2 text-right">{t.balance_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
