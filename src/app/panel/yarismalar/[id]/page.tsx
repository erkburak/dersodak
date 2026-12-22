import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, Clock, Crown, Eye, Play, Swords, X } from "lucide-react";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { displayName } from "@/lib/social/friends";
import { loadChallenge, myChallengeQuiz, settleExpired } from "@/lib/social/challenges";
import { Card } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { answerChallenge, playChallenge, withdrawChallenge } from "../actions";

export const metadata = { title: "Yarışma" };

const fmt = (s: number | null) => (s == null ? "—" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

export default async function ChallengePage({ params, searchParams }: PageProps<"/panel/yarismalar/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  await settleExpired(profile.id);
  const c = await loadChallenge(profile.id, id);
  if (!c) notFound();
  const mine = c.participants.find((p) => p.id === profile.id)!;
  const rival = c.participants.find((p) => p.id !== profile.id)!;
  const quizId = await myChallengeQuiz(profile.id, id);
  const open = c.status === "bekliyor" || c.status === "aktif";
  const winner = c.settings.winner;
  const isCreator = c.creator_id === profile.id;
  const canCancel = isCreator && open && !rival.attempt_id && !mine.attempt_id;
  const hoursLeft = c.hours_left;
  // Sonuçlar herkes bitirene kadar gizli kalır; erken bilgi rakibe avantaj sağlamasın.
  const reveal = c.status === "bitti";

  let headline: string;
  if (c.status === "iptal") headline = c.settings.reason === "reddedildi" ? "Davet reddedildi" : c.settings.reason === "süre doldu" ? "Süre doldu, yarışma iptal edildi" : "Yarışma iptal edildi";
  else if (c.status === "bitti") headline = winner === "berabere" ? "Berabere!" : winner === profile.id ? "Kazandın! 🏆" : `${displayName(rival)} kazandı`;
  else if (mine.status === "davetli") headline = `${displayName(rival)} sana meydan okudu!`;
  else if (mine.status === "tamamladi") headline = `${displayName(rival)} bekleniyor`;
  else headline = "Sıra sende";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/panel/yarismalar" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Yarışmalarım</Link>

      {sp.bitti === "1" && mine.status === "tamamladi" && !reveal && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Cevapların kaydedildi. Rakibin de bitirince sonuç burada görünecek.</p>
      )}

      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-orange-50 to-white p-6 text-center sm:p-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600"><Swords className="size-6" /></span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight">{headline}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {c.settings.source_title} · {c.settings.question_count} soru · {c.settings.time_limit_seconds ? `${Math.round(c.settings.time_limit_seconds / 60)} dakika` : "süresiz"}
            {open ? ` · ${hoursLeft} saat kaldı` : ` · ${formatDate(c.created_at)}`}
          </p>
          {c.settings.creator_seen && (
            <p className="mx-auto mt-3 flex max-w-md items-start justify-center gap-1.5 text-xs text-amber-700">
              <Eye className="mt-0.5 size-3.5 shrink-0" /> {isCreator ? "Bu quizi daha önce çözdüğün rakibine belirtildi." : `${displayName(rival)} bu quizi daha önce çözmüş; soruları görmüş olabilir.`}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 divide-x divide-line border-t border-line">
          {[mine, rival].map((p) => {
            const won = reveal && winner === p.id;
            return (
              <div key={p.id} className="p-5 text-center">
                <p className="flex items-center justify-center gap-1.5 truncate font-bold">
                  {won && <Crown className="size-4 text-amber-500" />}
                  {p.id === profile.id ? "Sen" : displayName(p)}
                </p>
                {reveal && p.status === "tamamladi" ? (
                  <>
                    <p className="mt-2 text-3xl font-extrabold tabular-nums">{p.correct ?? 0}<span className="text-base font-semibold text-slate-400">/{c.settings.question_count}</span></p>
                    <p className="mt-1 text-xs text-slate-500">{p.wrong ?? 0} yanlış · {p.empty ?? 0} boş · <Clock className="inline size-3" /> {fmt(p.duration)}</p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    {p.status === "tamamladi" ? <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><Check className="size-4" /> Bitirdi</span>
                      : p.status === "davetli" ? "Davet bekliyor"
                      : p.status === "red" ? "Reddetti"
                      : p.attempt_id ? "Çözüyor…" : c.status === "bitti" ? "Katılmadı" : "Henüz başlamadı"}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 border-t border-line p-5">
          {open && mine.status === "davetli" && (
            <>
              <form action={answerChallenge}>
                <input type="hidden" name="challengeId" value={c.id} />
                <input type="hidden" name="karar" value="kabul" />
                <SubmitButton pendingText="Kabul ediliyor"><Check className="size-4" /> Kabul et</SubmitButton>
              </form>
              <form action={answerChallenge}>
                <input type="hidden" name="challengeId" value={c.id} />
                <input type="hidden" name="karar" value="red" />
                <SubmitButton variant="secondary" confirm="Meydan okuma reddedilsin mi?"><X className="size-4" /> Reddet</SubmitButton>
              </form>
            </>
          )}
          {open && mine.status === "kabul" && (
            <form action={playChallenge}>
              <input type="hidden" name="challengeId" value={c.id} />
              <SubmitButton size="lg" pendingText="Başlıyor"><Play className="size-4" /> {mine.attempt_id ? "Yarışa devam et" : "Yarışa başla"}</SubmitButton>
            </form>
          )}
          {open && mine.status === "kabul" && !mine.attempt_id && c.settings.time_limit_seconds && (
            <p className="w-full text-center text-xs text-slate-500">Başladığında süre işlemeye başlar; tek hakkın var.</p>
          )}
          {reveal && quizId && mine.attempt_id && (
            <ButtonLink href={`/panel/quiz/${quizId}/sonuc/${mine.attempt_id}`} variant="secondary">Cevaplarımı ve açıklamaları gör</ButtonLink>
          )}
          {c.status !== "iptal" && (
            <ButtonLink href={`/panel/yarismalar/yeni?arkadas=${rival.id}`} variant={open ? "ghost" : "primary"}><Swords className="size-4" /> {c.status === "bitti" ? "Rövanş iste" : "Yeni meydan okuma"}</ButtonLink>
          )}
          {canCancel && (
            <form action={withdrawChallenge}>
              <input type="hidden" name="challengeId" value={c.id} />
              <SubmitButton variant="ghost" className="text-slate-500 hover:text-red-600" confirm="Yarışma iptal edilsin mi?">İptal et</SubmitButton>
            </form>
          )}
        </div>
      </Card>

      {open && !reveal && (
        <p className="flex items-start gap-2 text-sm text-slate-500">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
          Sonuçlar ve doğru cevaplar iki taraf da bitirince açılır. Süre dolduğunda bitiren kazanır; kimse bitirmezse yarışma iptal olur.
        </p>
      )}
    </div>
  );
}
