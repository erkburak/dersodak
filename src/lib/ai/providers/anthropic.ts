import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { classifyStatus, ProviderError, type AIProvider, type GenerateRequest, type ModelInfo } from "../types";

export class ClaudeProvider implements AIProvider {
  readonly id = "anthropic" as const;
  readonly supportsVideoUrl = false;
  private client: Anthropic;

  constructor(apiKey: string) {
    // Yeniden deneme ve yedek sağlayıcı mantığı yönlendiricide; SDK tekrar denemesin.
    this.client = new Anthropic({ apiKey, maxRetries: 0 });
  }

  private wrap(err: unknown): ProviderError {
    if (err instanceof ProviderError) return err;
    if (err instanceof Anthropic.APIError) return classifyStatus(err.status, `Claude: ${err.message}`);
    return new ProviderError(`Claude: ${err instanceof Error ? err.message : String(err)}`, true);
  }

  async listModels(): Promise<ModelInfo[]> {
    try {
      const out: ModelInfo[] = [];
      for await (const m of this.client.models.list({ limit: 100 })) {
        out.push({ id: m.id, displayName: m.display_name, kind: "metin", contextWindow: (m as { max_input_tokens?: number }).max_input_tokens });
      }
      return out;
    } catch (e) {
      throw this.wrap(e);
    }
  }

  async generate(req: GenerateRequest) {
    try {
      const messages: Anthropic.MessageParam[] = req.messages.map((m) => ({
        role: m.role,
        content:
          typeof m.content === "string"
            ? m.content
            : m.content.map((p): Anthropic.ContentBlockParam => {
                if (p.type === "text") return { type: "text", text: p.text };
                if (p.type === "image") return { type: "image", source: { type: "base64", media_type: p.mimeType as "image/png", data: p.data } };
                if (p.type === "pdf") return { type: "document", source: { type: "base64", media_type: "application/pdf", data: p.data } };
                throw new ProviderError("Claude video bağlantısını girdi olarak desteklemiyor.", false);
              }),
      }));
      const system = req.json
        ? `${req.system ?? ""}\n\nYanıtını yalnızca geçerli JSON olarak ver; JSON dışında metin, açıklama veya kod bloğu ekleme.`.trim()
        : req.system;

      // Güncel Claude modelleri temperature/top_p kabul etmediği için gönderilmez.
      // Uzun çıktılarda HTTP zaman aşımına düşmemek için akış (stream) kullanılır.
      const stream = this.client.messages.stream(
        { model: req.model, max_tokens: req.maxTokens, system, messages },
        { timeout: req.timeoutMs },
      );
      const msg = await stream.finalMessage();

      if (msg.stop_reason === "refusal") {
        // Yönlendiricinin yedek sağlayıcıya geçebilmesi için hata say.
        throw new ProviderError("Claude bu isteği güvenlik nedeniyle yanıtlamadı.", false);
      }
      const text = msg.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
      return {
        text,
        inputTokens: msg.usage.input_tokens + (msg.usage.cache_read_input_tokens ?? 0) + (msg.usage.cache_creation_input_tokens ?? 0),
        outputTokens: msg.usage.output_tokens,
        finishReason: msg.stop_reason ?? undefined,
      };
    } catch (e) {
      throw this.wrap(e);
    }
  }

  async embed(): Promise<never> {
    throw new ProviderError("Anthropic embedding API sunmuyor. Embedding görevi için Gemini veya OpenAI seç.", false);
  }
}
