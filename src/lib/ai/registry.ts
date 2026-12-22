import "server-only";
import { sql } from "../db";
import { decryptSecret } from "../crypto";
import { ConfigError } from "../errors";
import { ClaudeProvider } from "./providers/anthropic";
import { GeminiProvider } from "./providers/gemini";
import { OpenAIProvider } from "./providers/openai";
import type { AIProvider, ProviderId } from "./types";

export function buildProvider(id: ProviderId, apiKey: string): AIProvider {
  switch (id) {
    case "gemini":
      return new GeminiProvider(apiKey);
    case "openai":
      return new OpenAIProvider(apiKey);
    case "anthropic":
      return new ClaudeProvider(apiKey);
  }
}

/** Anahtarı veritabanından çözüp sağlayıcı örneği döndürür. Anahtar asla istemciye gönderilmez. */
export async function getProvider(id: ProviderId, opts: { requireActive?: boolean } = { requireActive: true }) {
  const [row] = await sql<{ api_key_encrypted: string | null; is_active: boolean; default_model: string | null }[]>`
    select api_key_encrypted, is_active, default_model from ai_providers where id = ${id}`;
  if (!row?.api_key_encrypted) throw new ConfigError(`${id} için API anahtarı tanımlı değil.`);
  if (opts.requireActive && !row.is_active) throw new ConfigError(`${id} sağlayıcısı pasif durumda.`);
  return { provider: buildProvider(id, decryptSecret(row.api_key_encrypted)), defaultModel: row.default_model };
}
