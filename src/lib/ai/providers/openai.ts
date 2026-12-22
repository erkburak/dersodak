import "server-only";
import OpenAI from "openai";
import { classifyStatus, ProviderError, type AIProvider, type GenerateRequest, type ModelInfo } from "../types";

function kindOf(id: string): ModelInfo["kind"] {
  if (id.includes("embedding")) return "embedding";
  if (/(tts|whisper|transcribe|audio|realtime)/.test(id)) return "ses";
  if (/(dall-e|image|moderation|sora|search)/.test(id)) return "diger";
  return "metin";
}

export class OpenAIProvider implements AIProvider {
  readonly id = "openai" as const;
  readonly supportsVideoUrl = false;
  private client: OpenAI;

  constructor(apiKey: string) {
    this.client = new OpenAI({ apiKey, maxRetries: 0 });
  }

  private wrap(err: unknown): ProviderError {
    if (err instanceof ProviderError) return err;
    if (err instanceof OpenAI.APIError) return classifyStatus(err.status, `OpenAI: ${err.message}`);
    return new ProviderError(`OpenAI: ${err instanceof Error ? err.message : String(err)}`, true);
  }

  async listModels(): Promise<ModelInfo[]> {
    try {
      const out: ModelInfo[] = [];
      for await (const m of this.client.models.list()) out.push({ id: m.id, kind: kindOf(m.id) });
      return out.sort((a, b) => a.id.localeCompare(b.id));
    } catch (e) {
      throw this.wrap(e);
    }
  }

  async generate(req: GenerateRequest) {
    const messages: OpenAI.ChatCompletionMessageParam[] = [];
    if (req.system) messages.push({ role: "system", content: req.system });
    for (const m of req.messages) {
      if (typeof m.content === "string") {
        messages.push({ role: m.role, content: m.content } as OpenAI.ChatCompletionMessageParam);
      } else if (m.role === "user") {
        messages.push({
          role: "user",
          content: m.content.map((p) => {
            if (p.type === "text") return { type: "text" as const, text: p.text };
            if (p.type === "image") return { type: "image_url" as const, image_url: { url: `data:${p.mimeType};base64,${p.data}` } };
            if (p.type === "pdf") return { type: "file" as const, file: { filename: "belge.pdf", file_data: `data:application/pdf;base64,${p.data}` } };
            throw new ProviderError("OpenAI video bağlantısını girdi olarak desteklemiyor.", false);
          }),
        });
      } else {
        messages.push({ role: "assistant", content: m.content.map((p) => (p.type === "text" ? p.text : "")).join("") });
      }
    }

    const body: OpenAI.ChatCompletionCreateParamsNonStreaming = {
      model: req.model,
      messages,
      max_completion_tokens: req.maxTokens,
      ...(req.json ? { response_format: { type: "json_object" as const } } : {}),
      ...(req.temperature != null ? { temperature: req.temperature } : {}),
    };

    const call = (b: OpenAI.ChatCompletionCreateParamsNonStreaming) =>
      this.client.chat.completions.create(b, { timeout: req.timeoutMs });

    try {
      let res: OpenAI.ChatCompletion;
      try {
        res = await call(body);
      } catch (e) {
        // Akıl yürütme modelleri temperature desteklemez: parametresiz tekrar dene.
        if (e instanceof OpenAI.BadRequestError && /temperature/i.test(e.message) && "temperature" in body) {
          const { temperature: _t, ...rest } = body;
          void _t;
          res = await call(rest);
        } else throw e;
      }
      const choice = res.choices[0];
      if (choice?.message?.refusal) throw new ProviderError(`OpenAI isteği reddetti: ${choice.message.refusal}`, false);
      return {
        text: choice?.message?.content ?? "",
        inputTokens: res.usage?.prompt_tokens ?? 0,
        outputTokens: res.usage?.completion_tokens ?? 0,
        finishReason: choice?.finish_reason ?? undefined,
      };
    } catch (e) {
      throw this.wrap(e);
    }
  }

  async embed(model: string, texts: string[], timeoutMs: number) {
    try {
      const res = await this.client.embeddings.create({ model, input: texts }, { timeout: timeoutMs });
      return {
        vectors: res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding),
        inputTokens: res.usage?.prompt_tokens ?? 0,
      };
    } catch (e) {
      throw this.wrap(e);
    }
  }
}
