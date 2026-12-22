import { z } from "zod";

export const ANNOUNCEMENT_THEMES = ["sari", "mavi", "yesil", "pembe", "koyu"] as const;
export type AnnouncementTheme = (typeof ANNOUNCEMENT_THEMES)[number];

export const TITLE_MAX = 60;
export const BODY_MAX = 110;
export const LINK_LABEL_MAX = 24;

export type AnnouncementContent = {
  emoji: string;
  title: string;
  body: string;
  theme: AnnouncementTheme;
  link_url: string | null;
  link_label: string | null;
};

/** Üst çubuğa gönderilen duyuru; `key` içerik değişince değişir (kapatma bilgisi buna bağlı). */
export type LiveAnnouncement = AnnouncementContent & { key: string };

export const DISMISSED_COOKIE = "duyuru_kapali";

// Tarih alanları Türkiye saatiyle girilir (yıl boyu UTC+3).
const date = z
  .string()
  .trim()
  .regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Tarih geçersiz.")
  .transform((v) => (v ? new Date(`${v}:00+03:00`) : null))
  .refine((d) => !d || !Number.isNaN(d.getTime()), "Tarih geçersiz.");

export const announcementSchema = z
  .object({
    emoji: z.string().trim().max(16, "Tek bir emoji gir.").transform((v) => v || "📣"),
    title: z.string().trim().min(1, "Başlık yazmalısın.").max(TITLE_MAX, `Başlık en fazla ${TITLE_MAX} karakter olabilir.`),
    body: z.string().trim().max(BODY_MAX, `Açıklama en fazla ${BODY_MAX} karakter olabilir.`),
    theme: z.enum(ANNOUNCEMENT_THEMES, "Bir renk seç."),
    link_url: z
      .string()
      .trim()
      .max(500, "Bağlantı çok uzun.")
      .regex(/^$|^\/(?![/\\])\S*$|^https:\/\/\S+$/, "Bağlantı / ile (site içi) ya da https:// ile başlamalı.")
      .transform((v) => v || null),
    link_label: z.string().trim().max(LINK_LABEL_MAX, `Düğme yazısı en fazla ${LINK_LABEL_MAX} karakter olabilir.`),
    starts_at: date,
    ends_at: date,
  })
  .refine((v) => !v.starts_at || !v.ends_at || v.ends_at > v.starts_at, "Bitiş, başlangıçtan sonra olmalı.")
  .transform((v) => ({ ...v, link_label: v.link_url ? v.link_label || "İncele" : null }));

/** Veritabanı tarihini datetime-local alanı için Türkiye saatine çevirir. */
export function toLocalInput(d: Date | null) {
  return d ? new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 16) : "";
}
