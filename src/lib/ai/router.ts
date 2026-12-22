import "server-only";
import { sql } from "../db";
import { AppError, ConfigError } from "../errors";
import { getProvider } from "./registry";
import { getSystemPrompt } from "./prompts";
import type { TaskKey } from "./tasks";
import { ProviderError, type ChatMessage, type GenerateResult, type ProviderId, type SpeakRequest, type SpeakResult, type ThinkingLevel } from "./types";

type Route = {
  task: string;
  provider_id: ProviderId | null;
  model_id: string | null;
  fallback_provider_id: ProviderId | null;
  fallback_model_id: string | null;
  fallback_enabled: boolean;
  is_active: boolean;
  max_tokens: number;
  temperature: string | null;
  timeout_ms: number;
  max_retries: number;
  daily_limit_per_user: number | null;
  thinking_level: ThinkingLevel | null;
};

type Ctx = { task: TaskKey; userId: string | null; jobId?: string | null };

async function loadRoute(task: TaskKey): Promise<Route> {
  const [route] = await sql<Route[]>`select * from ai_task_routes where task = ${task}`;
  if (!route) throw new ConfigError("Bu özellik için yapay zekâ yönlendirmesi tanımlı değil.");
  if (!route.is_active) throw new AppError("Bu özellik şu anda yönetici tarafından kapatıldı.");
  return route;
}

async function checkDailyLimit(route: Route, userId: string | null) {
  if (!userId || !route.daily_limit_per_user) return;
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from ai_usage_logs
    where user_id = ${userId} and task = ${route.task} and success and not is_fallback
      and created_at >= date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul'`;
  if (n >= route.daily_limit_per_user) {
    throw new AppError("Bu özellik için bugünkü kullanım sınırına ulaştın. Yarın tekrar deneyebilirsin.");
  }
}

async function estimateCost(provider: string, model: string, inTok: number, outTok: number): Promise<number> {
  const [m] = await sql<{ i: string | null; o: string | null }[]>`
    select input_price_per_mtok as i, output_price_per_mtok as o from ai_models
    where provider_id = ${provider} and model_id = ${model}`;
  if (!m) return 0;
  return (inTok / 1_000_000) * Number(m.i ?? 0) + (outTok / 1_000_000) * Number(m.o ?? 0);
}

async function logUsage(
  ctx: Ctx,
  provider: string,
  model: string,
  r: { inputTokens: number; outputTokens: number; durationMs: number; success: boolean; error?: string; isFallback: boolean },
) {
  const cost = r.success || r.inputTokens ? await estimateCost(provider, model, r.inputTokens, r.outputTokens) : 0;
  await sql`
    insert into ai_usage_logs (user_id, task, provider_id, model_id, input_tokens, output_tokens, estimated_cost_usd, duration_ms, success, is_fallback, error_message, job_id)
    values (${ctx.userId}, ${ctx.task}, ${provider}, ${model}, ${r.inputTokens}, ${r.outputTokens}, ${cost}, ${r.durationMs}, ${r.success}, ${r.isFallback}, ${r.error?.slice(0, 1000) ?? null}, ${ctx.jobId ?? null})`;
}

function candidates(route: Route) {
  const list: { provider: ProviderId; model: string | null; isFallback: boolean }[] = [];
  if (route.provider_id) list.push({ provider: route.provider_id, model: route.model_id, isFallback: false });
  if (route.fallback_enabled && route.fallback_provider_id) {
    list.push({ provider: route.fallback_provider_id, model: route.fallback_model_id, isFallback: true });
  }
  if (!list.length) throw new ConfigError("Bu özellik için yapay zekâ sağlayıcısı seçilmemiş.");
  return list;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Bir görevi admin panelinde tanımlı sağlayıcı/model ile çalıştırır.
 * Hata durumunda yeniden dener, ardından yedek sağlayıcıya geçer. Her deneme maliyet kaydına yazılır.
 */
export async function runGenerate(
  ctx: Ctx,
  input: { messages: ChatMessage[]; systemSuffix?: string; json?: boolean; maxTokens?: number },
): Promise<GenerateResult & { provider: ProviderId; model: string }> {
  const route = await loadRoute(ctx.task);
  await checkDailyLimit(route, ctx.userId);
  const basePrompt = await getSystemPrompt(ctx.task);
  const system = [basePrompt, input.systemSuffix].filter(Boolean).join("\n\n") || undefined;
  const needsVideo = input.messages.some((m) => typeof m.content !== "string" && m.content.some((p) => p.type === "video"));

  let lastError: unknown = null;
  for (const c of candidates(route)) {
    let resolved: Awaited<ReturnType<typeof getProvider>>;
    try {
      resolved = await getProvider(c.provider);
    } catch (e) {
      lastError = e;
      continue;
    }
    const model = c.model ?? resolved.defaultModel;
    if (!model) {
      lastError = new ConfigError("Yönetici bu görev için henüz model seçmedi.");
      continue;
    }
    if (needsVideo && !resolved.provider.supportsVideoUrl) {
      lastError = new ConfigError(`${c.provider} video bağlantısını desteklemiyor; bu görev için Gemini seçilmeli.`);
      continue;
    }
    for (let attempt = 0; attempt <= route.max_retries; attempt++) {
      const started = Date.now();
      try {
        const res = await resolved.provider.generate({
          model,
          system,
          messages: input.messages,
          maxTokens: input.maxTokens ?? route.max_tokens,
          temperature: route.temperature == null ? null : Number(route.temperature),
          json: input.json,
          timeoutMs: route.timeout_ms,
          thinkingLevel: route.thinking_level,
        });
        if (!res.text.trim()) throw new ProviderError("Model boş yanıt döndürdü.", true);
        await logUsage(ctx, c.provider, model, {
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          durationMs: Date.now() - started,
          success: true,
          isFallback: c.isFallback,
        });
        return { ...res, provider: c.provider, model };
      } catch (e) {
        lastError = e;
        await logUsage(ctx, c.provider, model, {
          inputTokens: 0,
          outputTokens: 0,
          durationMs: Date.now() - started,
          success: false,
          error: e instanceof Error ? e.message : String(e),
          isFallback: c.isFallback,
        });
        const retryable = e instanceof ProviderError ? e.retryable : false;
        if (!retryable || attempt === route.max_retries) break;
        await sleep(800 * 2 ** attempt);
      }
    }
  }
  if (lastError instanceof ConfigError) {
    console.error(`[ai] ${ctx.task} yapılandırma eksik:`, lastError.message);
    throw new AppError("Bu özellik henüz kullanıma hazır değil; yapay zekâ ayarları tamamlanınca kullanabilirsin. Kredin iade edildi.");
  }
  if (lastError instanceof AppError) throw lastError;
  console.error(`[ai] ${ctx.task} başarısız:`, lastError instanceof Error ? lastError.message : lastError);
  throw new AppError("Yapay zekâ servisine şu anda ulaşılamıyor. Kredin iade edildi; lütfen biraz sonra tekrar dene.");
}

/**
 * Seslendirme görevi: yönetici panelinde seçilen sağlayıcı ve ses modeliyle çalışır.
 * Yeniden deneme ve yedek sağlayıcı runGenerate ile aynıdır; her deneme maliyet kaydına yazılır.
 */
export async function runSpeak(
  ctx: Ctx,
  input: Omit<SpeakRequest, "model" | "timeoutMs">,
): Promise<SpeakResult & { provider: ProviderId; model: string }> {
  const route = await loadRoute(ctx.task);
  await checkDailyLimit(route, ctx.userId);
  let lastError: unknown = null;
  for (const c of candidates(route)) {
    let resolved: Awaited<ReturnType<typeof getProvider>>;
    try {
      resolved = await getProvider(c.provider);
    } catch (e) {
      lastError = e;
      continue;
    }
    // Varsayılan model metin modelidir; seslendirmede model açıkça seçilmelidir.
    const model = c.model;
    const speak = resolved.provider.speak?.bind(resolved.provider);
    if (!model || !speak) {
      lastError = new ConfigError(!model ? "Yönetici seslendirme için model seçmedi." : `${c.provider} seslendirmeyi desteklemiyor.`);
      continue;
    }
    for (let attempt = 0; attempt <= route.max_retries; attempt++) {
      const started = Date.now();
      try {
        const res = await speak({ ...input, model, timeoutMs: route.timeout_ms });
        if (res.audio.length < 1000) throw new ProviderError("Model boş ses döndürdü.", true);
        await logUsage(ctx, c.provider, model, {
          inputTokens: res.inputTokens, outputTokens: res.outputTokens, durationMs: Date.now() - started, success: true, isFallback: c.isFallback,
        });
        return { ...res, provider: c.provider, model };
      } catch (e) {
        lastError = e;
        await logUsage(ctx, c.provider, model, {
          inputTokens: 0, outputTokens: 0, durationMs: Date.now() - started, success: false,
          error: e instanceof Error ? e.message : String(e), isFallback: c.isFallback,
        });
        const retryable = e instanceof ProviderError ? e.retryable : false;
        if (!retryable || attempt === route.max_retries) break;
        await sleep(800 * 2 ** attempt);
      }
    }
  }
  if (lastError instanceof ConfigError) {
    console.error(`[ai] ${ctx.task} yapılandırma eksik:`, lastError.message);
    throw new AppError("Seslendirme henüz kullanıma hazır değil; yapay zekâ ayarları tamamlanınca kullanabilirsin. Kredin iade edildi.");
  }
  if (lastError instanceof AppError) throw lastError;
  console.error(`[ai] ${ctx.task} başarısız:`, lastError instanceof Error ? lastError.message : lastError);
  throw new AppError("Seslendirme servisine şu anda ulaşılamıyor. Kredin iade edildi; lütfen biraz sonra tekrar dene.");
}

/** Embedding görevi tanımlı ve aktifse vektör üretir; değilse null döner (tam metin aramaya düşülür). */
export async function runEmbed(ctx: Omit<Ctx, "task">, texts: string[]): Promise<{ vectors: number[][]; model: string } | null> {
  const [route] = await sql<Route[]>`select * from ai_task_routes where task = 'embedding'`;
  if (!route?.is_active || !route.provider_id) return null;
  let resolved;
  try {
    resolved = await getProvider(route.provider_id);
  } catch {
    return null;
  }
  const model = route.model_id ?? null;
  if (!model) return null;
  const started = Date.now();
  try {
    const out: number[][] = [];
    let tokens = 0;
    for (let i = 0; i < texts.length; i += 64) {
      const r = await resolved.provider.embed(model, texts.slice(i, i + 64), route.timeout_ms);
      out.push(...r.vectors);
      tokens += r.inputTokens;
    }
    await logUsage({ ...ctx, task: "embedding" }, route.provider_id, model, {
      inputTokens: tokens, outputTokens: 0, durationMs: Date.now() - started, success: true, isFallback: false,
    });
    return { vectors: out, model };
  } catch (e) {
    await logUsage({ ...ctx, task: "embedding" }, route.provider_id, model, {
      inputTokens: 0, outputTokens: 0, durationMs: Date.now() - started, success: false,
      error: e instanceof Error ? e.message : String(e), isFallback: false,
    });
    return null;
  }
}
