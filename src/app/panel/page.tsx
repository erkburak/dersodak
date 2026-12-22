import Link from "next/link";
import {
  AudioLines, Camera, Check, ChevronRight, FileText, GraduationCap, Layers, ListChecks, MonitorPlay, Sparkles, Swords, Upload, Users,
} from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getDashboardStats } from "@/lib/stats";
import { formatDate, formatMinutes } from "@/lib/format";
import { checkDailyBonuses, getDailyQuests } from "@/lib/gamification/points";
import { getLeagueView, leagueInfo } from "@/lib/gamification/league";
import { settleExpired } from "@/lib/social/challenges";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge, ProgressBar } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Celebrate } from "@/components/celebrate";
import { BadgeMedal } from "@/components/badge-medal";
import { badgeProgress, progressText, listBadges, loadMetrics, unseenBadges } from "@/lib/gamification/badges";

const TZ = "Europe/Istanbul";
const WEEK_DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

/** Günlük hedef halkası (sunucuda çizilir). */
function GoalRing({ value, goal }: { value: number; goal: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, value / Math.max(goal, 1));
  const done = pct >= 1;
  return (
    <div className="relative size-36 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" stroke="#eef2f7" strokeWidth="12" />
        <circle
          cx="60" cy="60" r={r} fill="none" strokeWidth="12" strokeLinecap="round"
          stroke={done ? "#10b981" : "url(#halka)"} strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="ring-progress"
        />
        <defs>
          <linearGradient id="halka" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f59e0b" /><stop offset="1" stopColor="#f97316" /></linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {done ? <span className="text-3xl" aria-hidden>🎉</span> : <span className="text-2xl font-extrabold tabular-nums">{value}<span className="text-sm font-semibold text-slate-400">/{goal}</span></span>}
        <span className="text-[11px] font-semibold text-slate-500">{done ? "Hedef tamam!" : "dakika"}</span>
      </div>
    </div>
  );
}

function Chip({ children, href, className = "" }: { children: React.ReactNode; href?: string; className?: string }) {
  const cls = `inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold ${className}`;
  return href ? <Link href={href} className={`${cls} transition hover:-translate-y-0.5`}>{children}</Link> : <span className={cls}>{children}</span>;
}

export default async function Dashboard({ searchParams }: PageProps<"/panel">) {
  const profile = await requireProfile();
  const sp = await searchParams;
  await Promise.all([
    settleExpired(profile.id),
    checkDailyBonuses(profile.id).catch((e) => console.error("Günlük bonus", e)),
  ]);
  const [stats, daily, league, docs, [{ quizzes }], [social], weekDays, badges, metrics, freshBadges] = await Promise.all([
    getDashboardStats(profile.id),
    getDailyQuests(profile.id),
    getLeagueView(profile.id),
    sql<{ id: string; title: string; status: string; page_count: number | null; created_at: Date; source_type: string }[]>`
      select id, title, status, page_count, created_at, source_type from documents where user_id = ${profile.id} order by created_at desc limit 4`,
    sql<{ quizzes: number }[]>`select count(*)::int as quizzes from quizzes where user_id = ${profile.id} and challenge_id is null`,
    sql<{ friends: number; invites: number; my_turn: number; requests: number }[]>`
      select
        (select count(*)::int from friendships where user_id = ${profile.id}) as friends,
        (select count(*)::int from challenge_participants p join challenges c on c.id = p.challenge_id where p.user_id = ${profile.id} and p.status = 'davetli' and c.status = 'bekliyor') as invites,
        (select count(*)::int from challenge_participants p join challenges c on c.id = p.challenge_id where p.user_id = ${profile.id} and p.status = 'kabul' and c.status in ('bekliyor','aktif')) as my_turn,
        (select count(*)::int from friendship_requests where to_user = ${profile.id} and status = 'beklemede') as requests`,
    sql<{ d: string; minutes: number; active: boolean }[]>`
      select g::date::text as d,
        coalesce((select sum(duration_seconds) from study_sessions s where s.user_id = ${profile.id} and (s.started_at at time zone ${TZ})::date = g::date), 0)::int / 60 as minutes,
        exists (select 1 from study_sessions s where s.user_id = ${profile.id} and (s.started_at at time zone ${TZ})::date = g::date)
          or exists (select 1 from flashcard_reviews r where r.user_id = ${profile.id} and (r.reviewed_at at time zone ${TZ})::date = g::date) as active
      from generate_series(lig_hafta(now()), lig_hafta(now()) + 6, interval '1 day') g order by g`,
    listBadges(profile.id),
    loadMetrics(profile.id),
    unseenBadges(profile.id),
  ]);
  const earnedBadges = badges.filter((b) => b.earned_at).sort((a, b) => +b.earned_at! - +a.earned_at!);
  const nextBadge = badges
    .filter((b) => !b.earned_at && !b.is_secret)
    .map((b) => ({ b, p: badgeProgress(b, metrics) }))
    .sort((a, b) => b.p.ratio - a.p.ratio)[0];

  const goal = profile.daily_goal_minutes ?? 30;
  const goalDone = stats.todayMinutes >= goal;
  const name = profile.display_name ?? "";
  const hour = Number(new Date().toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hour12: false }));
  const [greet, greetEmoji] = hour < 6 ? ["İyi geceler", "🌙"] : hour < 12 ? ["Günaydın", "☀️"] : hour < 18 ? ["Merhaba", "👋"] : ["İyi akşamlar", "🌆"];
  const todayLabel = new Date().toLocaleDateString("tr-TR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
  const studiedToday = weekDays.find((d) => d.d === daily.today)?.active ?? false;

  const motto = goalDone
    ? "Bugünkü hedefini tamamladın, harikasın! Serin güvende. 🎉"
    : stats.todayMinutes > 0 || studiedToday
      ? `Güzel gidiyorsun! Hedefe ${goal - stats.todayMinutes} dakika kaldı. 💪`
      : stats.streak > 0 && !studiedToday
        ? `${stats.streak} günlük serin seni bekliyor. Bugün de küçük bir adım at, seri bozulmasın!`
        : "Bugün yeni bir seri başlatmaya ne dersin? 15 dakika bile fark yaratır.";

  const info = leagueInfo(league.league);
  const meIdx = league.standings.findIndex((s) => s.me);
  let leagueMsg: string;
  if (!league.joined) leagueMsg = `İlk puanını kazan, ${info.name}'e katıl!`;
  else if (league.league !== "elmas" && league.myRank != null && league.myRank <= league.promote)
    leagueMsg = league.myPoints >= league.minPromote ? "Yükselme bölgesindesin! 🚀" : `Yükselmek için ${league.minPromote - league.myPoints} puan daha topla.`;
  else if (league.demote > 0 && league.myRank != null && league.myRank > league.standings.length - league.demote) leagueMsg = "Düşme bölgesindesin; biraz puan toplayalım! ⚠️";
  else if (league.league !== "elmas" && league.promote > 0 && league.standings[league.promote - 1]) {
    const need = league.standings[league.promote - 1].points - league.myPoints + 1;
    leagueMsg = `Yükselme bölgesine ${Math.max(need, league.minPromote - league.myPoints, 1)} puan kaldı.`;
  } else leagueMsg = "Zirvedesin, yerini koru! 💎";

  type Tip = { text: string; href: string; icon: React.ReactNode };
  const tips: Tip[] = [];
  if (!docs.length) tips.push({ text: "Defterinin fotoğrafını çek, ilk sorularını hazırlayalım", href: "/panel/dosyalar/yukle", icon: <Camera className="size-4" /> });
  if (stats.cardsDue > 0) tips.push({ text: `${Math.min(stats.cardsDue, 20)} bilgi kartın tekrar bekliyor`, href: "/panel/kartlar/tekrar", icon: <Layers className="size-4" /> });
  for (const w of stats.weak.slice(0, 2)) tips.push({ text: `"${w.topic}" konusunu AI öğretmenle tekrar et (%${Math.round((w.correct_count / w.total_count) * 100)} başarı)`, href: `/panel/ogretmen?konu=${encodeURIComponent(w.topic)}`, icon: <GraduationCap className="size-4" /> });
  if (docs.length && !quizzes && docs[0].status === "hazir") tips.push({ text: `"${docs[0].title}" kaynağından quiz çöz`, href: `/panel/dosyalar/${docs[0].id}#olustur`, icon: <ListChecks className="size-4" /> });
  if (social.invites) tips.push({ text: `${social.invites} yarışma davetin var`, href: "/panel/yarismalar", icon: <Swords className="size-4" /> });
  if (!social.friends) tips.push({ text: "Bir arkadaşını ekle ve meydan oku", href: "/panel/arkadaslar", icon: <Users className="size-4" /> });

  const questIcons: Record<string, string> = { hedef: "⏱️", kart: "🃏", soru: "✅" };
  const questColors: Record<string, string> = { hedef: "bg-amber-400", kart: "bg-brand-500", soru: "bg-emerald-500" };
  const allQuestsDone = daily.quests.every((q) => q.done);

  return (
    <div className="space-y-6">
      {goalDone && <Celebrate id={`hedef-${daily.today}-${profile.id}`} />}
      {freshBadges.length > 0 && <Celebrate id={`rozet-${freshBadges.map((b) => b.slug).join("-")}-${profile.id}`} />}
      {freshBadges.length > 0 && (
        <Link href="/panel/rozetler" className="animate-fade-up flex items-center gap-4 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 px-5 py-4 transition hover:-translate-y-0.5">
          <span className="flex -space-x-2 text-3xl" aria-hidden>{freshBadges.slice(0, 3).map((b) => <span key={b.slug}>{b.icon ?? "🏅"}</span>)}</span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-amber-900">{freshBadges.length === 1 ? `Yeni rozet kazandın: ${freshBadges[0].name}!` : `${freshBadges.length} yeni rozet kazandın!`}</p>
            <p className="text-sm text-amber-800/80">{freshBadges.reduce((s, b) => s + b.points, 0) > 0 ? `+${freshBadges.reduce((s, b) => s + b.points, 0)} lig puanı. ` : ""}Rozetlerine göz at.</p>
          </div>
          <ChevronRight className="size-5 text-amber-500" />
        </Link>
      )}
      {sp.hosgeldin === "1" && (
        <div className="animate-fade-up rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-800">
          Hesabın hazır! Hoş geldin kredin tanımlandı. Defterinin bir fotoğrafını çekerek ya da dosyanı yükleyerek başlayabilirsin. 🎈
        </div>
      )}
      {sp.bildirim === "sifre-guncellendi" && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-800">Şifren güncellendi.</div>}

      {/* Karşılama */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-white p-5 shadow-[var(--shadow-soft)] sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-amber-100/70 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 size-64 rounded-full bg-brand-100/70 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium capitalize text-slate-500">{todayLabel}</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{greet}, {name}! <span aria-hidden>{greetEmoji}</span></h1>
            <p className="mt-2 max-w-xl text-slate-600">{motto}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Chip className={stats.streak ? "border-orange-200 bg-orange-50 text-orange-700" : "border-line bg-slate-50 text-slate-500"}>
                <span className={stats.streak && studiedToday ? "flame-pulse inline-block" : "inline-block grayscale"} aria-hidden>🔥</span>
                {stats.streak} günlük seri
              </Chip>
              <Chip className="border-amber-200 bg-amber-50 text-amber-800"><span aria-hidden>⭐</span> Bugün {daily.todayPoints} puan</Chip>
              <Chip href="/panel/lig" className="border-line bg-white text-ink">
                <span aria-hidden>{info.emoji}</span> {info.name}{league.myRank ? ` · ${league.myRank}.` : ""}
                {league.lastResult && <span className="size-2 rounded-full bg-red-500" title="Geçen haftanın sonucu hazır" />}
              </Chip>
            </div>
          </div>
          <div className="flex items-center gap-4 sm:flex-col sm:gap-1">
            <GoalRing value={stats.todayMinutes} goal={goal} />
            <p className="text-sm font-semibold text-slate-600 sm:text-center">Bugünkü hedef</p>
          </div>
        </div>
        {/* Bu hafta */}
        <div className="relative mt-6 grid grid-cols-7 gap-1.5 border-t border-line pt-5 sm:gap-3">
          {weekDays.map((d, i) => {
            const isToday = d.d === daily.today;
            const future = d.d > daily.today;
            return (
              <div key={d.d} className="flex flex-col items-center gap-1.5" title={`${d.minutes} dk`}>
                <span className={`text-[11px] font-bold uppercase ${isToday ? "text-brand-600" : "text-slate-400"}`}>{WEEK_DAYS[i]}</span>
                <span
                  className={`flex size-9 items-center justify-center rounded-full text-sm sm:size-10 ${
                    d.active
                      ? d.minutes >= goal ? "bg-emerald-500 text-white" : "bg-orange-400 text-white"
                      : isToday ? "border-2 border-dashed border-brand-300 text-brand-600" : future ? "bg-slate-50 text-slate-300" : "bg-slate-100 text-slate-300"
                  }`}
                >
                  {d.active ? (d.minutes >= goal ? <Check className="size-4" strokeWidth={3} /> : <span aria-hidden>🔥</span>) : isToday ? "?" : "·"}
                </span>
                <span className="h-3 text-[10px] font-semibold tabular-nums text-slate-400">{d.minutes ? `${d.minutes} dk` : ""}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Fotoğraftan çalış */}
      <section className="flex flex-col gap-5 rounded-3xl bg-[#fff3b0] p-5 sm:flex-row sm:items-center sm:p-6">
        <div aria-hidden className="flex shrink-0 items-center gap-2.5">
          <div className="-rotate-6 rounded-xl border-4 border-white bg-[#fbfaf4] p-2.5 shadow-[var(--shadow-soft)]">
            {[44, 36, 40, 26].map((w) => <div key={w} className="mb-1.5 h-1 rounded-full bg-brand-400" style={{ width: w }} />)}
            <Camera className="mx-auto mt-2 size-5 text-amber-700" />
          </div>
          <ChevronRight className="size-5 text-amber-700" />
          <div className="rotate-3 space-y-1 rounded-xl bg-white p-2.5 shadow-[var(--shadow-soft)]">
            {["A", "B", "C"].map((o) => <div key={o} className="flex items-center gap-1.5"><span className={`flex size-4 items-center justify-center rounded text-[10px] font-bold ${o === "B" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>{o}</span><span className="h-1 w-8 rounded-full bg-slate-200" /></div>)}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold tracking-tight sm:text-xl">Fotoğrafını çek, soruya dönüşsün</h2>
          <p className="mt-1 text-[15px] leading-relaxed text-ink/75">PDF şart değil. Defter, kitap, tahta ya da test fotoğrafındaki yazıyı okuruz; quiz, bilgi kartı ve ders notu hazırlarız.</p>
        </div>
        <ButtonLink href="/panel/dosyalar/yukle" size="lg" className="shrink-0 whitespace-nowrap"><Camera className="size-5" /> Fotoğraf ekle</ButtonLink>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        {/* Günlük görevler */}
        <Card className="overflow-hidden">
          <div className="flex items-start justify-between gap-3 px-5 pt-5">
            <div>
              <h2 className="text-base font-bold">Günlük görevler <span aria-hidden>🎯</span></h2>
              <p className="mt-0.5 text-sm text-slate-500">Her gece yenilenir. Hepsini bitir, bonus kazan.</p>
            </div>
            <Link href="/panel/lig" className="shrink-0 text-sm font-semibold text-brand-600 hover:underline">Puanlar</Link>
          </div>
          <ul className="space-y-3 p-5">
            {daily.quests.map((q) => (
              <li key={q.key}>
                <Link href={q.href} className={`wiggle-hover flex items-center gap-3 rounded-2xl border p-3 transition hover:border-brand-200 hover:bg-slate-50/60 ${q.done ? "border-emerald-200 bg-emerald-50/50" : "border-line"}`}>
                  <span className={`wiggle flex size-11 shrink-0 items-center justify-center rounded-xl text-xl ${q.done ? "bg-emerald-100" : "bg-slate-50"}`} aria-hidden>{q.done ? "✅" : questIcons[q.key]}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`truncate text-sm font-semibold ${q.done ? "text-emerald-800" : ""}`}>{q.title}</p>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-slate-500">{q.current}/{q.target}</span>
                    </div>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full transition-all ${q.done ? "bg-emerald-500" : questColors[q.key]}`} style={{ width: `${Math.round((q.current / Math.max(q.target, 1)) * 100)}%` }} />
                    </div>
                    {q.key === "hedef" && <p className="mt-1 text-[11px] text-slate-500">{daily.goalBonusTaken ? `+${daily.goalBonus} puan alındı` : `Tamamlayınca +${daily.goalBonus} puan`}</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className={`flex items-center gap-3 border-t px-5 py-3.5 text-sm ${daily.questBonusTaken ? "border-emerald-100 bg-emerald-50 text-emerald-800" : "border-line bg-amber-50/60 text-amber-900"}`}>
            <span className="text-2xl" aria-hidden>{daily.questBonusTaken ? "🎉" : "🎁"}</span>
            <p className="flex-1 font-semibold">
              {daily.questBonusTaken ? `Bugünün bonusu alındı: +${daily.questBonus} puan` : allQuestsDone ? "Bonus hesaplanıyor…" : `Üç görevi de bitir, +${daily.questBonus} bonus puan kazan`}
            </p>
            <span className="text-xs font-bold tabular-nums">{daily.quests.filter((q) => q.done).length}/3</span>
          </div>
        </Card>

        {/* Lig */}
        <Card className="overflow-hidden">
          <Link href="/panel/lig" className={`flex items-center gap-4 bg-gradient-to-br ${info.tone} px-5 py-4`}>
            <span className="text-4xl" aria-hidden>{info.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wide opacity-70">Haftalık lig</p>
              <p className="text-lg font-extrabold">{info.name}</p>
            </div>
            <div className="text-right text-xs font-semibold opacity-80">
              {league.daysLeft > 0 ? `${league.daysLeft} gün` : `${league.hoursLeft} saat`}<br />kaldı
            </div>
          </Link>
          <div className="p-5">
            {league.lastResult && (
              <Link href="/panel/lig" className="mb-3 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                <Sparkles className="size-4" /> Geçen haftanın sonucu hazır!
              </Link>
            )}
            <p className="text-sm font-semibold">{leagueMsg}</p>
            {league.joined ? (
              <ol className="mt-3 space-y-1.5">
                {league.standings
                  .filter((s, i) => i < 3 || s.me || Math.abs(i - meIdx) <= 1)
                  .slice(0, 5)
                  .map((s) => (
                    <li key={s.user_id} className={`flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm ${s.me ? "bg-brand-50 font-bold" : ""}`}>
                      <span className="w-6 text-center text-xs font-bold tabular-nums text-slate-400">{s.rank <= 3 && s.points > 0 ? ["🥇", "🥈", "🥉"][s.rank - 1] : s.rank}</span>
                      <span className="flex-1 truncate">{s.name}{s.me ? " (sen)" : ""}</span>
                      <span className="tabular-nums">{s.points}</span>
                    </li>
                  ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Bir quiz çöz, kart tekrar et ya da bir arkadaşına meydan oku. Puan kazandığın an grubunu göreceksin.</p>
            )}
            <ButtonLink href="/panel/lig" variant="secondary" size="sm" className="mt-4 w-full justify-center">Ligi gör <ChevronRight className="size-4" /></ButtonLink>
          </div>
        </Card>
      </div>

      {/* Hızlı işlemler */}
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {[
          { href: "/panel/dosyalar/yukle", label: "Dosya yükle", icon: Upload, tone: "bg-brand-600 text-white", card: "hover:border-brand-200" },
          { href: "/panel/dosyalar?olustur=quiz", label: "Quiz oluştur", icon: ListChecks, tone: "bg-emerald-100 text-emerald-700", card: "hover:border-emerald-200" },
          { href: "/panel/dosyalar?olustur=kart", label: "Bilgi kartı", icon: Layers, tone: "bg-amber-100 text-amber-700", card: "hover:border-amber-200" },
          { href: "/panel/ogretmen", label: "AI öğretmene sor", icon: GraduationCap, tone: "bg-teal-100 text-teal-700", card: "hover:border-teal-200" },
          { href: "/panel/dosyalar/youtube", label: "YouTube videosu", icon: MonitorPlay, tone: "bg-red-100 text-red-600", card: "hover:border-red-200" },
          { href: "/panel/podcastler", label: "Podcast", icon: AudioLines, tone: "bg-violet-100 text-violet-700", card: "hover:border-violet-200" },
        ].map((a) => (
          <Link key={a.label} href={a.href} className={`wiggle-hover flex flex-col items-center gap-2 rounded-2xl border border-line bg-white p-3.5 text-center text-xs font-semibold shadow-[var(--shadow-soft)] transition hover:-translate-y-1 sm:text-sm ${a.card}`}>
            <span className={`wiggle flex size-11 items-center justify-center rounded-2xl ${a.tone}`}><a.icon className="size-5" /></span>
            {a.label}
          </Link>
        ))}
      </div>

      {/* Sayılarla */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { emoji: "⏳", label: "Toplam çalışma", value: formatMinutes(stats.totalMinutes), tone: "bg-brand-50 border-brand-100", hint: `Bu hafta ${formatMinutes(weekDays.reduce((s, d) => s + d.minutes, 0))}` },
          { emoji: "📝", label: "Çözülen soru", value: stats.questionsSolved, tone: "bg-emerald-50 border-emerald-100", hint: stats.successRate != null ? `Başarı %${stats.successRate}` : "Henüz quiz çözmedin" },
          { emoji: "🧠", label: "Öğrenilen kart", value: stats.cardsLearned, tone: "bg-amber-50 border-amber-100", hint: stats.cardsDue ? `${stats.cardsDue} kart tekrar bekliyor` : "Tekrar bekleyen kart yok" },
          { emoji: "🏆", label: "Bu hafta puan", value: league.myPoints, tone: "bg-violet-50 border-violet-100", hint: league.myRank ? `${info.name}'de ${league.myRank}. sıra` : "Lige katılmak için puan kazan" },
        ].map((s) => (
          <div key={s.label} className={`rounded-2xl border p-4 ${s.tone}`}>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600"><span className="text-base" aria-hidden>{s.emoji}</span>{s.label}</div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums">{s.value}</p>
            <p className="mt-0.5 text-xs text-slate-500">{s.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Sana önerilenler" description="Çalışma geçmişine göre seçildi." />
          {tips.length === 0 ? (
            <p className="px-5 pb-5 pt-3 text-sm text-slate-500">Şimdilik her şey yolunda! Görevlerine odaklanabilirsin. ✨</p>
          ) : (
            <ul className="space-y-2 p-5 pt-4">
              {tips.map((t) => (
                <li key={t.text}>
                  <Link href={t.href} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-medium transition hover:border-brand-300 hover:bg-brand-50/40">
                    <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">{t.icon}</span>
                    <span className="flex-1">{t.text}</span>
                    <ChevronRight className="size-4 text-slate-300" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Konu durumum" description="Quiz sonuçlarından hesaplanır (en az 3 soru)." />
          <div className="grid gap-4 p-5 pt-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-emerald-600">💪 Güçlü olduğum</p>
              {stats.strong.length ? stats.strong.map((t) => (
                <p key={t.topic} className="flex justify-between py-1 text-sm"><span className="truncate pr-2">{t.topic}</span><span className="font-semibold tabular-nums text-emerald-600">%{Math.round((t.correct_count / t.total_count) * 100)}</span></p>
              )) : <p className="text-sm text-slate-400">Quiz çözdükçe burası dolacak</p>}
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-red-500">🎯 Geliştirmem gereken</p>
              {stats.weak.length ? stats.weak.map((t) => (
                <p key={t.topic} className="flex justify-between py-1 text-sm"><span className="truncate pr-2">{t.topic}</span><span className="font-semibold tabular-nums text-red-500">%{Math.round((t.correct_count / t.total_count) * 100)}</span></p>
              )) : <p className="text-sm text-slate-400">Henüz zayıf konu yok</p>}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader title="Son çalışmalarım" action={<Link href="/panel/dosyalar" className="text-sm font-semibold text-brand-600">Tümü</Link>} />
          {docs.length === 0 ? (
            <EmptyState icon={<FileText className="size-5" />} title="Henüz bir kaynak eklemedin" description="Defterinin fotoğrafını çek ya da PDF, slayt, Word veya YouTube videosu ekle; çalışma materyaline dönüştürelim." action={<ButtonLink href="/panel/dosyalar/yukle"><Camera className="size-4" /> Fotoğraf veya dosya ekle</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-line px-2 pb-2 pt-2">
              {docs.map((d) => (
                <li key={d.id}>
                  <Link href={`/panel/dosyalar/${d.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-red-50 text-red-500">{d.source_type === "youtube" ? <MonitorPlay className="size-5" /> : d.source_type === "foto" ? <Camera className="size-5" /> : <FileText className="size-5" />}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{d.title}</p>
                      <p className="text-xs text-slate-500">{formatDate(d.created_at)}{d.page_count ? ` · ${d.page_count} ${d.source_type === "youtube" ? "bölüm" : d.source_type === "foto" ? "fotoğraf" : "sayfa"}` : ""}</p>
                    </div>
                    {d.status !== "hazir" && <Badge tone={d.status === "hata" ? "red" : "amber"}>{d.status === "hata" ? "Hata" : "İşleniyor"}</Badge>}
                    <ChevronRight className="size-4 text-slate-300" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-bold">Rozetlerim <span aria-hidden>🏅</span></p>
              <p className="mt-0.5 text-sm text-slate-500">{earnedBadges.length}/{badges.length} rozet toplandı</p>
            </div>
            <Link href="/panel/rozetler" className="shrink-0 text-sm font-semibold text-brand-600 hover:underline">Tümü</Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {earnedBadges.slice(0, 5).map((b) => (
              <Link key={b.id} href="/panel/rozetler" title={b.name} className="transition hover:-translate-y-0.5"><BadgeMedal icon={b.icon} category={b.category} earned size="sm" /></Link>
            ))}
            {earnedBadges.length === 0 && <p className="text-sm text-slate-500">İlk rozetin bir adım uzağında. Fotoğraf veya dosya ekle, quiz çöz ya da kart tekrar et!</p>}
          </div>
          {nextBadge && (
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <BadgeMedal icon={nextBadge.b.icon} category={nextBadge.b.category} earned={false} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">Sıradaki: {nextBadge.b.name}</p>
                <div className="mt-1.5"><ProgressBar value={nextBadge.p.ratio * 100} tone="amber" /></div>
                <p className="mt-1 text-[11px] text-slate-500">{progressText(nextBadge.p.metric, nextBadge.p.current, nextBadge.p.target)}</p>
              </div>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-orange-100 text-2xl" aria-hidden>⚔️</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">Arkadaşlarım ve yarışmalar</p>
              <p className="mt-1 text-sm text-slate-500">
                {social.friends ? `${social.friends} arkadaşın var. Birine meydan okumaya ne dersin?` : <>Kodunu paylaş, arkadaşlarınla yarış: <b className="text-ink">#{profile.user_code}</b></>}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {social.invites > 0 && <Badge tone="brand">{social.invites} yarışma daveti</Badge>}
                {social.my_turn > 0 && <Badge tone="amber">{social.my_turn} yarışta sıra sende</Badge>}
                {social.requests > 0 && <Badge tone="green">{social.requests} arkadaşlık isteği</Badge>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <ButtonLink href="/panel/arkadaslar" size="sm" variant="secondary">Arkadaşlarım</ButtonLink>
                <ButtonLink href={social.invites || social.my_turn ? "/panel/yarismalar" : "/panel/yarismalar/yeni"} size="sm">{social.invites || social.my_turn ? "Yarışmalarım" : "Meydan oku"}</ButtonLink>
              </div>
            </div>
          </div>
        </Card>
        </div>
      </div>
    </div>
  );
}
