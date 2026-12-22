import { sql } from "@/lib/db";
import { Card, CardHeader } from "@/components/ui/card";
import { AdminPageHeader, Stat } from "./page-header";
import { PROVIDER_LABELS, type ProviderId } from "@/lib/ai/types";

export default async function AdminHome() {
  const [s] = await sql<Record<string, number>[]>`
    select
      (select count(*) from profiles)::int as users,
      (select count(*) from profiles where created_at > now() - interval '1 day')::int as new_today,
      (select count(*) from profiles where created_at > now() - interval '7 days')::int as new_week,
      (select count(*) from profiles where plan_slug = 'premium')::int as premium,
      (select count(distinct user_id) from (
         select user_id from study_sessions where started_at > now() - interval '1 day'
         union all select user_id from ai_usage_logs where created_at > now() - interval '1 day') a)::int as dau,
      (select count(distinct user_id) from (
         select user_id from study_sessions where started_at > now() - interval '30 days'
         union all select user_id from ai_usage_logs where created_at > now() - interval '30 days') a)::int as mau,
      (select coalesce(sum(amount),0) from payments where status = 'basarili')::float as revenue,
      (select coalesce(sum(estimated_cost_usd),0) from ai_usage_logs)::float as ai_cost,
      (select coalesce(sum(estimated_cost_usd),0) from ai_usage_logs where created_at > now() - interval '30 days')::float as ai_cost_30,
      (select count(*) from documents)::int as documents,
      (select count(*) from quizzes)::int as quizzes,
      (select count(*) from flashcards)::int as flashcards,
      (select count(*) from audio_generations)::int as podcasts,
      (select count(*) from generation_jobs where status = 'hata')::int as failed_jobs,
      (select count(*) from ai_usage_logs)::int as api_calls,
      (select count(*) from ai_usage_logs where not success)::int as api_errors`;

  const providers = await sql<{ id: ProviderId; is_active: boolean; api_key_hint: string | null; last_test_ok: boolean | null }[]>`
    select id, is_active, api_key_hint, last_test_ok from ai_providers order by id`;
  const unrouted = await sql<{ label: string }[]>`
    select label from ai_task_routes where is_active and (provider_id is null or model_id is null) order by label`;

  const usd = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`;
  return (
    <>
      <AdminPageHeader title="Genel bakış" description="Platformun anlık durumu. Tüm sayılar canlı veritabanından hesaplanır." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Toplam kullanıcı" value={s.users} />
        <Stat label="Günlük aktif" value={s.dau} hint="Son 24 saat" />
        <Stat label="Aylık aktif" value={s.mau} hint="Son 30 gün" />
        <Stat label="Yeni kayıt" value={s.new_today} hint={`Son 7 gün: ${s.new_week}`} />
        <Stat label="Premium" value={s.premium} />
        <Stat label="Toplam gelir" value={`₺${s.revenue.toLocaleString("tr-TR")}`} hint="Ödeme altyapısı Faz 4'te" />
        <Stat label="AI maliyeti" value={usd(s.ai_cost)} hint={`Son 30 gün: ${usd(s.ai_cost_30)}`} />
        <Stat label="API çağrısı" value={s.api_calls} hint={`${s.api_errors} başarısız`} />
        <Stat label="PDF analizi" value={s.documents} />
        <Stat label="Quiz" value={s.quizzes} />
        <Stat label="Bilgi kartı" value={s.flashcards} />
        <Stat label="Başarısız işlem" value={s.failed_jobs} hint={`Podcast: ${s.podcasts}`} />
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Yapay zekâ kurulum durumu"
          description="Kullanıcıların AI özelliklerini kullanabilmesi için en az bir sağlayıcı ve görev yönlendirmesi gerekli."
        />
        <div className="grid gap-3 p-5 md:grid-cols-3">
          {providers.map((p) => (
            <div key={p.id} className="rounded-xl border border-line p-3.5">
              <p className="font-semibold">{PROVIDER_LABELS[p.id]}</p>
              <p className="mt-1 text-sm text-slate-500">
                {!p.api_key_hint
                  ? "Anahtar girilmedi"
                  : !p.is_active
                    ? "Pasif"
                    : p.last_test_ok === false
                      ? "Son test başarısız"
                      : p.last_test_ok
                        ? "Aktif, test edildi"
                        : "Aktif, test edilmedi"}
              </p>
            </div>
          ))}
        </div>
        {unrouted.length > 0 && (
          <p className="mx-5 mb-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Model seçilmemiş aktif görevler: {unrouted.map((u) => u.label).join(", ")}. Görev yönlendirme sayfasından model seç.
          </p>
        )}
      </Card>
    </>
  );
}
