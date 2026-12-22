import Link from "next/link";
import { ArrowDown, ArrowUp, Clock, Info, Lock } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getLeagueView, leagueInfo, LEAGUES } from "@/lib/gamification/league";
import { getRules } from "@/lib/gamification/rules";
import { Card, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Celebrate } from "@/components/celebrate";

export const metadata = { title: "Haftalık lig" };

const SOURCE_LABELS: Record<string, string> = {
  quiz: "Quizler",
  kart: "Bilgi kartları",
  yarisma: "Yarışmalar",
  gunluk_hedef: "Günlük hedef",
  gunluk_gorev: "Günlük görevler",
  rozet: "Rozetler",
};

export default async function LeaguePage() {
  const profile = await requireProfile();
  const [view, rules, sources] = await Promise.all([
    getLeagueView(profile.id, { markSeen: true }),
    getRules(),
    sql<{ source: string; points: number }[]>`
      select source, sum(points)::int as points from point_events
      where user_id = ${profile.id} and created_at >= lig_hafta_baslangic(lig_hafta(now()))
      group by source order by points desc`,
  ]);
  const info = leagueInfo(view.league);
  const idx = LEAGUES.findIndex((l) => l.key === view.league);
  const size = view.standings.length;
  const last = view.lastResult;

  const zoneOf = (rank: number) =>
    rank <= view.promote ? "up" : view.demote > 0 && rank > size - view.demote ? "down" : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {last?.outcome === "yukseldi" && <Celebrate id={`lig-${last.newLeague}-${profile.id}`} />}

      {last && (
        <div className={`animate-fade-up rounded-2xl border px-5 py-4 ${last.outcome === "yukseldi" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : last.outcome === "dustu" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-line bg-white"}`}>
          <p className="font-bold">
            {last.outcome === "yukseldi"
              ? `Tebrikler! ${leagueInfo(last.newLeague).name}'e yükseldin ${leagueInfo(last.newLeague).emoji}`
              : last.outcome === "dustu"
                ? `Geçen hafta ${leagueInfo(last.newLeague).name}'e düştün. Bu hafta geri dönebilirsin! 💪`
                : `${leagueInfo(last.league).name}'de kaldın. Bu hafta yükselmeyi dene!`}
          </p>
          <p className="mt-0.5 text-sm opacity-80">Geçen hafta {last.rank ? `${last.rank}. oldun ve ` : ""}{last.points} puan topladın.</p>
        </div>
      )}

      {/* Lig başlığı */}
      <Card className="overflow-hidden">
        <div className={`bg-gradient-to-br ${info.tone} px-6 py-7 text-center`}>
          <span className="inline-block text-6xl drop-shadow-sm" aria-hidden>{info.emoji}</span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{info.name}</h1>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-sm font-medium opacity-80">
            <Clock className="size-4" /> Hafta bitimine {view.daysLeft > 0 ? `${view.daysLeft} gün ` : ""}{view.hoursLeft} saat
          </p>
          {view.joined && (
            <p className="mt-3 text-sm">
              <b className="text-lg">{view.myRank}.</b> sıradasın · <b>{view.myPoints}</b> puan
            </p>
          )}
        </div>
        {/* Lig basamakları */}
        <ol className="grid grid-cols-4 border-t border-line">
          {LEAGUES.map((l, i) => (
            <li key={l.key} className={`flex flex-col items-center gap-1 px-2 py-3 text-center text-xs font-semibold ${i === idx ? "bg-brand-50 text-brand-700" : i > idx ? "text-slate-400" : "text-slate-600"}`}>
              <span className={`text-2xl ${i > idx ? "opacity-40 grayscale" : ""}`} aria-hidden>{l.emoji}</span>
              <span className="flex items-center gap-1">{i > idx && <Lock className="size-3" />}{l.name.replace(" Lig", "")}</span>
            </li>
          ))}
        </ol>
      </Card>

      {/* Sıralama */}
      <Card>
        <CardHeader
          title="Bu haftanın sıralaması"
          description={view.joined ? `${size} öğrencilik grubun. İlk ${view.promote} kişi${view.league === "elmas" ? "" : ` (en az ${view.minPromote} puanla)`} ${view.league === "elmas" ? "zirvede kalır" : "üst lige çıkar"}.` : undefined}
        />
        {!view.joined ? (
          <div className="px-5 pb-6 pt-2 text-center">
            <p className="text-4xl" aria-hidden>🏁</p>
            <p className="mt-2 font-bold">Bu hafta henüz puan kazanmadın</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">İlk puanını kazandığın anda {info.name} grubuna katılırsın. Bir quiz çöz ya da birkaç kart tekrar et!</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <ButtonLink href="/panel/kartlar/tekrar" variant="secondary" size="sm">Kart tekrar et</ButtonLink>
              <ButtonLink href="/panel/quizler" size="sm">Quiz çöz</ButtonLink>
            </div>
          </div>
        ) : (
          <ol className="p-2 pt-0">
            {view.standings.map((s, i) => {
              const z = zoneOf(s.rank);
              const prevZ = i > 0 ? zoneOf(view.standings[i - 1].rank) : "start";
              return (
                <li key={s.user_id}>
                  {z === "down" && prevZ !== "down" && (
                    <p className="mx-3 mb-1 mt-2 flex items-center gap-1.5 border-t border-dashed border-red-200 pt-2 text-[11px] font-bold uppercase tracking-wide text-red-500"><ArrowDown className="size-3.5" /> Düşme bölgesi</p>
                  )}
                  {z === null && prevZ === "up" && (
                    <p className="mx-3 mb-1 mt-2 flex items-center gap-1.5 border-t border-dashed border-emerald-300 pt-2 text-[11px] font-bold uppercase tracking-wide text-emerald-600"><ArrowUp className="size-3.5" /> Yükselme bölgesi yukarıda</p>
                  )}
                  <div className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${s.me ? "bg-brand-50 ring-1 ring-brand-200" : ""}`}>
                    <span className={`w-7 text-center text-sm font-extrabold tabular-nums ${z === "up" ? "text-emerald-600" : z === "down" ? "text-red-500" : "text-slate-400"}`}>
                      {s.rank <= 3 && s.points > 0 ? ["🥇", "🥈", "🥉"][s.rank - 1] : s.rank}
                    </span>
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s.me ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                      {s.name.replace(/^#/, "").charAt(0).toLocaleUpperCase("tr")}
                    </span>
                    <span className={`flex-1 truncate text-sm ${s.me ? "font-bold" : "font-medium"}`}>{s.name}{s.me ? " (sen)" : ""}</span>
                    <span className="text-sm font-bold tabular-nums">{s.points} <span className="text-xs font-medium text-slate-400">puan</span></span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {view.joined && size < 5 && (
          <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-xs text-slate-500">
            <Info className="mt-0.5 size-3.5 shrink-0" /> Grubun küçük olduğu için bu hafta kimse lig düşmez. Yeni öğrenciler katıldıkça grup dolar.
          </p>
        )}
      </Card>

      <div className="grid gap-6 sm:grid-cols-2">
        <Card className="p-5">
          <p className="font-bold">Puan nasıl kazanılır?</p>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>✅ Quizde her doğru: <b>{rules.puan_quiz_dogru}</b>, quizi bitirme: <b>{rules.puan_quiz_tamamlama}</b></li>
            <li>🃏 Her kart tekrarı: <b>{rules.puan_kart_tekrar}</b> (günde en fazla {rules.puan_kart_gunluk_sinir})</li>
            <li>🎯 Günlük çalışma hedefi: <b>{rules.puan_gunluk_hedef}</b></li>
            <li>🎁 Üç günlük görevin hepsi: <b>{rules.puan_gunluk_gorevler}</b></li>
            <li>⚔️ Yarışma: galibiyet <b>{rules.puan_yarisma_galibiyet}</b>, beraberlik <b>{rules.puan_yarisma_beraberlik}</b>, katılım <b>{rules.puan_yarisma_katilim}</b></li>
            <li>🏅 Yeni rozet: rozetin puanı kadar (<Link href="/panel/rozetler" className="font-semibold text-brand-700 hover:underline">rozetlerim</Link>)</li>
          </ul>
          <p className="mt-3 text-xs text-slate-500">Her quizin yalnızca ilk çözümü puan verir. Puanlar sunucuda hesaplanır; ödeme veya kredi puan kazandırmaz.</p>
        </Card>
        <Card className="p-5">
          <p className="font-bold">Bu haftaki puanların</p>
          {sources.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Henüz puan yok.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {sources.map((s) => (
                <li key={s.source} className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">{SOURCE_LABELS[s.source] ?? s.source}</span>
                  <b className="tabular-nums">{s.points}</b>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-slate-500">
            Sıralamada adının görünmesini istemiyorsan <Link href="/panel/profil" className="font-semibold text-brand-700 hover:underline">gizlilik ayarlarından</Link> kapatabilirsin; “Gizli öğrenci” olarak görünürsün.
          </p>
        </Card>
      </div>
    </div>
  );
}
