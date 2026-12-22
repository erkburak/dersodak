import { sql } from "@/lib/db";
import { getRules, RULE_LABELS, type RuleKey } from "@/lib/gamification/rules";
import { LEAGUES } from "@/lib/gamification/league";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AdminPageHeader } from "../page-header";
import { updateBadges, updateGamificationRules } from "../actions";
import { BADGE_METRICS, categoryInfo, type BadgeMetric } from "@/lib/gamification/badges";

export const metadata = { title: "Oyunlaştırma" };

const GROUPS = ["Puanlar", "Günlük görevler", "Yarışmalar", "Ligler"] as const;

export default async function GamificationPage() {
  const [rules, leagues, [week], badges] = await Promise.all([
    getRules(),
    sql<{ league: string; cohorts: number; members: number }[]>`
      select c.league, count(distinct c.id)::int as cohorts, count(l.user_id)::int as members
      from league_cohorts c left join leaderboards l on l.cohort_id = c.id
      where c.week_start = lig_hafta(now()) group by c.league`,
    sql<{ points: number; users: number }[]>`
      select coalesce(sum(points), 0)::int as points, count(distinct user_id)::int as users
      from point_events where created_at >= lig_hafta_baslangic(lig_hafta(now()))`,
    sql<{ id: string; name: string; description: string; icon: string | null; criteria: Record<string, number>; points: number; category: string; is_active: boolean; is_secret: boolean; earned: number }[]>`
      select a.id, a.name, a.description, a.icon, a.criteria, a.points, a.category, a.is_active, a.is_secret,
        (select count(*)::int from user_achievements ua where ua.achievement_id = a.id) as earned
      from achievements a
      order by array_position(array['baslangic','quiz','kart','seri','sosyal','lig','gizli'], a.category), a.sort_order`,
  ]);
  const keys = Object.keys(RULE_LABELS) as RuleKey[];
  return (
    <>
      <AdminPageHeader
        title="Oyunlaştırma"
        description="Puan kuralları, günlük görevler ve haftalık ligler. Puanlar yalnızca sunucuda, öğrenme etkinliklerinden verilir; ödeme ve kredi puan kazandırmaz. Değişiklikler hemen geçerli olur."
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <Card>
          <ActionForm action={updateGamificationRules} className="divide-y divide-line">
            {GROUPS.map((g) => (
              <fieldset key={g} className="p-5">
                <legend className="mb-3 font-bold">{g}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {keys.filter((k) => RULE_LABELS[k].group === g).map((k) => (
                    <label key={k} className="block rounded-xl border border-line p-3">
                      <span className="block text-sm font-medium">{RULE_LABELS[k].label}</span>
                      {RULE_LABELS[k].hint && <span className="mt-0.5 block text-xs text-slate-500">{RULE_LABELS[k].hint}</span>}
                      <Input name={k} type="number" min={0} required defaultValue={rules[k]} className="mt-2" />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="flex justify-end p-5">
              <SubmitButton pendingText="Kaydediliyor">Kuralları kaydet</SubmitButton>
            </div>
          </ActionForm>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Bu haftanın ligleri" />
            <ul className="space-y-2 p-5 pt-3">
              {LEAGUES.map((l) => {
                const r = leagues.find((x) => x.league === l.key);
                return (
                  <li key={l.key} className="flex items-center justify-between text-sm">
                    <span><span aria-hidden>{l.emoji}</span> {l.name}</span>
                    <span className="text-slate-500">{r ? `${r.members} kişi · ${r.cohorts} grup` : "—"}</span>
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-line px-5 py-3 text-xs text-slate-500">Bu hafta {week.users} kullanıcı toplam {week.points} puan kazandı.</p>
          </Card>
          <Card className="p-5 text-xs leading-relaxed text-slate-600">
            <p className="font-bold text-ink">Nasıl işler?</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Hafta pazartesi 00:00'da (Türkiye saati) başlar.</li>
              <li>Kullanıcı haftanın ilk puanıyla ligindeki bir gruba katılır; grup dolunca yeni grup açılır.</li>
              <li>Hafta bitince grup kesinleşir: üst yüzde yükselir (en az puan şartıyla), alt yüzde ve hiç puan almayanlar düşer. Bronz'da düşme, Elmas'ta yükselme yoktur.</li>
              <li>Sıralamada görünmek istemeyenler “Gizli öğrenci” olarak gösterilir.</li>
            </ul>
          </Card>
        </div>
      </div>
      <Card className="mt-5">
        <CardHeader title="Rozetler" description="Rozetler ölçüte ulaşıldığında otomatik verilir. Rozet puanı kazanıldığı haftanın lig puanına eklenir. Pasif rozet yeni kullanıcılara verilmez; kazananlarda kalır." />
        <ActionForm action={updateBadges}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr className="border-b border-line">
                  <th className="px-5 py-2.5">Rozet</th>
                  <th className="px-3 py-2.5">Ölçüt</th>
                  <th className="px-3 py-2.5">Kazanan</th>
                  <th className="px-3 py-2.5">Puan</th>
                  <th className="px-5 py-2.5">Aktif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {badges.map((b) => (
                  <tr key={b.id}>
                    <td className="px-5 py-2.5">
                      <input type="hidden" name="id" value={b.id} />
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl" aria-hidden>{b.icon}</span>
                        <div>
                          <p className="font-semibold">{b.name}{b.is_secret && <span className="ml-1.5 text-xs font-medium text-brand-700">gizli</span>}</p>
                          <p className="text-xs text-slate-500">{categoryInfo(b.category).label}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {Object.entries(b.criteria).map(([k, v]) => `${BADGE_METRICS[k as BadgeMetric]?.label ?? k} ≥ ${v}`).join(", ")}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-600">{b.earned}</td>
                    <td className="px-3 py-2.5"><Input name={`puan_${b.id}`} type="number" min={0} max={1000} defaultValue={b.points} className="h-9 w-20" aria-label={`${b.name} puanı`} /></td>
                    <td className="px-5 py-2.5"><input type="checkbox" name={`aktif_${b.id}`} defaultChecked={b.is_active} className="size-4 accent-brand-600" aria-label={`${b.name} aktif`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end border-t border-line p-5">
            <SubmitButton pendingText="Kaydediliyor">Rozetleri kaydet</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
