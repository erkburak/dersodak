import "server-only";
import { cookies } from "next/headers";
import { sql } from "./db";
import { DISMISSED_COOKIE, type AnnouncementContent, type LiveAnnouncement } from "./announcement-form";

export type AnnouncementRow = AnnouncementContent & {
  id: string;
  starts_at: Date | null;
  ends_at: Date | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
};

/** Şu an yayında olan ve kullanıcının bu tarayıcıda kapatmadığı duyurular. */
export async function getLiveAnnouncements(): Promise<LiveAnnouncement[]> {
  const dismissed = new Set(((await cookies()).get(DISMISSED_COOKIE)?.value ?? "").split("_"));
  const rows = await sql<AnnouncementRow[]>`
    select * from announcements
    where is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
    order by created_at desc limit 5`;
  return rows
    .map(({ id, updated_at, emoji, title, body, theme, link_url, link_label }) => ({
      key: `${id.slice(0, 8)}-${updated_at.getTime().toString(36)}`,
      emoji, title, body, theme, link_url, link_label,
    }))
    .filter((a) => !dismissed.has(a.key));
}

export function listAnnouncements() {
  return sql<AnnouncementRow[]>`select * from announcements order by created_at desc limit 100`;
}
