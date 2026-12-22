import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AdminPageHeader } from "../../page-header";

export const metadata = { title: "Promptlar" };

export default async function PromptsPage() {
  const rows = await sql<{ task: string; name: string; description: string | null; version: number | null; versions: number; updated_at: Date }[]>`
    select t.task, t.name, t.description, v.version, (select count(*)::int from ai_prompt_versions x where x.template_id = t.id) as versions, t.updated_at
    from ai_prompt_templates t left join ai_prompt_versions v on v.id = t.active_version_id
    order by t.name`;
  return (
    <>
      <AdminPageHeader
        title="Promptlar"
        description="Her AI işleminin sistem promptu buradan düzenlenir. Her kayıt yeni bir sürüm oluşturur; geçmiş sürümler saklanır ve tek tıkla geri alınabilir."
      />
      <Card className="divide-y divide-line">
        {rows.map((r) => (
          <Link key={r.task} href={`/yonetim/yapay-zeka/promptlar/${r.task}`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-slate-50">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{r.name}</p>
              <p className="text-sm text-slate-500">{r.description}</p>
            </div>
            <div className="hidden text-right text-xs text-slate-500 sm:block">
              <Badge tone="brand">v{r.version ?? "—"}</Badge>
              <p className="mt-1">{r.versions} sürüm · {formatDate(r.updated_at)}</p>
            </div>
            <ChevronRight className="size-4 text-slate-400" />
          </Link>
        ))}
      </Card>
    </>
  );
}
