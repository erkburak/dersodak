export type ProviderId = "gemini" | "openai" | "anthropic";

export const PROVIDER_IDS: ProviderId[] = ["gemini", "openai", "anthropic"];

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic Claude",
};

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image"; mimeType: string; data: string } // base64
  | { type: "pdf"; data: string } // base64
  /** Herkese açık video bağlantısı (ör. YouTube). Yalnızca `supportsVideoUrl` olan sağlayıcılar işler. */
  | { type: "video"; url: string; startSec?: number; endSec?: number; layers?: ("transcript" | "audio" | "frames")[] };

export type ThinkingLevel = "low" | "medium" | "high";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string | ContentPart[];
};

export type GenerateRequest = {
  model: string;
  system?: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature?: number | null;
  json?: boolean;
  timeoutMs: number;
  /** Destekleyen modellerde düşünme miktarı; düşünme token'ları çıktı olarak faturalanır. */
  thinkingLevel?: ThinkingLevel | null;
};

export type GenerateResult = {
  text: string;
  inputTokens: number;
  outputTokens: number;
  finishReason?: string;
};

/** Seslendirme: konuşmacı adları `voices` içindeki adlarla eşleşir. */
export type SpeakRequest = {
  model: string;
  segments: { speaker: string; text: string }[];
  voices: { speaker: string; voice: string; style?: string }[];
  timeoutMs: number;
};

export type SpeakResult = {
  /** MP3 (audio/mpeg) */
  audio: Buffer;
  inputTokens: number;
  outputTokens: number;
};

export type EmbedResult = {
  vectors: number[][];
  inputTokens: number;
};

export type ModelInfo = {
  id: string;
  displayName?: string;
  kind: "metin" | "embedding" | "ses" | "diger";
  contextWindow?: number;
};

/** Sağlayıcıya özgü hataları ortak biçime çeviren hata türü. */
export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

/** Tüm sağlayıcıların uyguladığı ortak arayüz. Uygulamanın geri kalanı yalnızca bunu bilir. */
export interface AIProvider {
  readonly id: ProviderId;
  /** Video bağlantısını doğrudan girdi olarak kabul ediyor mu? */
  readonly supportsVideoUrl: boolean;
  listModels(): Promise<ModelInfo[]>;
  generate(req: GenerateRequest): Promise<GenerateResult>;
  embed(model: string, texts: string[], timeoutMs: number): Promise<EmbedResult>;
  /** Metni sese çevirir; desteklemeyen sağlayıcılarda tanımlı değildir. */
  speak?(req: SpeakRequest): Promise<SpeakResult>;
}

export function classifyStatus(status: number | undefined, message: string): ProviderError {
  const retryable = status === undefined || status === 408 || status === 409 || status === 429 || status >= 500;
  return new ProviderError(message, retryable, status);
}
