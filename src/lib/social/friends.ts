import "server-only";
import { sql } from "../db";
import { AppError } from "../errors";

export type PublicUser = { id: string; display_name: string | null; username: string | null; user_code: string };

export const displayName = (u: { display_name: string | null; username?: string | null; user_code: string }) =>
  u.display_name || (u.username ? `@${u.username}` : `#${u.user_code}`);

export async function notify(userId: string, type: string, title: string, body: string | null, link: string | null) {
  await sql`insert into notifications (user_id, type, title, body, link) values (${userId}, ${type}, ${title}, ${body}, ${link})`;
}

export async function areFriends(a: string, b: string) {
  const [r] = await sql`select 1 from friendships where user_id = ${a} and friend_id = ${b}`;
  return !!r;
}

/** Kullanıcı kodu (#ABC12345) veya kullanıcı adı (@ad) ile arar. Yalnızca etkin hesaplar bulunur. */
export async function findUser(query: string): Promise<PublicUser | null> {
  const q = query.trim().replace(/^[#@]/, "");
  if (q.length < 3 || q.length > 40) return null;
  const [u] = await sql<PublicUser[]>`
    select id, display_name, username::text, user_code from profiles
    where is_active and (user_code = ${q.toUpperCase()} or username = ${q.toLowerCase()}) limit 1`;
  return u ?? null;
}

async function makeFriends(a: string, b: string) {
  await sql.begin(async (tx) => {
    await tx`insert into friendships (user_id, friend_id) values (${a}, ${b}), (${b}, ${a}) on conflict do nothing`;
    await tx`
      update friendship_requests set status = 'kabul', responded_at = now()
      where status = 'beklemede' and ((from_user = ${a} and to_user = ${b}) or (from_user = ${b} and to_user = ${a}))`;
  });
}

/** Arkadaşlık isteği gönderir. Karşı taraf zaten istek göndermişse doğrudan arkadaş olunur. */
export async function sendRequest(me: PublicUser, target: PublicUser): Promise<"gonderildi" | "arkadas_olundu"> {
  if (me.id === target.id) throw new AppError("Kendine arkadaşlık isteği gönderemezsin.");
  if (await areFriends(me.id, target.id)) throw new AppError("Zaten arkadaşsınız.");

  const [reverse] = await sql<{ id: string }[]>`
    select id from friendship_requests where from_user = ${target.id} and to_user = ${me.id} and status = 'beklemede'`;
  if (reverse) {
    await makeFriends(me.id, target.id);
    await notify(target.id, "arkadas_kabul", `${displayName(me)} arkadaşlık isteğini kabul etti`, null, "/panel/arkadaslar");
    return "arkadas_olundu";
  }

  const [prefs] = await sql<{ allow_friend_requests: boolean }[]>`select allow_friend_requests from user_preferences where user_id = ${target.id}`;
  // Kişi istek kabul etmiyorsa bu bilgi açıkça söylenmez; aynı mesaj gösterilir.
  if (prefs && !prefs.allow_friend_requests) throw new AppError("Bu kullanıcıya şu anda arkadaşlık isteği gönderilemiyor.");

  const [{ pending }] = await sql<{ pending: number }[]>`
    select count(*)::int as pending from friendship_requests where from_user = ${me.id} and status = 'beklemede'`;
  if (pending >= 30) throw new AppError("Yanıt bekleyen çok fazla isteğin var. Bazıları yanıtlanınca tekrar dene.");

  const [existing] = await sql<{ status: string; responded_at: Date | null }[]>`
    select status, responded_at from friendship_requests where from_user = ${me.id} and to_user = ${target.id}`;
  if (existing?.status === "beklemede") throw new AppError("Bu kişiye zaten istek gönderdin.");
  if (existing?.status === "red" && existing.responded_at && Date.now() - existing.responded_at.getTime() < 7 * 86400_000) {
    throw new AppError("Bu kullanıcıya şu anda arkadaşlık isteği gönderilemiyor.");
  }
  await sql`
    insert into friendship_requests (from_user, to_user) values (${me.id}, ${target.id})
    on conflict (from_user, to_user) do update set status = 'beklemede', created_at = now(), responded_at = null`;
  await notify(target.id, "arkadas_istegi", `${displayName(me)} sana arkadaşlık isteği gönderdi`, null, "/panel/arkadaslar");
  return "gonderildi";
}

export async function respondRequest(me: PublicUser, requestId: string, accept: boolean) {
  const [req] = await sql<{ from_user: string }[]>`
    select from_user from friendship_requests where id = ${requestId} and to_user = ${me.id} and status = 'beklemede'`;
  if (!req) throw new AppError("İstek bulunamadı veya zaten yanıtlandı.");
  if (accept) {
    await makeFriends(me.id, req.from_user);
    await notify(req.from_user, "arkadas_kabul", `${displayName(me)} arkadaşlık isteğini kabul etti`, null, "/panel/arkadaslar");
  } else {
    await sql`update friendship_requests set status = 'red', responded_at = now() where id = ${requestId}`;
  }
}

export async function cancelRequest(meId: string, requestId: string) {
  await sql`delete from friendship_requests where id = ${requestId} and from_user = ${meId} and status = 'beklemede'`;
}

export async function removeFriend(meId: string, friendId: string) {
  await sql.begin(async (tx) => {
    await tx`delete from friendships where (user_id = ${meId} and friend_id = ${friendId}) or (user_id = ${friendId} and friend_id = ${meId})`;
    await tx`delete from friendship_requests where (from_user = ${meId} and to_user = ${friendId}) or (from_user = ${friendId} and to_user = ${meId})`;
  });
}

export type FriendRow = PublicUser & { since: Date; week_points: number; wins: number; losses: number };

/** Arkadaş listesi: bu haftanın puanı ve aranızdaki yarışma sonuçlarıyla. */
export async function listFriends(meId: string): Promise<FriendRow[]> {
  return sql<FriendRow[]>`
    select p.id, p.display_name, p.username::text, p.user_code, f.created_at as since,
      coalesce((select sum(points) from point_events e where e.user_id = p.id and e.created_at >= lig_hafta_baslangic(lig_hafta(now()))), 0)::int as week_points,
      (select count(*) from challenges c
         join challenge_participants me on me.challenge_id = c.id and me.user_id = ${meId}
         join challenge_participants fr on fr.challenge_id = c.id and fr.user_id = p.id
        where c.status = 'bitti' and c.settings->>'winner' = ${meId})::int as wins,
      (select count(*) from challenges c
         join challenge_participants me on me.challenge_id = c.id and me.user_id = ${meId}
         join challenge_participants fr on fr.challenge_id = c.id and fr.user_id = p.id
        where c.status = 'bitti' and c.settings->>'winner' = p.id::text)::int as losses
    from friendships f join profiles p on p.id = f.friend_id
    where f.user_id = ${meId} and p.is_active
    order by p.display_name nulls last`;
}

/**
 * Çalışma arkadaşı eşleşmesi: aynı sınava hazırlanan, profilini herkese açık yapmış ve istek kabul eden
 * kullanıcılar önerilir. Gizlilik tercihi "herkes" olmayan kimse önerilerde görünmez.
 */
export async function suggestFriends(meId: string, limit = 8) {
  return sql<(PublicUser & { exams: string[] })[]>`
    select p.id, p.display_name, p.username::text, p.user_code,
      array_agg(distinct e.name order by e.name) as exams
    from user_exam_targets mine
    join user_exam_targets other on other.exam_id = mine.exam_id and other.user_id <> ${meId}
    join exams e on e.id = other.exam_id
    join profiles p on p.id = other.user_id and p.is_active and p.onboarding_completed
    join user_preferences up on up.user_id = p.id and up.profile_visibility = 'herkes' and up.allow_friend_requests
    where mine.user_id = ${meId}
      and not exists (select 1 from friendships f where f.user_id = ${meId} and f.friend_id = p.id)
      and not exists (select 1 from friendship_requests r where (r.from_user = ${meId} and r.to_user = p.id) or (r.from_user = p.id and r.to_user = ${meId} and r.status = 'beklemede'))
    group by p.id
    order by count(distinct e.id) desc, max(p.updated_at) desc
    limit ${limit}`;
}
