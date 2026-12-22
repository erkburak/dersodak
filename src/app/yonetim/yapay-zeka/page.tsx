import { CheckCircle2, CircleDashed, KeyRound, RefreshCw, Trash2, XCircle, Zap } from "lucide-react";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PROVIDER_LABELS, type ProviderId } from "@/lib/ai/types";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AdminPageHeader } from "../page-header";
import { deleteProviderKey, saveProviderKey, setDefaultModel, setProviderActive, syncModels, testProvider } from "../actions";

export const metadata = { title: "Yapay zekâ" };

type Row = {
  id: ProviderId;
  api_key_hint: string | null;
  is_active: boolean;
  default_model: string | null;
  last_tested_at: Date | null;
  last_test_ok: boolean | null;
  last_test_message: string | null;
};

const INFO: Record<ProviderId, { keyHelp: string; keyUrl: string; placeholder: string; note?: string }> = {
  gemini: {
    keyHelp: "Google AI Studio → API keys",
    keyUrl: "https://aistudio.google.com/apikey",
    placeholder: "AIza...",
  },
  openai: {
    keyHelp: "OpenAI Platform → API keys",
    keyUrl: "https://platform.openai.com/api-keys",
    placeholder: "sk-...",
    note: "ChatGPT aboneliği ile OpenAI API kullanımı aynı şey değildir. Buraya OpenAI Platform üzerinden alınan, faturalandırması API hesabına bağlı anahtar girilmelidir.",
  },
  anthropic: {
    keyHelp: "Claude Console → API keys",
    keyUrl: "https://platform.claude.com/settings/keys",
    placeholder: "sk-ant-...",
    note: "Claude.ai aboneliği API kullanımını kapsamaz; anahtar Claude Console üzerinden oluşturulur ve API kredisiyle faturalanır.",
  },
};

export default async function AIManagementPage() {
  const providers = await sql<Row[]>`
    select id, api_key_hint, is_active, default_model, last_tested_at, last_test_ok, last_test_message
    from ai_providers order by array_position(array['gemini','openai','anthropic'], id)`;
  const models = await sql<{ provider_id: ProviderId; model_id: string; display_name: string | null }[]>`
    select provider_id, model_id, display_name from ai_models where is_enabled and kind = 'metin' order by model_id`;

  return (
    <>
      <AdminPageHeader
        title="Yapay Zekâ Yönetimi"
        description="Sağlayıcı anahtarları sunucuda AES-256-GCM ile şifrelenerek saklanır, tarayıcıya hiçbir zaman gönderilmez ve loglarda yer almaz. Bağlantı testleri sunucu tarafında yapılır."
      />
      <div className="grid gap-5 xl:grid-cols-3">
        {providers.map((p) => {
          const info = INFO[p.id];
          const own = models.filter((m) => m.provider_id === p.id);
          return (
            <Card key={p.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-3 border-b border-line p-5">
                <div>
                  <h2 className="font-bold text-ink">{PROVIDER_LABELS[p.id]}</h2>
                  <p className="mt-0.5 font-mono text-sm text-slate-500">{p.api_key_hint ?? "Anahtar yok"}</p>
                </div>
                {!p.api_key_hint ? (
                  <Badge tone="slate"><CircleDashed className="size-3" /> Kurulmadı</Badge>
                ) : p.is_active ? (
                  <Badge tone="green"><CheckCircle2 className="size-3" /> Aktif</Badge>
                ) : (
                  <Badge tone="amber">Pasif</Badge>
                )}
              </div>

              <div className="flex flex-1 flex-col gap-5 p-5">
                {info.note && <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">{info.note}</p>}

                <ActionForm action={saveProviderKey} resetOnSuccess>
                  <input type="hidden" name="provider" value={p.id} />
                  <Label htmlFor={`key-${p.id}`}>{p.api_key_hint ? "Anahtarı değiştir" : "API anahtarı"}</Label>
                  <div className="flex gap-2">
                    <Input
                      id={`key-${p.id}`}
                      name="apiKey"
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={info.placeholder}
                      required
                    />
                    <SubmitButton size="md" pendingText="...">
                      <KeyRound className="size-4" /> Kaydet
                    </SubmitButton>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Anahtarı{" "}
                    <a href={info.keyUrl} target="_blank" rel="noreferrer" className="font-medium text-brand-600 underline-offset-2 hover:underline">
                      {info.keyHelp}
                    </a>{" "}
                    sayfasından alabilirsin.
                  </p>
                </ActionForm>

                <ActionForm action={setDefaultModel}>
                  <input type="hidden" name="provider" value={p.id} />
                  <Label htmlFor={`model-${p.id}`}>Varsayılan model</Label>
                  <div className="flex gap-2">
                    <Input
                      id={`model-${p.id}`}
                      name="model"
                      list={`models-${p.id}`}
                      defaultValue={p.default_model ?? ""}
                      placeholder={own.length ? "Listeden seç veya model ID yaz" : "Önce modelleri getir"}
                    />
                    <datalist id={`models-${p.id}`}>
                      {own.map((m) => (
                        <option key={m.model_id} value={m.model_id}>{m.display_name ?? m.model_id}</option>
                      ))}
                    </datalist>
                    <SubmitButton variant="secondary">Kaydet</SubmitButton>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">Görevlerde model seçilmezse bu model kullanılır.</p>
                </ActionForm>

                <div className="grid grid-cols-2 gap-2">
                  <ActionForm action={testProvider}>
                    <input type="hidden" name="provider" value={p.id} />
                    <SubmitButton variant="secondary" className="w-full" pendingText="Test ediliyor">
                      <Zap className="size-4" /> Bağlantıyı test et
                    </SubmitButton>
                  </ActionForm>
                  <ActionForm action={syncModels}>
                    <input type="hidden" name="provider" value={p.id} />
                    <SubmitButton variant="secondary" className="w-full" pendingText="Alınıyor">
                      <RefreshCw className="size-4" /> Modelleri getir
                    </SubmitButton>
                  </ActionForm>
                </div>

                <div className="rounded-xl border border-line p-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">API durum bilgisi</p>
                  {p.last_tested_at ? (
                    <>
                      <p className={`mt-1.5 flex items-start gap-1.5 ${p.last_test_ok ? "text-emerald-700" : "text-red-600"}`}>
                        {p.last_test_ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
                        <span className="break-words">{p.last_test_message}</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-400">Son test: {formatDate(p.last_tested_at, true)}</p>
                    </>
                  ) : (
                    <p className="mt-1.5 text-slate-500">Henüz test edilmedi.</p>
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-4">
                  <ActionForm action={setProviderActive} inlineMessage className="flex flex-col gap-1">
                    <input type="hidden" name="provider" value={p.id} />
                    <input type="hidden" name="active" value={p.is_active ? "false" : "true"} />
                    <SubmitButton variant={p.is_active ? "secondary" : "soft"} size="sm">
                      {p.is_active ? "Pasife al" : "Aktif et"}
                    </SubmitButton>
                  </ActionForm>
                  {p.api_key_hint && (
                    <ActionForm action={deleteProviderKey} inlineMessage>
                      <input type="hidden" name="provider" value={p.id} />
                      <SubmitButton variant="ghost" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700" confirm="Bu sağlayıcının API anahtarı silinecek ve sağlayıcı pasife alınacak. Devam edilsin mi?">
                        <Trash2 className="size-4" /> Anahtarı sil
                      </SubmitButton>
                    </ActionForm>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
