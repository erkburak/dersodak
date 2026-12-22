import Link from "next/link";
import { Coins, Download, LogOut, PencilLine, ShieldAlert, Target } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getBalance } from "@/lib/credits";
import { formatDate } from "@/lib/format";
import { signOut } from "@/app/(auth)/actions";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteAccount, updatePrivacy, updateProfile } from "./actions";

export const metadata = { title: "Profilim" };

const KIND: Record<string, string> = { kayit_bonusu: "Kayıt hediyesi", harcama: "Kullanım", iade: "İade", admin: "Düzenleme", abonelik: "Abonelik", paket: "Kredi paketi" };
const GOALS = [15, 30, 60, 120, 180];

export default async function ProfilePage() {
  const profile = await requireProfile();
  const [balance, targets, [prefs], txs, rules, [plan]] = await Promise.all([
    getBalance(profile.id),
    sql<{ name: string }[]>`select e.name from user_exam_targets t join exams e on e.id = t.exam_id where t.user_id = ${profile.id} order by e.sort_order`,
    sql<{ profile_visibility: string; allow_friend_requests: boolean; show_in_leaderboards: boolean; email_notifications: boolean }[]>`
      select profile_visibility, allow_friend_requests, show_in_leaderboards, email_notifications from user_preferences where user_id = ${profile.id}`,
    sql<{ id: number; amount: number; balance_after: number; kind: string; description: string | null; created_at: Date }[]>`
      select id::int, amount, balance_after, kind, description, created_at from credit_transactions where user_id = ${profile.id} order by id desc limit 30`,
    sql<{ task: string; label: string; cost: number }[]>`select task, label, cost from credit_rules where is_active order by cost, label`,
    sql<{ name: string; description: string | null }[]>`select name, description from subscription_plans where slug = ${profile.plan_slug}`,
  ]);
  const goal = profile.daily_goal_minutes ?? 30;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Profilim</h1>
          <p className="mt-1 text-sm text-slate-500">{profile.email} · Kullanıcı kodun <b className="font-mono text-ink">#{profile.user_code}</b></p>
        </div>
        <form action={signOut}><SubmitButton variant="secondary" size="sm"><LogOut className="size-4" /> Çıkış yap</SubmitButton></form>
      </div>

      <Card>
        <CardHeader title="Kişisel bilgiler" description="Sana nasıl hitap edeceğimizi ve günlük hedefini buradan değiştirebilirsin." />
        <ActionForm action={updateProfile} className="grid gap-4 p-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="display_name">Hitap adın</Label>
            <Input id="display_name" name="display_name" defaultValue={profile.display_name ?? ""} required minLength={2} maxLength={40} />
          </div>
          <div>
            <Label htmlFor="username">Kullanıcı adı</Label>
            <Input id="username" name="username" defaultValue={profile.username ?? ""} maxLength={24} placeholder="ornek.kullanici" />
          </div>
          <div>
            <Label htmlFor="daily_goal_minutes">Günlük çalışma hedefi</Label>
            <Select id="daily_goal_minutes" name="daily_goal_minutes" defaultValue={String(goal)}>
              {[...new Set([...GOALS, goal])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m < 60 ? `${m} dakika` : m === 180 ? "3 saat veya üzeri" : `${m / 60} saat`}</option>)}
            </Select>
          </div>
          <div className="flex items-end justify-end"><SubmitButton pendingText="Kaydediliyor">Kaydet</SubmitButton></div>
        </ActionForm>
      </Card>

      <Card>
        <CardHeader title="Sınav hedeflerim" action={<ButtonLink href="/hosgeldin?duzenle=1" variant="ghost" size="sm"><PencilLine className="size-4" /> Düzenle</ButtonLink>} />
        <div className="flex flex-wrap gap-2 p-5 pt-3">
          {targets.length ? targets.map((t) => <Badge key={t.name} tone="brand"><Target className="size-3" /> {t.name}</Badge>) : <p className="text-sm text-slate-500">Henüz hedef seçmedin.</p>}
        </div>
      </Card>

      <Card id="krediler" className="scroll-mt-20">
        <CardHeader title="Kredilerim" description={`Planın: ${plan?.name ?? "Ücretsiz"}`} />
        <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr]">
          <div className="flex items-center gap-3 rounded-2xl bg-amber-50 px-5 py-4">
            <Coins className="size-8 text-amber-500" />
            <div><p className="text-3xl font-extrabold tabular-nums">{balance}</p><p className="text-xs font-semibold text-amber-800">kredi</p></div>
          </div>
          <div className="text-sm text-slate-600">
            <p>Krediler yapay zekâ işlemlerinde kullanılır. Başarısız olan işlemlerin kredisi otomatik olarak iade edilir.</p>
            <p className="mt-2 text-slate-500">Premium plan ve kredi paketleri yakında; ödeme altyapısı henüz açık değil.</p>
          </div>
        </div>
        <div className="border-t border-line p-5">
          <p className="mb-2 text-sm font-bold">İşlem başına kredi</p>
          <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {rules.map((r) => <div key={r.task} className="flex justify-between border-b border-dashed border-line py-1"><span className="text-slate-600">{r.label}</span><span className="font-semibold tabular-nums">{r.cost}</span></div>)}
          </div>
        </div>
        <div className="border-t border-line p-5">
          <p className="mb-2 text-sm font-bold">Son hareketler</p>
          {txs.length === 0 ? <p className="text-sm text-slate-500">Henüz hareket yok.</p> : (
            <ul className="divide-y divide-line text-sm">
              {txs.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2">
                  <span className={`w-14 text-right font-bold tabular-nums ${t.amount >= 0 ? "text-emerald-600" : "text-slate-700"}`}>{t.amount > 0 ? `+${t.amount}` : t.amount}</span>
                  <span className="min-w-0 flex-1 truncate">{t.description ?? KIND[t.kind] ?? t.kind}</span>
                  <span className="hidden text-xs text-slate-400 sm:block">{formatDate(t.created_at, true)}</span>
                  <span className="w-12 text-right text-xs tabular-nums text-slate-400">{t.balance_after}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Gizlilik" description="Sosyal özellikler (arkadaşlar, yarışmalar, ligler) açıldığında bu tercihler uygulanır." />
        <ActionForm action={updatePrivacy} className="space-y-4 p-5">
          <div className="max-w-xs">
            <Label htmlFor="profile_visibility">Profilimi kimler görebilir?</Label>
            <Select id="profile_visibility" name="profile_visibility" defaultValue={prefs?.profile_visibility ?? "arkadaslar"}>
              <option value="herkes">Herkes</option>
              <option value="arkadaslar">Yalnızca arkadaşlarım</option>
              <option value="gizli">Hiç kimse</option>
            </Select>
          </div>
          {([
            ["allow_friend_requests", "Arkadaşlık isteği alabileyim", prefs?.allow_friend_requests ?? true],
            ["show_in_leaderboards", "Liderlik tablolarında görüneyim", prefs?.show_in_leaderboards ?? true],
            ["email_notifications", "E-posta bildirimleri almak istiyorum", prefs?.email_notifications ?? true],
          ] as const).map(([name, label, checked]) => (
            <label key={name} className="flex items-center gap-3 text-sm font-medium"><input type="checkbox" name={name} defaultChecked={checked} className="size-4 accent-brand-600" /> {label}</label>
          ))}
          <SubmitButton size="sm" pendingText="Kaydediliyor">Tercihleri kaydet</SubmitButton>
        </ActionForm>
      </Card>

      <Card>
        <CardHeader title="Verilerim" description="KVKK kapsamındaki haklarını buradan kullanabilirsin." />
        <div className="space-y-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">Tüm notlarını, kartlarını, quizlerini ve sohbetlerini JSON dosyası olarak indir.</p>
            <a href="/panel/profil/disa-aktar" className={buttonClass({ variant: "secondary", size: "sm" })} download><Download className="size-4" /> Verilerimi indir</a>
          </div>
          <details className="rounded-2xl border border-red-200 bg-red-50/40 p-4">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-red-700"><ShieldAlert className="size-4" /> Hesabımı sil</summary>
            <p className="mt-3 text-sm text-slate-700">Hesabın, yüklediğin tüm dosyalar ve oluşturduğun tüm materyaller <b>kalıcı olarak</b> silinir. Bu işlem geri alınamaz.</p>
            <ActionForm action={deleteAccount} className="mt-3 flex flex-wrap items-end gap-2">
              <div>
                <Label htmlFor="onay" className="text-xs">Onaylamak için <b>SİL</b> yaz</Label>
                <Input id="onay" name="onay" autoComplete="off" className="h-9 w-40" required />
              </div>
              <SubmitButton variant="danger" size="sm" pendingText="Siliniyor">Hesabımı kalıcı olarak sil</SubmitButton>
            </ActionForm>
          </details>
          <p className="text-xs text-slate-400">Ayrıntılar için <Link href="/kvkk" className="underline">KVKK aydınlatma metni</Link> ve <Link href="/gizlilik" className="underline">gizlilik politikası</Link>.</p>
        </div>
      </Card>
    </div>
  );
}
