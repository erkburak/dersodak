"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { actionAdmin } from "@/lib/auth";
import { encryptSecret, maskHint } from "@/lib/crypto";
import { getProvider } from "@/lib/ai/registry";
import { PROVIDER_IDS, type ProviderId } from "@/lib/ai/types";
import { TASK_KEYS } from "@/lib/ai/tasks";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { announcementSchema } from "@/lib/announcement-form";

const providerId = z.enum(PROVIDER_IDS as [ProviderId, ...ProviderId[]]);

async function audit(adminId: string, action: string, target: string, details: Record<string, unknown> = {}) {
  await sql`insert into admin_audit_logs (admin_id, action, target, details) values (${adminId}, ${action}, ${target}, ${sql.json(details as never)})`;
}

function errText(e: unknown) {
  return e instanceof Error ? e.message.slice(0, 300) : "Bilinmeyen hata";
}

// ---------------- Sağlayıcılar ----------------

export async function saveProviderKey(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const id = providerId.safeParse(form.get("provider"));
  const key = String(form.get("apiKey") ?? "").trim();
  if (!id.success) return fail("Geçersiz sağlayıcı.");
  if (key.length < 20 || /\s/.test(key)) return fail("API anahtarı geçersiz görünüyor.");
  await sql`
    update ai_providers set api_key_encrypted = ${encryptSecret(key)}, api_key_hint = ${maskHint(key)},
      last_tested_at = null, last_test_ok = null, last_test_message = null, updated_at = now()
    where id = ${id.data}`;
  await audit(admin.id, "api_anahtari_kaydet", id.data);
  revalidatePath("/yonetim/yapay-zeka");
  return ok("Anahtar şifrelenerek kaydedildi. Şimdi bağlantıyı test edebilirsin.");
}

export async function deleteProviderKey(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const id = providerId.parse(form.get("provider"));
  await sql`update ai_providers set api_key_encrypted = null, api_key_hint = null, is_active = false, last_test_ok = null, last_test_message = null, updated_at = now() where id = ${id}`;
  await audit(admin.id, "api_anahtari_sil", id);
  revalidatePath("/yonetim/yapay-zeka");
  return ok("Anahtar silindi ve sağlayıcı pasife alındı.");
}

export async function setProviderActive(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const id = providerId.parse(form.get("provider"));
  const active = form.get("active") === "true";
  const [row] = await sql<{ api_key_encrypted: string | null }[]>`select api_key_encrypted from ai_providers where id = ${id}`;
  if (active && !row?.api_key_encrypted) return fail("Önce API anahtarı girmelisin.");
  await sql`update ai_providers set is_active = ${active}, updated_at = now() where id = ${id}`;
  await audit(admin.id, active ? "saglayici_aktif" : "saglayici_pasif", id);
  revalidatePath("/yonetim/yapay-zeka");
  return ok(active ? "Sağlayıcı aktif." : "Sağlayıcı pasif.");
}

export async function setDefaultModel(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const id = providerId.parse(form.get("provider"));
  const model = String(form.get("model") ?? "").trim() || null;
  await sql`update ai_providers set default_model = ${model}, updated_at = now() where id = ${id}`;
  await audit(admin.id, "varsayilan_model", id, { model });
  revalidatePath("/yonetim/yapay-zeka");
  return ok("Varsayılan model kaydedildi.");
}

/** Bağlantı testi tamamen sunucu tarafında: model listesi + (varsa) varsayılan modelle kısa istek. */
export async function testProvider(_: ActionState, form: FormData): Promise<ActionState> {
  await actionAdmin();
  const id = providerId.parse(form.get("provider"));
  const started = Date.now();
  let message: string;
  let success = false;
  try {
    const { provider, defaultModel } = await getProvider(id, { requireActive: false });
    const models = await provider.listModels();
    message = `Bağlantı başarılı. ${models.length} model erişilebilir.`;
    if (defaultModel) {
      await provider.generate({
        model: defaultModel,
        messages: [{ role: "user", content: "Yalnızca 'tamam' yaz." }],
        maxTokens: 512,
        timeoutMs: 60000,
      });
      message += ` Varsayılan model (${defaultModel}) yanıt verdi.`;
    }
    message += ` (${Date.now() - started} ms)`;
    success = true;
  } catch (e) {
    message = `Bağlantı başarısız: ${errText(e)}`;
  }
  await sql`update ai_providers set last_tested_at = now(), last_test_ok = ${success}, last_test_message = ${message} where id = ${id}`;
  revalidatePath("/yonetim/yapay-zeka");
  return success ? ok(message) : fail(message);
}

// ---------------- Model kataloğu ----------------

export async function syncModels(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const id = providerId.parse(form.get("provider"));
  try {
    const { provider } = await getProvider(id, { requireActive: false });
    const models = await provider.listModels();
    for (const m of models) {
      await sql`
        insert into ai_models (provider_id, model_id, display_name, kind, context_window, source)
        values (${id}, ${m.id}, ${m.displayName ?? null}, ${m.kind}, ${m.contextWindow ?? null}, 'api')
        on conflict (provider_id, model_id) do update set display_name = excluded.display_name,
          kind = excluded.kind, context_window = coalesce(excluded.context_window, ai_models.context_window), updated_at = now()`;
    }
    await audit(admin.id, "model_listesi_guncelle", id, { count: models.length });
    revalidatePath("/yonetim/yapay-zeka", "layout");
    return ok(`${models.length} model sağlayıcıdan alındı. Fiyatları Model kataloğu sayfasından girebilirsin.`);
  } catch (e) {
    return fail(`Model listesi alınamadı: ${errText(e)}`);
  }
}

export async function addManualModel(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const parsed = z
    .object({
      provider: providerId,
      modelId: z.string().trim().min(2).max(120).regex(/^[\w.\-:/@]+$/, "Model ID yalnızca harf, rakam ve - _ . : / @ içerebilir."),
      kind: z.enum(["metin", "embedding", "ses", "diger"]),
    })
    .safeParse({ provider: form.get("provider"), modelId: form.get("modelId"), kind: form.get("kind") });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Geçersiz giriş.");
  await sql`
    insert into ai_models (provider_id, model_id, kind, source) values (${parsed.data.provider}, ${parsed.data.modelId}, ${parsed.data.kind}, 'manuel')
    on conflict (provider_id, model_id) do update set is_enabled = true, updated_at = now()`;
  await audit(admin.id, "manuel_model_ekle", parsed.data.provider, { model: parsed.data.modelId });
  revalidatePath("/yonetim/yapay-zeka", "layout");
  return ok("Model kataloğa eklendi.");
}

export async function updateModel(_: ActionState, form: FormData): Promise<ActionState> {
  await actionAdmin();
  const price = z.union([z.literal(""), z.coerce.number().min(0).max(10000)]);
  const parsed = z
    .object({ id: z.string().uuid(), input: price, output: price, enabled: z.boolean(), vision: z.boolean() })
    .safeParse({
      id: form.get("id"),
      input: form.get("input") ?? "",
      output: form.get("output") ?? "",
      enabled: form.get("enabled") === "on",
      vision: form.get("vision") === "on",
    });
  if (!parsed.success) return fail("Fiyatlar geçerli bir sayı olmalı.");
  const d = parsed.data;
  await sql`
    update ai_models set input_price_per_mtok = ${d.input === "" ? null : d.input}, output_price_per_mtok = ${d.output === "" ? null : d.output},
      is_enabled = ${d.enabled}, supports_vision = ${d.vision}, updated_at = now() where id = ${d.id}`;
  revalidatePath("/yonetim/yapay-zeka/modeller");
  return ok("Kaydedildi.");
}

export async function deleteModel(_: ActionState, form: FormData): Promise<ActionState> {
  await actionAdmin();
  const id = z.string().uuid().parse(form.get("id"));
  await sql`delete from ai_models where id = ${id}`;
  revalidatePath("/yonetim/yapay-zeka/modeller");
  return ok("Model katalogdan kaldırıldı.");
}

// ---------------- Görev yönlendirme ----------------

export async function updateRoute(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const optProvider = z.union([z.literal(""), providerId]).transform((v) => (v === "" ? null : v));
  const optText = z.string().trim().max(120).transform((v) => (v === "" ? null : v));
  const parsed = z
    .object({
      task: z.enum(TASK_KEYS as [string, ...string[]]),
      provider: optProvider,
      model: optText,
      fallbackProvider: optProvider,
      fallbackModel: optText,
      fallbackEnabled: z.boolean(),
      active: z.boolean(),
      maxTokens: z.coerce.number().int().min(64).max(128000),
      temperature: z.union([z.literal(""), z.coerce.number().min(0).max(2)]),
      timeoutSec: z.coerce.number().int().min(5).max(600),
      retries: z.coerce.number().int().min(0).max(5),
      dailyLimit: z.union([z.literal(""), z.coerce.number().int().min(1).max(100000)]),
      thinkingLevel: z.enum(["", "low", "medium", "high"]),
    })
    .safeParse({
      task: form.get("task"),
      provider: form.get("provider") ?? "",
      model: form.get("model") ?? "",
      fallbackProvider: form.get("fallbackProvider") ?? "",
      fallbackModel: form.get("fallbackModel") ?? "",
      fallbackEnabled: form.get("fallbackEnabled") === "on",
      active: form.get("active") === "on",
      maxTokens: form.get("maxTokens"),
      temperature: form.get("temperature") ?? "",
      timeoutSec: form.get("timeoutSec"),
      retries: form.get("retries"),
      dailyLimit: form.get("dailyLimit") ?? "",
      thinkingLevel: form.get("thinkingLevel") ?? "",
    });
  if (!parsed.success) return fail(`Geçersiz değer: ${parsed.error.issues[0]?.path.join(".")} — ${parsed.error.issues[0]?.message}`);
  const d = parsed.data;
  if (d.active && (!d.provider || !d.model)) return fail("Aktif bir görev için sağlayıcı ve model seçmelisin.");
  if (d.fallbackEnabled && (!d.fallbackProvider || !d.fallbackModel)) return fail("Yedek sağlayıcı için sağlayıcı ve model seçmelisin.");
  if (d.task === "embedding" && d.provider === "anthropic") return fail("Anthropic embedding sunmuyor; Gemini veya OpenAI seç.");
  await sql`
    update ai_task_routes set provider_id = ${d.provider}, model_id = ${d.model}, fallback_provider_id = ${d.fallbackProvider},
      fallback_model_id = ${d.fallbackModel}, fallback_enabled = ${d.fallbackEnabled}, is_active = ${d.active},
      max_tokens = ${d.maxTokens}, temperature = ${d.temperature === "" ? null : d.temperature}, timeout_ms = ${d.timeoutSec * 1000},
      max_retries = ${d.retries}, daily_limit_per_user = ${d.dailyLimit === "" ? null : d.dailyLimit},
      thinking_level = ${d.thinkingLevel === "" ? null : d.thinkingLevel}, updated_at = now()
    where task = ${d.task}`;
  await audit(admin.id, "gorev_yonlendirme", d.task, d);
  revalidatePath("/yonetim/yapay-zeka/gorevler");
  return ok("Görev ayarları kaydedildi.");
}

// ---------------- Promptlar ----------------

export async function savePromptVersion(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const task = z.enum(TASK_KEYS as [string, ...string[]]).parse(form.get("task"));
  const prompt = String(form.get("prompt") ?? "").trim();
  const note = String(form.get("note") ?? "").trim().slice(0, 200) || null;
  if (prompt.length < 20) return fail("Prompt çok kısa.");
  if (prompt.length > 30000) return fail("Prompt 30.000 karakteri geçemez.");
  await sql.begin(async (tx) => {
    const [tpl] = await tx<{ id: string }[]>`select id from ai_prompt_templates where task = ${task} for update`;
    const [{ next }] = await tx<{ next: number }[]>`select coalesce(max(version),0)::int + 1 as next from ai_prompt_versions where template_id = ${tpl.id}`;
    const [v] = await tx<{ id: string }[]>`
      insert into ai_prompt_versions (template_id, version, system_prompt, note, created_by)
      values (${tpl.id}, ${next}, ${prompt}, ${note}, ${admin.id}) returning id`;
    await tx`update ai_prompt_templates set active_version_id = ${v.id}, updated_at = now() where id = ${tpl.id}`;
  });
  await audit(admin.id, "prompt_surum", task);
  revalidatePath(`/yonetim/yapay-zeka/promptlar/${task}`);
  return ok("Yeni sürüm kaydedildi ve etkinleştirildi.");
}

export async function activatePromptVersion(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const task = z.enum(TASK_KEYS as [string, ...string[]]).parse(form.get("task"));
  const versionId = z.string().uuid().parse(form.get("versionId"));
  const res = await sql`
    update ai_prompt_templates t set active_version_id = v.id, updated_at = now()
    from ai_prompt_versions v where v.id = ${versionId} and v.template_id = t.id and t.task = ${task}`;
  if (!res.count) return fail("Sürüm bulunamadı.");
  await audit(admin.id, "prompt_geri_al", task, { versionId });
  revalidatePath(`/yonetim/yapay-zeka/promptlar/${task}`);
  return ok("Bu sürüm etkinleştirildi.");
}

// ---------------- Kredi & ayarlar ----------------

export async function updateCreditRule(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const parsed = z
    .object({ task: z.string().min(1), cost: z.coerce.number().int().min(0).max(10000), active: z.boolean() })
    .safeParse({ task: form.get("task"), cost: form.get("cost"), active: form.get("active") === "on" });
  if (!parsed.success) return fail("Geçersiz kredi değeri.");
  await sql`update credit_rules set cost = ${parsed.data.cost}, is_active = ${parsed.data.active}, updated_at = now() where task = ${parsed.data.task}`;
  await audit(admin.id, "kredi_kurali", parsed.data.task, parsed.data);
  revalidatePath("/yonetim/krediler");
  return ok("Kaydedildi.");
}

export async function updateSignupBonus(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const value = z.coerce.number().int().min(0).max(100000).safeParse(form.get("value"));
  if (!value.success) return fail("Geçersiz değer.");
  await sql`insert into admin_settings (key, value) values ('kayit_bonusu', ${sql.json(value.data)}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
  await audit(admin.id, "kayit_bonusu", "admin_settings", { value: value.data });
  revalidatePath("/yonetim/krediler");
  return ok("Hoş geldin kredisi güncellendi.");
}

// ---------------- Kullanıcılar ----------------

export async function adjustUserCredits(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const parsed = z
    .object({ userId: z.string().uuid(), amount: z.coerce.number().int().min(-100000).max(100000).refine((n) => n !== 0, "Miktar 0 olamaz."), desc: z.string().trim().min(3).max(200) })
    .safeParse({ userId: form.get("userId"), amount: form.get("amount"), desc: form.get("desc") });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Geçersiz giriş.");
  try {
    const [r] = await sql<{ b: number }[]>`select admin_adjust_credits(${parsed.data.userId}, ${parsed.data.amount}, ${admin.id}, ${parsed.data.desc}) as b`;
    await audit(admin.id, "kredi_duzenle", parsed.data.userId, parsed.data);
    revalidatePath(`/yonetim/kullanicilar/${parsed.data.userId}`);
    return ok(`Yeni bakiye: ${r.b} kredi.`);
  } catch {
    return fail("Bakiye sıfırın altına düşemez.");
  }
}

export async function setUserStatus(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const userId = z.string().uuid().parse(form.get("userId"));
  if (userId === admin.id) return fail("Kendi hesabını değiştiremezsin.");
  const field = form.get("field");
  const value = form.get("value");
  if (field === "active") {
    await sql`update profiles set is_active = ${value === "true"} where id = ${userId}`;
  } else if (field === "role" && (value === "admin" || value === "user")) {
    await sql`update profiles set role = ${value} where id = ${userId}`;
  } else if (field === "plan" && (value === "ucretsiz" || value === "premium")) {
    await sql`update profiles set plan_slug = ${value} where id = ${userId}`;
  } else return fail("Geçersiz işlem.");
  await audit(admin.id, `kullanici_${field}`, userId, { value });
  revalidatePath(`/yonetim/kullanicilar/${userId}`);
  return ok("Güncellendi.");
}

// ---------------- Oyunlaştırma ----------------

export async function updateGamificationRules(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const { RULE_DEFAULTS } = await import("@/lib/gamification/rules");
  const limits: Partial<Record<string, [number, number]>> = {
    lig_grup_boyutu: [5, 100],
    lig_yukselme_yuzde: [0, 50],
    lig_dusme_yuzde: [0, 50],
    gorev_kart_sayisi: [1, 200],
    gorev_soru_sayisi: [1, 200],
  };
  const values: Record<string, number> = {};
  for (const key of Object.keys(RULE_DEFAULTS)) {
    const [min, max] = limits[key] ?? [0, 10000];
    const v = z.coerce.number().int().min(min).max(max).safeParse(form.get(key));
    if (!v.success) return fail(`Geçersiz değer: ${key} (${min}–${max} arası tam sayı olmalı).`);
    values[key] = v.data;
  }
  await sql.begin(async (tx) => {
    for (const [key, value] of Object.entries(values)) {
      await tx`insert into admin_settings (key, value) values (${key}, ${tx.json(value)}) on conflict (key) do update set value = excluded.value, updated_at = now()`;
    }
  });
  await audit(admin.id, "oyunlastirma_kurallari", "admin_settings", values);
  revalidatePath("/yonetim/oyunlastirma");
  return ok("Puan ve lig kuralları kaydedildi. Yeni değerler hemen geçerli olur.");
}

export async function updateBadges(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const ids = form.getAll("id").map(String).filter((id) => z.string().uuid().safeParse(id).success);
  if (!ids.length) return fail("Güncellenecek rozet bulunamadı.");
  const rows: { id: string; points: number; active: boolean }[] = [];
  for (const id of ids) {
    const points = z.coerce.number().int().min(0).max(1000).safeParse(form.get(`puan_${id}`));
    if (!points.success) return fail("Rozet puanı 0–1000 arası tam sayı olmalı.");
    rows.push({ id, points: points.data, active: form.get(`aktif_${id}`) === "on" });
  }
  await sql.begin(async (tx) => {
    for (const r of rows) await tx`update achievements set points = ${r.points}, is_active = ${r.active} where id = ${r.id}`;
  });
  await audit(admin.id, "rozetler_guncelle", "achievements", { count: rows.length });
  revalidatePath("/yonetim/oyunlastirma");
  return ok("Rozetler kaydedildi. Puan değişiklikleri yeni kazanılan rozetlere uygulanır.");
}

// ---------------- Duyurular ----------------

function refreshAnnouncements() {
  revalidatePath("/yonetim/duyurular");
  revalidatePath("/panel", "layout");
}

export async function saveAnnouncement(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const id = z.string().uuid().nullable().safeParse(form.get("id") || null);
  if (!id.success) return fail("Duyuru bulunamadı.");
  const text = (k: string) => String(form.get(k) ?? "");
  const parsed = announcementSchema.safeParse({
    emoji: text("emoji"), title: text("title"), body: text("body"), theme: text("theme"),
    link_url: text("link_url"), link_label: text("link_label"), starts_at: text("starts_at"), ends_at: text("ends_at"),
  });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const values = parsed.data;
  const [row] = id.data
    ? await sql<{ id: string }[]>`update announcements set ${sql(values)}, updated_at = now() where id = ${id.data} returning id`
    : await sql<{ id: string }[]>`insert into announcements ${sql(values)} returning id`;
  if (!row) return fail("Duyuru bulunamadı; silinmiş olabilir.");
  await audit(admin.id, id.data ? "duyuru_guncelle" : "duyuru_ekle", row.id, { title: values.title });
  refreshAnnouncements();
  return ok(id.data ? "Duyuru güncellendi." : "Duyuru eklendi.");
}

export async function setAnnouncementActive(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const id = z.string().uuid().parse(form.get("id"));
  const active = form.get("active") === "true";
  await sql`update announcements set is_active = ${active} where id = ${id}`;
  await audit(admin.id, active ? "duyuru_ac" : "duyuru_kapat", id);
  refreshAnnouncements();
  return ok(active ? "Duyuru açıldı." : "Duyuru kapatıldı.");
}

export async function deleteAnnouncement(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await actionAdmin();
  const id = z.string().uuid().parse(form.get("id"));
  const [row] = await sql<{ title: string }[]>`delete from announcements where id = ${id} returning title`;
  if (row) await audit(admin.id, "duyuru_sil", id, { title: row.title });
  refreshAnnouncements();
  return ok("Duyuru silindi.");
}
