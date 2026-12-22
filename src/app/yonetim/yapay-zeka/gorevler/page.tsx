import { sql } from "@/lib/db";
import { PROVIDER_IDS, PROVIDER_LABELS, type ProviderId } from "@/lib/ai/types";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AdminPageHeader } from "../../page-header";
import { updateRoute } from "../../actions";
import { ModelPicker } from "./model-picker";

export const metadata = { title: "Görev yönlendirme" };

type Route = {
  task: string;
  label: string;
  description: string | null;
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
  thinking_level: string | null;
};

export default async function RoutesPage() {
  const routes = await sql<Route[]>`
    select task, label, description, provider_id, model_id, fallback_provider_id, fallback_model_id, fallback_enabled,
           is_active, max_tokens, temperature::text, timeout_ms, max_retries, daily_limit_per_user, thinking_level
    from ai_task_routes
    order by array_position(array['belge_analizi','ders_notu','quiz','quiz_dogrulama','flashcard','ogretmen','pdf_soru_cevap','ocr','youtube_analizi','kitapcik','embedding','podcast_metni','podcast_ses'], task)`;
  const modelRows = await sql<{ provider_id: string; model_id: string; display_name: string | null; kind: string }[]>`
    select provider_id, model_id, display_name, kind from ai_models where is_enabled order by model_id`;

  const providers = PROVIDER_IDS.map((id) => ({ id, label: PROVIDER_LABELS[id] }));
  const byProvider = (kind: "metin" | "embedding" | "ses") => {
    const out: Record<string, { id: string; label: string }[]> = {};
    for (const m of modelRows.filter((r) => r.kind === kind)) {
      (out[m.provider_id] ??= []).push({ id: m.model_id, label: m.display_name ?? m.model_id });
    }
    return out;
  };
  const textModels = byProvider("metin");
  const embedModels = byProvider("embedding");
  const speechModels = byProvider("ses");

  return (
    <>
      <AdminPageHeader
        title="Görev yönlendirme"
        description="Her özelliğin hangi sağlayıcı ve modeli kullanacağını buradan seçersin; kod değiştirmen gerekmez. Birincil sağlayıcı hata verirse yeniden denenir, ardından yedek sağlayıcıya geçilir. Başarısız işlemlerde kullanıcıdan kredi düşülmez."
      />
      <div className="grid gap-4">
        {routes.map((r) => {
          const isEmbedding = r.task === "embedding";
          const isSpeech = r.task === "podcast_ses";
          const models = isEmbedding ? embedModels : isSpeech ? speechModels : textModels;
          // Seslendirme şimdilik yalnızca Gemini adaptöründe uygulanır.
          const provs = isEmbedding ? providers.filter((p) => p.id !== "anthropic") : isSpeech ? providers.filter((p) => p.id === "gemini") : providers;
          return (
            <Card key={r.task} className="p-5">
              <ActionForm action={updateRoute}>
                <input type="hidden" name="task" value={r.task} />
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-bold text-ink">{r.label}</h2>
                      {r.is_active && r.provider_id && r.model_id ? (
                        <Badge tone="green">Hazır</Badge>
                      ) : r.is_active ? (
                        <Badge tone="amber">Model seçilmedi</Badge>
                      ) : (
                        <Badge>Kapalı</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-500">{r.description}</p>
                  </div>
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <input type="checkbox" name="active" defaultChecked={r.is_active} className="size-4 accent-brand-600" />
                    Aktif
                  </label>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-line p-4">
                    <ModelPicker
                      idBase={r.task}
                      prefix=""
                      label="Birincil"
                      providers={provs}
                      models={models}
                      defaultProvider={r.provider_id}
                      defaultModel={r.model_id}
                    />
                  </div>
                  <div className="rounded-xl border border-line p-4">
                    <ModelPicker
                      idBase={r.task}
                      prefix="fallback"
                      label="Yedek"
                      providers={provs}
                      models={models}
                      defaultProvider={r.fallback_provider_id}
                      defaultModel={r.fallback_model_id}
                      allowEmpty
                    />
                    <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
                      <input type="checkbox" name="fallbackEnabled" defaultChecked={r.fallback_enabled} className="size-4 accent-brand-600" />
                      Hata durumunda yedek sağlayıcıya geç
                    </label>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                  <div>
                    <Label htmlFor={`${r.task}-mt`}>Maks. token</Label>
                    <Input id={`${r.task}-mt`} name="maxTokens" type="number" min={64} max={128000} defaultValue={r.max_tokens} />
                  </div>
                  <div>
                    <Label htmlFor={`${r.task}-temp`}>Sıcaklık</Label>
                    <Input id={`${r.task}-temp`} name="temperature" inputMode="decimal" defaultValue={r.temperature ?? ""} placeholder="Model varsayılanı" />
                  </div>
                  <div>
                    <Label htmlFor={`${r.task}-th`}>Düşünme seviyesi</Label>
                    <Select id={`${r.task}-th`} name="thinkingLevel" defaultValue={r.thinking_level ?? ""}>
                      <option value="">Model varsayılanı</option>
                      <option value="low">Düşük (en ucuz)</option>
                      <option value="medium">Orta</option>
                      <option value="high">Yüksek (en pahalı)</option>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor={`${r.task}-to`}>Zaman aşımı (sn)</Label>
                    <Input id={`${r.task}-to`} name="timeoutSec" type="number" min={5} max={600} defaultValue={Math.round(r.timeout_ms / 1000)} />
                  </div>
                  <div>
                    <Label htmlFor={`${r.task}-rt`}>Tekrar sayısı</Label>
                    <Input id={`${r.task}-rt`} name="retries" type="number" min={0} max={5} defaultValue={r.max_retries} />
                  </div>
                  <div>
                    <Label htmlFor={`${r.task}-dl`}>Günlük limit / kullanıcı</Label>
                    <Input id={`${r.task}-dl`} name="dailyLimit" type="number" min={1} defaultValue={r.daily_limit_per_user ?? ""} placeholder="Sınırsız" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Sıcaklık, desteklemeyen modellere gönderilmez. Düşünme seviyesi şimdilik Gemini 2.5 ve sonrasında uygulanır; düşünme token'ları çıktı fiyatıyla faturalandığı için maliyeti en çok bu ayar belirler. Sistem promptu Promptlar sayfasından yönetilir.
                  </p>
                  <SubmitButton pendingText="Kaydediliyor">Kaydet</SubmitButton>
                </div>
              </ActionForm>
            </Card>
          );
        })}
      </div>
    </>
  );
}
