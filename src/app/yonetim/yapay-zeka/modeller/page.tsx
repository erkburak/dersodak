import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { sql } from "@/lib/db";
import { PROVIDER_IDS, PROVIDER_LABELS, type ProviderId } from "@/lib/ai/types";
import { ActionForm } from "@/components/action-form";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AdminPageHeader } from "../../page-header";
import { addManualModel, deleteModel, updateModel } from "../../actions";

export const metadata = { title: "Model kataloğu" };

type Model = {
  id: string;
  model_id: string;
  display_name: string | null;
  kind: string;
  input_price_per_mtok: string | null;
  output_price_per_mtok: string | null;
  supports_vision: boolean;
  context_window: number | null;
  is_enabled: boolean;
  source: string;
};

const KINDS: Record<string, string> = { metin: "Metin", embedding: "Embedding", ses: "Ses", diger: "Diğer" };

export default async function ModelsPage({ searchParams }: PageProps<"/yonetim/yapay-zeka/modeller">) {
  const sp = await searchParams;
  const provider = (PROVIDER_IDS as string[]).includes(String(sp.saglayici)) ? (sp.saglayici as ProviderId) : "gemini";
  const q = typeof sp.ara === "string" ? sp.ara.trim() : "";
  const kind = typeof sp.tur === "string" && sp.tur in KINDS ? sp.tur : "";

  const models = await sql<Model[]>`
    select id, model_id, display_name, kind, input_price_per_mtok::text, output_price_per_mtok::text, supports_vision, context_window, is_enabled, source
    from ai_models
    where provider_id = ${provider}
      ${q ? sql`and (model_id ilike ${"%" + q + "%"} or display_name ilike ${"%" + q + "%"})` : sql``}
      ${kind ? sql`and kind = ${kind}` : sql``}
    order by is_enabled desc, kind, model_id`;

  return (
    <>
      <AdminPageHeader
        title="Model kataloğu"
        description="Model isimleri koda sabitlenmez: sağlayıcının API'sinden alınır veya elle eklenir. Maliyet raporları buradaki 1 milyon token başına USD fiyatlarıyla hesaplanır; fiyatı sağlayıcının güncel fiyat sayfasından gir."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {PROVIDER_IDS.map((p) => (
          <Link
            key={p}
            href={`?saglayici=${p}`}
            className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${p === provider ? "bg-ink text-white" : "bg-white text-slate-600 ring-1 ring-line hover:bg-slate-50"}`}
          >
            {PROVIDER_LABELS[p]}
          </Link>
        ))}
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="saglayici" value={provider} />
          <Select name="tur" defaultValue={kind} className="w-36">
            <option value="">Tüm türler</option>
            {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Input name="ara" defaultValue={q} placeholder="Model ara" className="w-48" />
          <button className="rounded-xl bg-white px-3 text-sm font-semibold ring-1 ring-line hover:bg-slate-50">Filtrele</button>
        </form>
      </div>

      <Card className="mb-5 p-5">
        <ActionForm action={addManualModel} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
          <input type="hidden" name="provider" value={provider} />
          <div>
            <Label htmlFor="modelId">Manuel model ID ekle</Label>
            <Input id="modelId" name="modelId" placeholder="Sağlayıcının belgelerindeki model kimliği" required />
          </div>
          <div>
            <Label htmlFor="kind">Tür</Label>
            <Select id="kind" name="kind" defaultValue="metin">
              {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </div>
          <SubmitButton><Plus className="size-4" /> Ekle</SubmitButton>
        </ActionForm>
      </Card>

      <Card className="overflow-hidden">
        {models.length === 0 ? (
          <EmptyState
            icon={<Plus className="size-5" />}
            title="Bu sağlayıcı için model yok"
            description="Yapay Zekâ Yönetimi sayfasında anahtarı kaydedip 'Modelleri getir' düğmesine bas veya yukarıdan manuel ekle."
          />
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Tür</th>
                  <th className="px-4 py-3">Girdi $/1M</th>
                  <th className="px-4 py-3">Çıktı $/1M</th>
                  <th className="px-4 py-3">Görsel</th>
                  <th className="px-4 py-3">Açık</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {models.map((m) => (
                  <tr key={m.id} className={m.is_enabled ? "" : "opacity-60"}>
                    <td className="px-4 py-2.5">
                      <p className="font-mono text-[13px] font-medium text-ink">{m.model_id}</p>
                      <p className="text-xs text-slate-500">
                        {m.display_name && m.display_name !== m.model_id ? `${m.display_name} · ` : ""}
                        {m.context_window ? `${m.context_window.toLocaleString("tr-TR")} token bağlam · ` : ""}
                        {m.source === "manuel" ? "manuel" : "API"}
                      </p>
                    </td>
                    <td className="px-4 py-2.5"><Badge>{KINDS[m.kind] ?? m.kind}</Badge></td>
                    <td className="px-4 py-2.5" colSpan={4}>
                      <ActionForm action={updateModel} inlineMessage className="flex flex-wrap items-center gap-3">
                        <input type="hidden" name="id" value={m.id} />
                        <Input name="input" defaultValue={m.input_price_per_mtok ?? ""} inputMode="decimal" placeholder="—" className="h-9 w-24" aria-label="Girdi fiyatı" />
                        <Input name="output" defaultValue={m.output_price_per_mtok ?? ""} inputMode="decimal" placeholder="—" className="h-9 w-24" aria-label="Çıktı fiyatı" />
                        <input type="checkbox" name="vision" defaultChecked={m.supports_vision} className="size-4 accent-brand-600" aria-label="Görsel desteği" />
                        <input type="checkbox" name="enabled" defaultChecked={m.is_enabled} className="size-4 accent-brand-600" aria-label="Açık" />
                        <SubmitButton size="sm" variant="secondary">Kaydet</SubmitButton>
                      </ActionForm>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <ActionForm action={deleteModel} inlineMessage>
                        <input type="hidden" name="id" value={m.id} />
                        <SubmitButton size="sm" variant="ghost" className="text-slate-400 hover:text-red-600" confirm={`${m.model_id} katalogdan silinsin mi?`}>
                          <Trash2 className="size-4" />
                          <span className="sr-only">Sil</span>
                        </SubmitButton>
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
