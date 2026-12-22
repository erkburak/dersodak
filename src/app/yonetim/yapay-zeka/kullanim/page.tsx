import Link from "next/link";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PROVIDER_LABELS, type ProviderId } from "@/lib/ai/types";
import { TASKS, type TaskKey } from "@/lib/ai/tasks";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AdminPageHeader, Stat } from "../../page-header";

export const metadata = { title: "Kullanım ve maliyet" };

const RANGES = { "1": "Son 24 saat", "7": "Son 7 gün", "30": "Son 30 gün", "90": "Son 90 gün" } as const;
const usd = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`;

type Agg = { key: string; calls: number; failed: number; in_tok: number; out_tok: number; cost: number };

function AggTable({ title, rows, label }: { title: string; rows: Agg[]; label: (k: string) => string }) {
  return (
    <Card>
      <CardHeader title={title} />
      <div className="relative overflow-x-auto p-2">
        <table className="w-full text-sm">
          <thead className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Ad</th>
              <th className="px-3 py-2 text-right">Çağrı</th>
              <th className="px-3 py-2 text-right">Girdi</th>
              <th className="px-3 py-2 text-right">Çıktı</th>
              <th className="px-3 py-2 text-right">Maliyet</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {rows.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">Bu aralıkta kayıt yok.</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="px-3 py-2 font-medium">{label(r.key)}{r.failed > 0 && <span className="ml-2 text-xs text-red-500">{r.failed} hata</span>}</td>
                <td className="px-3 py-2 text-right">{r.calls.toLocaleString("tr-TR")}</td>
                <td className="px-3 py-2 text-right">{r.in_tok.toLocaleString("tr-TR")}</td>
                <td className="px-3 py-2 text-right">{r.out_tok.toLocaleString("tr-TR")}</td>
                <td className="px-3 py-2 text-right font-semibold">{usd(r.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default async function UsagePage({ searchParams }: PageProps<"/yonetim/yapay-zeka/kullanim">) {
  const sp = await searchParams;
  const days = typeof sp.gun === "string" && sp.gun in RANGES ? Number(sp.gun) : 30;
  const since = sql`now() - make_interval(days => ${days})`;

  const agg = (col: string) => sql<Agg[]>`
    select coalesce(${sql(col)}::text, '—') as key, count(*)::int as calls, count(*) filter (where not success)::int as failed,
           coalesce(sum(input_tokens),0)::int as in_tok, coalesce(sum(output_tokens),0)::int as out_tok,
           coalesce(sum(estimated_cost_usd),0)::float as cost
    from ai_usage_logs where created_at > ${since}
    group by 1 order by cost desc, calls desc limit 25`;

  const [byProvider, byModel, byTask] = await Promise.all([agg("provider_id"), agg("model_id"), agg("task")]);
  const byUser = await sql<(Agg & { name: string | null })[]>`
    select l.user_id::text as key, p.display_name as name, count(*)::int as calls, count(*) filter (where not l.success)::int as failed,
           coalesce(sum(l.input_tokens),0)::int as in_tok, coalesce(sum(l.output_tokens),0)::int as out_tok,
           coalesce(sum(l.estimated_cost_usd),0)::float as cost
    from ai_usage_logs l left join profiles p on p.id = l.user_id
    where l.created_at > ${since} and l.user_id is not null
    group by l.user_id, p.display_name order by cost desc limit 15`;
  const daily = await sql<{ d: string; cost: number; calls: number }[]>`
    select (created_at at time zone 'Europe/Istanbul')::date::text as d, coalesce(sum(estimated_cost_usd),0)::float as cost, count(*)::int as calls
    from ai_usage_logs where created_at > ${since} group by 1 order by 1`;
  const recent = await sql<{ id: number; created_at: Date; task: string; provider_id: string | null; model_id: string | null; input_tokens: number; output_tokens: number; estimated_cost_usd: string; duration_ms: number | null; success: boolean; is_fallback: boolean; error_message: string | null; name: string | null }[]>`
    select l.id, l.created_at, l.task, l.provider_id, l.model_id, l.input_tokens, l.output_tokens, l.estimated_cost_usd::text, l.duration_ms, l.success, l.is_fallback, l.error_message, p.display_name as name
    from ai_usage_logs l left join profiles p on p.id = l.user_id order by l.id desc limit 50`;

  // Fiyatı girilmemiş modellerin maliyeti 0 hesaplanır; yöneticiyi uyar.
  const unpriced = await sql<{ provider_id: string; model_id: string }[]>`
    select distinct l.provider_id, l.model_id
    from ai_usage_logs l
    left join ai_models m on m.provider_id = l.provider_id and m.model_id = l.model_id
    where l.created_at > ${since} and l.model_id is not null
      and (m.id is null or m.input_price_per_mtok is null or (m.kind <> 'embedding' and m.output_price_per_mtok is null))
    order by 1, 2`;

  const total = byProvider.reduce((s, r) => ({ calls: s.calls + r.calls, cost: s.cost + r.cost, failed: s.failed + r.failed, tok: s.tok + r.in_tok + r.out_tok }), { calls: 0, cost: 0, failed: 0, tok: 0 });
  const maxCost = Math.max(...daily.map((d) => d.cost), 0.000001);
  const userNames = Object.fromEntries(byUser.map((u) => [u.key, u.name ?? u.key.slice(0, 8)]));

  return (
    <>
      <AdminPageHeader
        title="Kullanım ve maliyet"
        description="Her AI çağrısı (başarılı veya başarısız) kaydedilir. Maliyet, Model kataloğundaki fiyatlarla hesaplanan tahmindir."
        action={
          <div className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-line">
            {Object.entries(RANGES).map(([k, v]) => (
              <Link key={k} href={`?gun=${k}`} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${Number(k) === days ? "bg-ink text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                {v}
              </Link>
            ))}
          </div>
        }
      />
      {unpriced.length > 0 && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>Bazı modellerin fiyatı girilmemiş; bu çağrıların maliyeti $0 olarak hesaplandı.</b>{" "}
          {unpriced.map((u) => `${PROVIDER_LABELS[u.provider_id as ProviderId] ?? u.provider_id} / ${u.model_id}`).join(", ")}.{" "}
          Fiyatları sağlayıcının güncel fiyat sayfasından{" "}
          <Link href="/yonetim/yapay-zeka/modeller" className="font-semibold underline underline-offset-2">Model kataloğu</Link>na gir.
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Toplam maliyet" value={usd(total.cost)} />
        <Stat label="Çağrı" value={total.calls.toLocaleString("tr-TR")} />
        <Stat label="Başarısız" value={total.failed.toLocaleString("tr-TR")} />
        <Stat label="Token" value={total.tok.toLocaleString("tr-TR")} />
      </div>

      <Card className="mt-5">
        <CardHeader title="Günlük maliyet" />
        <div className="flex h-40 items-end gap-1 overflow-x-auto px-5 pb-5 pt-4">
          {daily.length === 0 && <p className="m-auto text-sm text-slate-400">Bu aralıkta kayıt yok.</p>}
          {daily.map((d) => (
            <div key={d.d} className="group flex min-w-5 flex-1 flex-col items-center gap-1" title={`${d.d}: ${usd(d.cost)} · ${d.calls} çağrı`}>
              <div className="w-full rounded-t-md bg-brand-500/80 transition group-hover:bg-brand-600" style={{ height: `${Math.max(3, (d.cost / maxCost) * 120)}px` }} />
              <span className="text-[10px] text-slate-400">{d.d.slice(8)}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <AggTable title="Sağlayıcıya göre" rows={byProvider} label={(k) => PROVIDER_LABELS[k as ProviderId] ?? k} />
        <AggTable title="İşlem türüne göre" rows={byTask} label={(k) => TASKS[k as TaskKey] ?? k} />
        <AggTable title="Modele göre" rows={byModel} label={(k) => k} />
        <AggTable title="Kullanıcıya göre (ilk 15)" rows={byUser} label={(k) => userNames[k] ?? k} />
      </div>

      <Card className="mt-5">
        <CardHeader title="Son 50 çağrı" />
        <div className="relative overflow-x-auto p-2">
          <table className="w-full text-sm">
            <thead className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Tarih</th>
                <th className="px-3 py-2">Kullanıcı</th>
                <th className="px-3 py-2">İşlem</th>
                <th className="px-3 py-2">Sağlayıcı / model</th>
                <th className="px-3 py-2 text-right">Token (g/ç)</th>
                <th className="px-3 py-2 text-right">Maliyet</th>
                <th className="px-3 py-2 text-right">Süre</th>
                <th className="px-3 py-2">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              {recent.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-slate-500">{formatDate(r.created_at, true)}</td>
                  <td className="px-3 py-2">{r.name ?? "—"}</td>
                  <td className="px-3 py-2">{TASKS[r.task as TaskKey] ?? r.task}</td>
                  <td className="px-3 py-2"><span className="font-mono text-xs">{r.provider_id}/{r.model_id}</span>{r.is_fallback && <Badge tone="amber" className="ml-1">yedek</Badge>}</td>
                  <td className="px-3 py-2 text-right">{r.input_tokens}/{r.output_tokens}</td>
                  <td className="px-3 py-2 text-right">{usd(Number(r.estimated_cost_usd))}</td>
                  <td className="px-3 py-2 text-right">{r.duration_ms ? `${(r.duration_ms / 1000).toFixed(1)} sn` : "—"}</td>
                  <td className="px-3 py-2">
                    {r.success ? <Badge tone="green">Başarılı</Badge> : <span title={r.error_message ?? ""}><Badge tone="red">Hata</Badge></span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
