import Link from "next/link";
import { Bell, Check, Crown, Medal, Sparkles, Swords, Trophy, UserPlus, Users, X } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { displayName, listFriends, suggestFriends } from "@/lib/social/friends";
import { settleExpired } from "@/lib/social/challenges";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { addFriend, answerRequest, markNotificationsRead, unfriend, withdrawRequest } from "./actions";

export const metadata = { title: "Arkadaşlarım" };

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
      {name.replace(/^[#@]/, "").charAt(0).toLocaleUpperCase("tr")}
    </span>
  );
}

export default async function FriendsPage() {
  const profile = await requireProfile();
  await settleExpired(profile.id);
  const [friends, suggestions, incoming, outgoing, notes, [prefs], [myWeek]] = await Promise.all([
    listFriends(profile.id),
    suggestFriends(profile.id),
    sql<{ id: string; created_at: Date; display_name: string | null; username: string | null; user_code: string }[]>`
      select r.id, r.created_at, p.display_name, p.username::text, p.user_code
      from friendship_requests r join profiles p on p.id = r.from_user
      where r.to_user = ${profile.id} and r.status = 'beklemede' and p.is_active order by r.created_at desc`,
    sql<{ id: string; created_at: Date; display_name: string | null; username: string | null; user_code: string }[]>`
      select r.id, r.created_at, p.display_name, p.username::text, p.user_code
      from friendship_requests r join profiles p on p.id = r.to_user
      where r.from_user = ${profile.id} and r.status = 'beklemede' order by r.created_at desc`,
    sql<{ id: number; title: string; body: string | null; link: string | null; read_at: Date | null; created_at: Date }[]>`
      select id, title, body, link, read_at, created_at from notifications where user_id = ${profile.id} order by created_at desc limit 8`,
    sql<{ profile_visibility: string }[]>`select profile_visibility from user_preferences where user_id = ${profile.id}`,
    sql<{ points: number }[]>`
      select coalesce(sum(points), 0)::int as points from point_events where user_id = ${profile.id} and created_at >= lig_hafta_baslangic(lig_hafta(now()))`,
  ]);
  const unread = notes.filter((n) => !n.read_at).length;
  const board = [
    { id: profile.id, name: `${profile.display_name ?? "Sen"} (sen)`, points: myWeek?.points ?? 0, me: true },
    ...friends.map((f) => ({ id: f.id, name: displayName(f), points: f.week_points, me: false })),
  ].sort((a, b) => b.points - a.points);
  const discoverable = prefs?.profile_visibility === "herkes";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Arkadaşlarım</h1>
          <p className="mt-1 text-slate-600">Arkadaşlarını ekle, birbirinize meydan okuyun ve haftalık sıralamada yarışın.</p>
        </div>
        <ButtonLink href="/panel/yarismalar"><Swords className="size-4" /> Yarışmalarım</ButtonLink>
      </div>

      {notes.length > 0 && (
        <Card>
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <p className="flex items-center gap-2 font-bold"><Bell className="size-4 text-slate-400" /> Bildirimler {unread > 0 && <Badge tone="brand">{unread} yeni</Badge>}</p>
            {unread > 0 && (
              <form action={markNotificationsRead}><button className="text-xs font-semibold text-brand-700 hover:underline">Tümünü okundu say</button></form>
            )}
          </div>
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className={`flex items-start gap-3 px-5 py-3 text-sm ${n.read_at ? "" : "bg-brand-50/50"}`}>
                <div className="min-w-0 flex-1">
                  {n.link ? <Link href={n.link} className="font-semibold hover:underline">{n.title}</Link> : <p className="font-semibold">{n.title}</p>}
                  {n.body && <p className="text-slate-500">{n.body}</p>}
                </div>
                <span className="shrink-0 text-xs text-slate-400">{formatDate(n.created_at, true)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-1 flex items-center gap-2 font-bold"><UserPlus className="size-4 text-brand-600" /> Arkadaş ekle</h2>
            <p className="mb-3 text-sm text-slate-500">Arkadaşının kullanıcı kodunu (ör. #AB12CD34) veya kullanıcı adını yaz.</p>
            <ActionForm action={addFriend} resetOnSuccess>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input name="kim" required minLength={3} maxLength={40} placeholder="#KOD veya kullanıcı adı" autoComplete="off" className="flex-1" />
                <SubmitButton pendingText="Gönderiliyor">İstek gönder</SubmitButton>
              </div>
            </ActionForm>
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
              Senin kodun: <b className="font-mono text-ink">#{profile.user_code}</b>
              {profile.username ? <> · Kullanıcı adın: <b className="text-ink">@{profile.username}</b></> : <> · <Link href="/panel/profil" className="font-semibold text-brand-700 hover:underline">Kullanıcı adı belirle</Link></>}
            </p>
          </Card>

          {incoming.length > 0 && (
            <Card>
              <CardHeader title={`Gelen istekler (${incoming.length})`} />
              <ul className="divide-y divide-line p-2">
                {incoming.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-3 py-3">
                    <Avatar name={displayName(r)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{displayName(r)}</p>
                      <p className="text-xs text-slate-500">#{r.user_code} · {formatDate(r.created_at)}</p>
                    </div>
                    <form action={answerRequest} className="flex gap-1.5">
                      <input type="hidden" name="requestId" value={r.id} />
                      <input type="hidden" name="karar" value="kabul" />
                      <SubmitButton size="sm"><Check className="size-4" /> Kabul et</SubmitButton>
                    </form>
                    <form action={answerRequest}>
                      <input type="hidden" name="requestId" value={r.id} />
                      <input type="hidden" name="karar" value="red" />
                      <SubmitButton size="sm" variant="secondary"><X className="size-4" /> Reddet</SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHeader title={`Arkadaşlarım${friends.length ? ` (${friends.length})` : ""}`} />
            {friends.length === 0 ? (
              <EmptyState icon={<Users className="size-5" />} title="Henüz arkadaşın yok" description="Kodunu arkadaşlarınla paylaş ya da aşağıdaki önerilerden çalışma arkadaşı bul." />
            ) : (
              <ul className="divide-y divide-line p-2">
                {friends.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                    <Avatar name={displayName(f)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{displayName(f)}</p>
                      <p className="text-xs text-slate-500">
                        Bu hafta {f.week_points} puan · Aranızda {f.wins} galibiyet, {f.losses} yenilgi
                      </p>
                    </div>
                    <ButtonLink href={`/panel/yarismalar/yeni?arkadas=${f.id}`} size="sm"><Swords className="size-4" /> Meydan oku</ButtonLink>
                    <form action={unfriend}>
                      <input type="hidden" name="friendId" value={f.id} />
                      <SubmitButton size="sm" variant="ghost" className="text-slate-400 hover:text-red-600" confirm={`${displayName(f)} arkadaş listenden çıkarılsın mı?`}>
                        <X className="size-4" /><span className="sr-only">Arkadaşlıktan çıkar</span>
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {outgoing.length > 0 && (
            <Card>
              <CardHeader title="Gönderdiğim istekler" />
              <ul className="divide-y divide-line p-2">
                {outgoing.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="flex-1 truncate">{displayName(r)} <span className="text-slate-400">#{r.user_code}</span></span>
                    <span className="text-xs text-slate-400">Yanıt bekleniyor</span>
                    <form action={withdrawRequest}>
                      <input type="hidden" name="requestId" value={r.id} />
                      <SubmitButton size="sm" variant="ghost">Geri çek</SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Bu haftanın sıralaması" description="Yarışmalardan kazanılan puanlar. Her pazartesi sıfırlanır." />
            <ol className="space-y-1 p-3 pt-1">
              {board.map((b, i) => (
                <li key={b.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${b.me ? "bg-brand-50 font-semibold" : ""}`}>
                  <span className="w-6 text-center font-bold tabular-nums text-slate-400">
                    {i === 0 && b.points > 0 ? <Crown className="mx-auto size-4 text-amber-500" /> : i < 3 && b.points > 0 ? <Medal className="mx-auto size-4 text-slate-400" /> : i + 1}
                  </span>
                  <span className="flex-1 truncate">{b.name}</span>
                  <span className="font-bold tabular-nums">{b.points}</span>
                </li>
              ))}
            </ol>
            <p className="border-t border-line px-5 py-3 text-xs text-slate-500">Kazanma 30, beraberlik 20, katılım 10 puan. Ödeme puan kazandırmaz.</p>
          </Card>

          <Card>
            <CardHeader title="Çalışma arkadaşı eşleşmesi" description="Seninle aynı sınava hazırlananlar." />
            {suggestions.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-slate-500">Şu anda öneri yok. Profilini herkese açık yapan ve seninle aynı sınava hazırlanan kişiler burada görünür.</p>
            ) : (
              <ul className="space-y-2 p-3 pt-1">
                {suggestions.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
                    <Avatar name={displayName(s)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{displayName(s)}</p>
                      <p className="truncate text-xs text-slate-500">{s.exams.join(", ")}</p>
                    </div>
                    <ActionForm action={addFriend} inlineMessage className="flex flex-col items-end gap-1">
                      <input type="hidden" name="userId" value={s.id} />
                      <SubmitButton size="sm" variant="soft" pendingText="…"><UserPlus className="size-4" /> Ekle</SubmitButton>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
            <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-xs text-slate-500">
              <Sparkles className="mt-0.5 size-3.5 shrink-0" />
              {discoverable
                ? "Profilin herkese açık; aynı sınava hazırlananlar seni önerilerde görebilir."
                : <span>Senin önerilerde görünmen için <Link href="/panel/profil" className="font-semibold text-brand-700 hover:underline">profil görünürlüğünü “Herkes”</Link> yapman gerekir.</span>}
            </p>
          </Card>

          <Card className="p-5">
            <p className="flex items-center gap-2 font-bold"><Trophy className="size-4 text-amber-500" /> Nasıl yarışılır?</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
              <li>Arkadaşının yanındaki <b>Meydan oku</b>ya bas.</li>
              <li>Quizlerinden birini, soru sayısını ve süreyi seç.</li>
              <li>İkiniz de aynı soruları çözersiniz; çok doğru yapan, eşitlikte hızlı olan kazanır.</li>
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
