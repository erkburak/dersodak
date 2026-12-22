import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AdminPageHeader } from "../../../page-header";
import { activatePromptVersion, savePromptVersion } from "../../../actions";

export default async function PromptEditor({ params }: PageProps<"/yonetim/yapay-zeka/promptlar/[gorev]">) {
  const { gorev } = await params;
  const [tpl] = await sql<{ id: string; task: string; name: string; description: string | null; active_version_id: string | null }[]>`
    select id, task, name, description, active_version_id from ai_prompt_templates where task = ${gorev}`;
  if (!tpl) notFound();
  const versions = await sql<{ id: string; version: number; system_prompt: string; note: string | null; created_at: Date; author: string | null }[]>`
    select v.id, v.version, v.system_prompt, v.note, v.created_at, p.display_name as author
    from ai_prompt_versions v left join profiles p on p.id = v.created_by
    where v.template_id = ${tpl.id} order by v.version desc`;
  const active = versions.find((v) => v.id === tpl.active_version_id) ?? versions[0];

  return (
    <>
      <Link href="/yonetim/yapay-zeka/promptlar" className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink">
        <ArrowLeft className="size-4" /> Promptlar
      </Link>
      <AdminPageHeader title={tpl.name} description={tpl.description} action={active && <Badge tone="brand">Aktif: v{active.version}</Badge>} />
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <Card className="p-5">
          <ActionForm action={savePromptVersion}>
            <input type="hidden" name="task" value={tpl.task} />
            <Label htmlFor="prompt">Sistem promptu</Label>
            <Textarea id="prompt" name="prompt" rows={22} defaultValue={active?.system_prompt ?? ""} className="font-mono text-[13px] leading-relaxed" required />
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <Label htmlFor="note">Değişiklik notu</Label>
                <Input id="note" name="note" placeholder="Ör. Sorulara kaynak sayfası zorunlu hale getirildi" maxLength={200} />
              </div>
              <SubmitButton pendingText="Kaydediliyor">Yeni sürüm olarak kaydet</SubmitButton>
            </div>
          </ActionForm>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            JSON çıktısı bekleyen görevlerde (analiz, quiz, flashcard, doğrulama) prompttaki JSON biçimini korumalısın; uygulama yanıtı bu alan adlarıyla doğrular.
          </p>
        </Card>
        <Card>
          <CardHeader title="Sürüm geçmişi" />
          <ul className="divide-y divide-line p-2">
            {versions.map((v) => (
              <li key={v.id} className="flex items-start justify-between gap-3 px-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    v{v.version} {v.id === tpl.active_version_id && <Badge tone="green" className="ml-1">aktif</Badge>}
                  </p>
                  <p className="text-xs text-slate-500">{formatDate(v.created_at, true)}{v.author ? ` · ${v.author}` : ""}</p>
                  {v.note && <p className="mt-1 text-xs text-slate-600">{v.note}</p>}
                </div>
                {v.id !== tpl.active_version_id && (
                  <ActionForm action={activatePromptVersion} inlineMessage>
                    <input type="hidden" name="task" value={tpl.task} />
                    <input type="hidden" name="versionId" value={v.id} />
                    <SubmitButton size="sm" variant="secondary">Etkinleştir</SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
