import "server-only";
import { ApiError, GoogleGenAI, ThinkingLevel, type Content, type Part, type ThinkingConfig } from "@google/genai";
import { classifyStatus, ProviderError, type AIProvider, type ContentPart, type GenerateRequest, type GenerateResult, type ModelInfo, type SpeakRequest, type SpeakResult, type ThinkingLevel as Level } from "../types";

/**
 * Düşünme ayarı model ailesine göre: Gemini 3+ seviye, 2.5 bütçe alır; diğerlerinde gönderilmez.
 * (Desteklemeyen modele göndermek isteği hatayla sonuçlandırır.)
 */
function thinkingFor(model: string, level: Level | null | undefined): ThinkingConfig | undefined {
  if (!level) return undefined;
  const m = model.match(/^gemini-(\d+(?:\.\d+)?)/);
  if (!m) return undefined;
  const version = Number(m[1]);
  if (version >= 3) return { thinkingLevel: { low: ThinkingLevel.LOW, medium: ThinkingLevel.MEDIUM, high: ThinkingLevel.HIGH }[level] };
  if (version >= 2.5) return { thinkingBudget: { low: 1024, medium: 4096, high: -1 }[level] };
  return undefined;
}

const hasVideo = (req: GenerateRequest) => req.messages.some((m) => typeof m.content !== "string" && m.content.some((p) => p.type === "video"));

export class GeminiProvider implements AIProvider {
  readonly id = "gemini" as const;
  readonly supportsVideoUrl = true;
  private client: GoogleGenAI;
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
    this.client = new GoogleGenAI({ apiKey });
  }

  private wrap(err: unknown): ProviderError {
    if (err instanceof ProviderError) return err;
    if (err instanceof ApiError) return classifyStatus(err.status, `Gemini: ${err.message}`);
    return new ProviderError(`Gemini: ${err instanceof Error ? err.message : String(err)}`, true);
  }

  async listModels(): Promise<ModelInfo[]> {
    try {
      const out: ModelInfo[] = [];
      const pager = await this.client.models.list({ config: { pageSize: 200 } });
      for await (const m of pager) {
        const id = (m.name ?? "").replace(/^models\//, "");
        if (!id) continue;
        const actions = m.supportedActions ?? [];
        const kind: ModelInfo["kind"] = actions.includes("embedContent")
          ? "embedding"
          : /-tts\b|-tts-/.test(id)
            ? "ses"
            : actions.includes("generateContent")
            ? "metin"
            : "diger";
        out.push({ id, displayName: m.displayName, kind, contextWindow: m.inputTokenLimit });
      }
      return out;
    } catch (e) {
      throw this.wrap(e);
    }
  }

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    if (hasVideo(req)) return this.generateWithVideo(req);
    const contents: Content[] = req.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts:
        typeof m.content === "string"
          ? [{ text: m.content }]
          : m.content.map((p): Part => {
              if (p.type === "text") return { text: p.text };
              if (p.type === "image") return { inlineData: { mimeType: p.mimeType, data: p.data } };
              if (p.type === "pdf") return { inlineData: { mimeType: "application/pdf", data: p.data } };
              return { fileData: { fileUri: p.url } };
            }),
    }));
    try {
      const res = await this.client.models.generateContent({
        model: req.model,
        contents,
        config: {
          systemInstruction: req.system,
          maxOutputTokens: req.maxTokens,
          ...(req.temperature != null ? { temperature: req.temperature } : {}),
          ...(req.json ? { responseMimeType: "application/json" } : {}),
          ...(thinkingFor(req.model, req.thinkingLevel) ? { thinkingConfig: thinkingFor(req.model, req.thinkingLevel) } : {}),
          httpOptions: { timeout: req.timeoutMs },
        },
      });
      const usage = res.usageMetadata;
      const finish = res.candidates?.[0]?.finishReason;
      if (!res.text && finish && finish !== "STOP" && finish !== "MAX_TOKENS") {
        throw new ProviderError(`Gemini yanıt üretmedi (${finish}).`, false);
      }
      return {
        text: res.text ?? "",
        inputTokens: usage?.promptTokenCount ?? 0,
        // Düşünme token'ları da çıktı olarak faturalanır.
        outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
        finishReason: finish,
      };
    } catch (e) {
      throw this.wrap(e);
    }
  }

  /**
   * Video bağlantısı içeren istekler Interactions API ile gönderilir. Videonun yalnızca istenen
   * katmanları (varsayılan: zaman damgalı döküm) işlenir; video indirilmez.
   */
  private async generateWithVideo(req: GenerateRequest): Promise<GenerateResult> {
    if (req.messages.length !== 1 || req.messages[0].role !== "user" || typeof req.messages[0].content === "string") {
      throw new ProviderError("Video istekleri tek bir kullanıcı mesajıyla gönderilmeli.", false);
    }
    const input = req.messages[0].content.map((p: ContentPart) => {
      if (p.type === "text") return { type: "text" as const, text: p.text };
      if (p.type === "image") return { type: "image" as const, data: p.data, mime_type: p.mimeType as "image/png" };
      if (p.type === "pdf") throw new ProviderError("Video ve PDF aynı istekte gönderilemez.", false);
      return {
        type: "video" as const,
        uri: p.url,
        processing: {
          type: "static" as const,
          content_layers: p.layers ?? ["transcript"],
          ...(p.startSec != null ? { start_offset: `${p.startSec}s` } : {}),
          ...(p.endSec != null ? { end_offset: `${p.endSec}s` } : {}),
        },
      };
    });
    const thinking = thinkingFor(req.model, req.thinkingLevel);
    try {
      const it = await this.client.interactions.create(
        {
          model: req.model,
          input,
          ...(req.system ? { system_instruction: req.system } : {}),
          generation_config: {
            max_output_tokens: req.maxTokens,
            ...(req.temperature != null ? { temperature: req.temperature } : {}),
            ...(thinking?.thinkingLevel && req.thinkingLevel ? { thinking_level: req.thinkingLevel } : {}),
          },
        },
        { timeout_ms: req.timeoutMs },
      );
      if (it.status !== "completed" && it.status !== "incomplete") {
        const detail = it.errors?.map((e) => e.message).filter(Boolean).join("; ");
        throw new ProviderError(`Gemini video işlenemedi (${it.status}${detail ? `: ${detail}` : ""}).`, it.status === "failed");
      }
      const u = it.usage;
      return {
        text: it.output_text ?? "",
        inputTokens: (u?.total_input_tokens ?? 0) + (u?.total_tool_use_tokens ?? 0),
        outputTokens: (u?.total_output_tokens ?? 0) + (u?.total_thought_tokens ?? 0),
        finishReason: it.status === "incomplete" ? "MAX_TOKENS" : "STOP",
      };
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      const err = e as { status?: number; message?: string };
      if (typeof err.status === "number") throw classifyStatus(err.status, `Gemini: ${err.message ?? "video isteği başarısız"}`);
      throw this.wrap(e);
    }
  }

  /** Seslendirme (Interactions API, v1beta). Tek konuşmacıda tek ses; iki konuşmacıda her satır konuşmacısıyla işaretlenir. */
  async speak(req: SpeakRequest): Promise<SpeakResult> {
    const tts = new GoogleGenAI({ apiKey: this.apiKey, httpOptions: { apiVersion: "v1beta" } });
    const multi = req.voices.length > 1;
    const styles = new Map(req.voices.map((v) => [v.speaker, v.style]));
    const input = req.segments.map((s) => {
      const style = styles.get(s.speaker);
      return {
        type: "text" as const,
        text: s.text,
        annotations: [{ type: "speech_metadata" as const, ...(multi ? { speaker: s.speaker } : {}), ...(style ? { style } : {}) }],
      };
    });
    try {
      const it = await tts.interactions.create(
        {
          model: req.model,
          input,
          response_format: { type: "audio", mime_type: "audio/mp3" },
          generation_config: {
            speech_config: multi ? { speakers: req.voices.map((v) => ({ speaker: v.speaker, voice: v.voice })) } : [{ voice: req.voices[0].voice }],
          },
        },
        { timeout_ms: req.timeoutMs },
      );
      if (it.status !== "completed") {
        const detail = it.errors?.map((e) => e.message).filter(Boolean).join("; ");
        throw new ProviderError(`Gemini seslendirme tamamlanamadı (${it.status}${detail ? `: ${detail}` : ""}).`, it.status === "failed");
      }
      const data = it.output_audio?.data;
      if (!data) throw new ProviderError("Gemini ses verisi döndürmedi.", true);
      const u = it.usage;
      return { audio: Buffer.from(data, "base64"), inputTokens: u?.total_input_tokens ?? 0, outputTokens: u?.total_output_tokens ?? 0 };
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      const err = e as { status?: number; message?: string };
      if (typeof err.status === "number") throw classifyStatus(err.status, `Gemini: ${err.message ?? "seslendirme isteği başarısız"}`);
      throw this.wrap(e);
    }
  }

  async embed(model: string, texts: string[], timeoutMs: number) {
    try {
      const res = await this.client.models.embedContent({
        model,
        contents: texts,
        config: { httpOptions: { timeout: timeoutMs } },
      });
      const vectors = (res.embeddings ?? []).map((e) => e.values ?? []);
      if (vectors.length !== texts.length) throw new ProviderError("Gemini eksik embedding döndürdü.", true);
      // Gemini embedding yanıtı token sayısı vermez; yaklaşık hesap.
      return { vectors, inputTokens: Math.ceil(texts.join(" ").length / 4) };
    } catch (e) {
      throw this.wrap(e);
    }
  }
}
