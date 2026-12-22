import "server-only";
import { sql } from "../db";
import { getRules, type Db, type Rules } from "./rules";

export const LEAGUES = [
  { key: "bronz", name: "Bronz Lig", emoji: "🥉", tone: "from-orange-100 to-amber-50 text-orange-800", ring: "ring-orange-200" },
  { key: "gumus", name: "Gümüş Lig", emoji: "🥈", tone: "from-slate-200 to-slate-50 text-slate-700", ring: "ring-slate-300" },
  { key: "altin", name: "Altın Lig", emoji: "🥇", tone: "from-amber-200 to-yellow-50 text-amber-800", ring: "ring-amber-300" },
  { key: "elmas", name: "Elmas Lig", emoji: "💎", tone: "from-sky-200 to-cyan-50 text-sky-800", ring: "ring-sky-300" },
] as const;
export type LeagueKey = (typeof LEAGUES)[number]["key"];
export const leagueInfo = (k: string) => LEAGUES.find((l) => l.key === k) ?? LEAGUES[0];

const ORDER: LeagueKey[] = ["bronz", "gumus", "altin", "elmas"];
const up = (k: LeagueKey) => ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(k) + 1)];
const down = (k: LeagueKey) => ORDER[Math.max(0, ORDER.indexOf(k) - 1)];

/** Grubun yükselme ve düşme bölgeleri. Sıralama puana, eşitlikte gruba daha erken katılana göredir. */
export function zones(league: LeagueKey, size: number, rules: Rules) {
  const promote = league === "elmas" ? 0 : Math.max(1, Math.round((size * rules.lig_yukselme_yuzde) / 100));
  const demote = league === "bronz" || size < 5 ? 0 : Math.round((size * rules.lig_dusme_yuzde) / 100);
  return { promote, demote };
}

type Member = { user_id: string; points: number; joined: Date };

function decide(league: LeagueKey, members: Member[], rules: Rules) {
  const ranked = [...members].sort((a, b) => b.points - a.points || a.joined.getTime() - b.joined.getTime());
  const { promote, demote } = zones(league, ranked.length, rules);
  return ranked.map((m, i) => {
    let outcome: "yukseldi" | "dustu" | "kaldi" = "kaldi";
    if (i < promote && m.points >= rules.lig_yukselme_min_puan) outcome = "yukseldi";
    else if (league !== "bronz" && (m.points === 0 || (demote > 0 && i >= ranked.length - demote))) outcome = "dustu";
    return { ...m, rank: i + 1, outcome };
  });
}

/** Biten haftanın grubunu kesinleştirir: sıralama, puan ve yükselme/düşme sonucu bir kez yazılır. */
async function settleCohort(tx: Db, cohortId: string) {
  const [c] = await tx<{ league: LeagueKey; week_start: string; settled: boolean; ended: boolean }[]>`
    select league, week_start::text, settled_at is not null as settled, week_start < lig_hafta(now()) as ended
    from league_cohorts where id = ${cohortId} for update`;
  if (!c || c.settled || !c.ended) return;
  const rules = await getRules(tx);
  const members = await tx<Member[]>`
    select l.user_id, l.created_at as joined, coalesce((
      select sum(e.points) from point_events e where e.user_id = l.user_id
        and e.created_at >= lig_hafta_baslangic(${c.week_start}::date) and e.created_at < lig_hafta_baslangic(${c.week_start}::date + 7)
    ), 0)::int as points
    from leaderboards l where l.cohort_id = ${cohortId}`;
  for (const m of decide(c.league, members, rules)) {
    await tx`update leaderboards set points = ${m.points}, rank = ${m.rank}, outcome = ${m.outcome} where cohort_id = ${cohortId} and user_id = ${m.user_id}`;
  }
  await tx`update league_cohorts set settled_at = now() where id = ${cohortId}`;
}

/** Kullanıcının bu hafta oynayacağı lig: önceki haftanın sonucu kesinleştirilip uygulanır. */
async function leagueForThisWeek(tx: Db, userId: string): Promise<LeagueKey> {
  const [last] = await tx<{ cohort_id: string | null; league: LeagueKey; outcome: string | null }[]>`
    select cohort_id, league, outcome from leaderboards
    where user_id = ${userId} and period_type = 'haftalik' and period_start < lig_hafta(now())
    order by period_start desc limit 1`;
  if (!last) return "bronz";
  let outcome = last.outcome;
  if (!outcome && last.cohort_id) {
    await settleCohort(tx, last.cohort_id);
    [{ outcome }] = await tx<{ outcome: string | null }[]>`select outcome from leaderboards where cohort_id = ${last.cohort_id} and user_id = ${userId}`;
  }
  return outcome === "yukseldi" ? up(last.league) : outcome === "dustu" ? down(last.league) : last.league;
}

/**
 * Bu hafta puan kazanan kullanıcıyı ligindeki dolu olmayan bir gruba yerleştirir (yoksa yeni grup açar).
 * Lige katılım ilk puanla olur; böylece gruplar etkin öğrencilerden oluşur.
 */
export async function ensureMembership(tx: Db, userId: string) {
  const [exists] = await tx`select 1 from leaderboards where user_id = ${userId} and period_type = 'haftalik' and period_start = lig_hafta(now())`;
  if (exists) return;
  const league = await leagueForThisWeek(tx, userId);
  // Aynı ligde eş zamanlı katılımlar aynı grubu aşırı doldurmasın.
  await tx`select pg_advisory_xact_lock(hashtext('lig:' || lig_hafta(now())::text || ':' || ${league}))`;
  const rules = await getRules(tx);
  let [cohort] = await tx<{ id: string }[]>`
    select c.id from league_cohorts c
    where c.week_start = lig_hafta(now()) and c.league = ${league}
      and (select count(*) from leaderboards l where l.cohort_id = c.id) < ${rules.lig_grup_boyutu}
    order by c.created_at limit 1`;
  if (!cohort) [cohort] = await tx<{ id: string }[]>`insert into league_cohorts (week_start, league) values (lig_hafta(now()), ${league}) returning id`;
  await tx`
    insert into leaderboards (period_type, period_start, league, user_id, cohort_id)
    values ('haftalik', lig_hafta(now()), ${league}, ${userId}, ${cohort.id})
    on conflict (period_type, period_start, user_id) do nothing`;
}

export type Standing = { user_id: string; name: string; points: number; rank: number; me: boolean };

export type LeagueView = {
  league: LeagueKey;
  joined: boolean;
  standings: Standing[];
  myRank: number | null;
  myPoints: number;
  promote: number;
  demote: number;
  minPromote: number;
  daysLeft: number;
  hoursLeft: number;
  lastResult: { league: LeagueKey; outcome: "yukseldi" | "dustu" | "kaldi"; rank: number | null; points: number; newLeague: LeagueKey } | null;
};

/** Lig ekranı için: bu haftanın grubu (canlı puanlarla), bölgeler ve görülmemiş geçen hafta sonucu. */
export async function getLeagueView(userId: string, opts: { markSeen?: boolean } = {}): Promise<LeagueView> {
  const rules = await getRules();
  // Geçen haftanın grubu henüz kesinleşmediyse şimdi kesinleştir (pazartesi sonuç görünsün).
  const league = await sql.begin((tx) => leagueForThisWeek(tx, userId));

  const [last] = await sql<{ league: LeagueKey; outcome: "yukseldi" | "dustu" | "kaldi"; rank: number | null; points: number; period_start: string }[]>`
    select league, outcome, rank, points, period_start::text from leaderboards
    where user_id = ${userId} and period_type = 'haftalik' and period_start < lig_hafta(now()) and outcome is not null and seen_at is null
    order by period_start desc limit 1`;
  if (last && opts.markSeen) {
    await sql`update leaderboards set seen_at = now() where user_id = ${userId} and period_type = 'haftalik' and period_start = ${last.period_start}::date`;
  }

  let [mine] = await sql<{ cohort_id: string; league: LeagueKey }[]>`
    select cohort_id, league from leaderboards where user_id = ${userId} and period_type = 'haftalik' and period_start = lig_hafta(now())`;
  if (!mine) {
    // Bu hafta puanı olup henüz gruba yerleşmemişse (ör. lig sisteminden önce kazanılan puan) şimdi yerleştir.
    const [has] = await sql`select 1 from point_events where user_id = ${userId} and created_at >= lig_hafta_baslangic(lig_hafta(now())) limit 1`;
    if (has) {
      await sql.begin((tx) => ensureMembership(tx, userId));
      [mine] = await sql<{ cohort_id: string; league: LeagueKey }[]>`
        select cohort_id, league from leaderboards where user_id = ${userId} and period_type = 'haftalik' and period_start = lig_hafta(now())`;
    }
  }
  const [time] = await sql<{ secs: number }[]>`select extract(epoch from lig_hafta_baslangic(lig_hafta(now()) + 7) - now())::int as secs`;
  const secs = Math.max(0, time.secs);

  let standings: Standing[] = [];
  if (mine?.cohort_id) {
    const rows = await sql<{ user_id: string; display_name: string | null; user_code: string; visible: boolean; points: number; joined: Date }[]>`
      select l.user_id, p.display_name, p.user_code, coalesce(pr.show_in_leaderboards, true) as visible, l.created_at as joined,
        coalesce((select sum(e.points) from point_events e where e.user_id = l.user_id and e.created_at >= lig_hafta_baslangic(lig_hafta(now()))), 0)::int as points
      from leaderboards l join profiles p on p.id = l.user_id left join user_preferences pr on pr.user_id = l.user_id
      where l.cohort_id = ${mine.cohort_id}`;
    standings = rows
      .sort((a, b) => b.points - a.points || a.joined.getTime() - b.joined.getTime())
      .map((r, i) => ({
        user_id: r.user_id,
        me: r.user_id === userId,
        // Sıralamada görünmek istemeyenler adsız gösterilir.
        name: r.user_id === userId ? (r.display_name ?? "Sen") : r.visible ? (r.display_name ?? `#${r.user_code}`) : "Gizli öğrenci",
        points: r.points,
        rank: i + 1,
      }));
  }
  const meRow = standings.find((s) => s.me);
  const z = zones(mine?.league ?? league, Math.max(standings.length, 1), rules);
  return {
    league: mine?.league ?? league,
    joined: !!mine,
    standings,
    myRank: meRow?.rank ?? null,
    myPoints: meRow?.points ?? 0,
    promote: z.promote,
    demote: z.demote,
    minPromote: rules.lig_yukselme_min_puan,
    daysLeft: Math.floor(secs / 86400),
    hoursLeft: Math.floor((secs % 86400) / 3600),
    lastResult: last
      ? { league: last.league, outcome: last.outcome, rank: last.rank, points: last.points, newLeague: last.outcome === "yukseldi" ? up(last.league) : last.outcome === "dustu" ? down(last.league) : last.league }
      : null,
  };
}
