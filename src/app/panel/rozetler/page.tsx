import Link from "next/link";
import { Sparkles } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import {
  BADGE_CATEGORIES,
  badgeProgress,
  checkBadges,
  progressText,
  listBadges,
  loadMetrics,
  markBadgesSeen,
  unseenBadges,
  type BadgeCategory,
} from "@/lib/gamification/badges";
import { Card } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/badge";
import { BadgeMedal } from "@/components/badge-medal";
import { Celebrate } from "@/components/celebrate";

export const metadata = { title: "Rozetlerim" };

export default async function BadgesPage() {
  const profile = await requireProfile();
  await checkBadges(profile.id).catch((e) => console.error("Rozet kontrolü", e));
  const [badges, metrics, fresh] = await Promise.all([listBadges(profile.id), loadMetrics(profile.id), unseenBadges(profile.id)]);
  if (fresh.length) await markBadgesSeen(profile.id);
  const freshSlugs = new Set(fresh.map((b) => b.slug));

  const earned = badges.filter((b) => b.earned_at);
  const totalPoints = earned.reduce((s, b) => s + b.points, 0);
  const next = badges
    .filter((b) => !b.earned_at && !b.is_secret)
    .map((b) => ({ b, p: badgeProgress(b, metrics) }))
    .filter((x) => x.p.ratio > 0)
    .sort((a, b) => b.p.ratio - a.p.ratio)[0];

  const groups = (Object.keys(BADGE_CATEGORIES) as BadgeCategory[])
    .map((key) => ({ key, info: BADGE_CATEGORIES[key], items: badges.filter((b) => b.category === key) }))
    .filter((g) => g.items.length);

  return (
    <div className="space-y-6">
      {fresh.length > 0 && <Celebrate id={`rozet-${fresh.map((b) => b.slug).join("-")}-${profile.id}`} />}

      <section className="relative overflow-hidden rounded-3xl border border-line bg-white p-6 shadow-soft sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full bg-amber-200/40 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-20 left-10 size-56 rounded-full bg-violet-200/40 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-6">
          <div className="flex size-20 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 to-orange-400 text-4xl shadow-md" aria-hidden>🏅</div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-extrabold tracking-tight">Rozetlerim</h1>
            <p className="mt-1 text-slate-600">
              {earned.length ? `${badges.length} rozetten ${earned.length} tanesini topladın.` : "Çalıştıkça rozet kazanırsın. İlki çok yakın!"}
              {totalPoints > 0 && <> Rozetlerden <b className="text-ink">{totalPoints} lig puanı</b> kazandın.</>}
            </p>
            <div className="mt-3 max-w-md"><ProgressBar value={badges.length ? (earned.length / badges.length) * 100 : 0} tone="amber" /></div>
          </div>
        </div>
        {fresh.length > 0 && (
          <div className="relative mt-5 flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            <Sparkles className="size-4" /> Yeni: {fresh.map((b) => `${b.icon ?? "🏅"} ${b.name}`).join(", ")}
          </div>
        )}
        {next && (
          <div className="relative mt-5 flex items-center gap-4 rounded-2xl border border-line bg-slate-50/70 p-4">
            <BadgeMedal icon={next.b.icon} category={next.b.category} earned={false} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Sıradaki: {next.b.name}</p>
              <p className="text-xs text-slate-500">{next.b.description} · {progressText(next.p.metric, next.p.current, next.p.target)}</p>
              <div className="mt-2"><ProgressBar value={next.p.ratio * 100} /></div>
            </div>
          </div>
        )}
      </section>

      {groups.map((g) => (
        <section key={g.key}>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold tracking-tight">
            {g.info.label}
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${g.info.soft}`}>{g.items.filter((b) => b.earned_at).length}/{g.items.length}</span>
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {g.items.map((b) => {
              const has = !!b.earned_at;
              const hidden = b.is_secret && !has;
              const p = badgeProgress(b, metrics);
              return (
                <Card key={b.id} className={`flex flex-col items-center p-4 text-center transition ${has ? "" : "bg-slate-50/60"} ${freshSlugs.has(b.slug) ? "ring-2 ring-amber-300" : ""}`}>
                  <BadgeMedal icon={b.icon} category={b.category} earned={has} secret={b.is_secret} />
                  <p className={`mt-3 text-sm font-bold leading-tight ${has ? "text-ink" : "text-slate-500"}`}>{hidden ? "Gizli rozet" : b.name}</p>
                  <p className="mt-1 text-xs leading-snug text-slate-500">{hidden ? "Nasıl kazanılacağını sen keşfet." : b.description}</p>
                  <div className="mt-auto w-full pt-3">
                    {has ? (
                      <p className="text-[11px] font-semibold text-emerald-700">✓ {formatDate(b.earned_at!)}{b.points ? ` · +${b.points} puan` : ""}</p>
                    ) : hidden ? (
                      <p className="text-[11px] font-semibold text-slate-400">{b.points ? `+${b.points} puan` : ""}</p>
                    ) : (
                      <>
                        <ProgressBar value={p.ratio * 100} />
                        <p className="mt-1.5 text-[11px] font-semibold text-slate-500">
                          {progressText(p.metric, p.current, p.target)}{b.points ? ` · +${b.points} puan` : ""}
                        </p>
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}

      <p className="text-center text-xs text-slate-500">
        Rozet puanları <Link href="/panel/lig" className="font-semibold text-brand-700 hover:underline">haftalık ligine</Link> eklenir. Ödeme veya kredi rozet kazandırmaz.
      </p>
    </div>
  );
}
