import "server-only";
import type postgres from "postgres";
import { sql } from "../db";

export type Db = postgres.Sql | postgres.TransactionSql;

/** Yönetimden değiştirilebilen puan ve lig kuralları (admin_settings). */
export const RULE_DEFAULTS = {
  puan_quiz_dogru: 2,
  puan_quiz_tamamlama: 5,
  puan_quiz_gunluk_sinir: 150,
  puan_kart_tekrar: 1,
  puan_kart_gunluk_sinir: 60,
  puan_gunluk_hedef: 20,
  puan_gunluk_gorevler: 25,
  gorev_kart_sayisi: 10,
  gorev_soru_sayisi: 10,
  puan_yarisma_galibiyet: 30,
  puan_yarisma_beraberlik: 20,
  puan_yarisma_katilim: 10,
  puan_yarisma_gunluk_sinir: 10,
  lig_grup_boyutu: 30,
  lig_yukselme_yuzde: 20,
  lig_dusme_yuzde: 20,
  lig_yukselme_min_puan: 50,
};
export type RuleKey = keyof typeof RULE_DEFAULTS;
export type Rules = Record<RuleKey, number>;

export const RULE_LABELS: Record<RuleKey, { label: string; group: "Puanlar" | "Günlük görevler" | "Yarışmalar" | "Ligler"; hint?: string }> = {
  puan_quiz_dogru: { label: "Quizde doğru cevap başına", group: "Puanlar", hint: "Her quizin yalnızca ilk çözümü puan kazandırır." },
  puan_quiz_tamamlama: { label: "Quiz bitirme", group: "Puanlar" },
  puan_quiz_gunluk_sinir: { label: "Quizlerden günlük en fazla", group: "Puanlar" },
  puan_kart_tekrar: { label: "Bilgi kartı tekrarı başına", group: "Puanlar" },
  puan_kart_gunluk_sinir: { label: "Kartlardan günlük en fazla", group: "Puanlar" },
  puan_gunluk_hedef: { label: "Günlük çalışma hedefini tamamlama", group: "Günlük görevler" },
  puan_gunluk_gorevler: { label: "Üç günlük görevin hepsini bitirme (bonus)", group: "Günlük görevler" },
  gorev_kart_sayisi: { label: "Kart görevi: tekrar edilecek kart sayısı", group: "Günlük görevler" },
  gorev_soru_sayisi: { label: "Soru görevi: çözülecek soru sayısı", group: "Günlük görevler" },
  puan_yarisma_galibiyet: { label: "Yarışma galibiyeti", group: "Yarışmalar" },
  puan_yarisma_beraberlik: { label: "Yarışma beraberliği", group: "Yarışmalar" },
  puan_yarisma_katilim: { label: "Yarışmaya katılım (yenilgi)", group: "Yarışmalar" },
  puan_yarisma_gunluk_sinir: { label: "Puan veren günlük yarışma sayısı", group: "Yarışmalar" },
  lig_grup_boyutu: { label: "Lig grubundaki en fazla kişi", group: "Ligler" },
  lig_yukselme_yuzde: { label: "Üst lige çıkan (%)", group: "Ligler" },
  lig_dusme_yuzde: { label: "Alt lige düşen (%)", group: "Ligler", hint: "Hafta boyunca hiç puan almayanlar da düşer (Bronz hariç)." },
  lig_yukselme_min_puan: { label: "Yükselmek için en az puan", group: "Ligler" },
};

export async function getRules(db: Db = sql): Promise<Rules> {
  const rows = await db<{ key: string; v: number }[]>`
    select key, (value)::text::int as v from admin_settings where key = any(${Object.keys(RULE_DEFAULTS)})`;
  const rules = { ...RULE_DEFAULTS };
  for (const r of rows) if (r.key in rules && Number.isFinite(r.v)) rules[r.key as RuleKey] = r.v;
  return rules;
}
