import "server-only";
import { getCreditCost } from "../credits";
import { sql } from "../db";
import type { OcrPlan } from "./ocr";

/** "ocr_sayfa" kredi kuralının kapsadığı sayfa sayısı. */
export const OCR_PAGES_PER_CREDIT_UNIT = 3;

export async function scannedPagesCost(count: number): Promise<number> {
  return count > 0 ? Math.ceil(count / OCR_PAGES_PER_CREDIT_UNIT) * (await getCreditCost("ocr_sayfa")) : 0;
}

export async function ocrCost(plan: OcrPlan | null): Promise<number> {
  if (!plan) return 0;
  return plan.kind === "gorsel" ? getCreditCost("ocr") : scannedPagesCost(plan.count);
}

export async function ocrMaxPages(): Promise<number> {
  const [r] = await sql<{ v: number }[]>`select (value)::text::int as v from admin_settings where key = 'ocr_max_sayfa'`;
  return r?.v ?? 120;
}
