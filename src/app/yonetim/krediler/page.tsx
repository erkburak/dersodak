import { sql } from "@/lib/db";
import { ActionForm } from "@/components/action-form";
import { Card, CardHeader } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { AdminPageHeader } from "../page-header";
import { updateCreditRule, updateSignupBonus } from "../actions";

export const metadata = { title: "Kredi kuralları" };

export default async function CreditsPage() {
  const rules = await sql<{ task: string; label: string; cost: number; is_active: boolean }[]>`select task, label, cost, is_active from credit_rules order by label`;
  const [bonus] = await sql<{ value: number }[]>`select (value)::text::int as value from admin_settings where key = 'kayit_bonusu'`;
  return (
    <>
      <AdminPageHeader
        title="Kredi kuralları"
        description="Her işlemin kredi maliyeti buradan yönetilir. Kredi işlem başlamadan atomik olarak düşülür; işlem başarısız olursa otomatik iade edilir. Kuralı kapalı olan işlem ücretsizdir."
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader title="İşlem başına kredi" />
          <ul className="divide-y divide-line p-2">
            {rules.map((r) => (
              <li key={r.task} className="px-3 py-3">
                <ActionForm action={updateCreditRule} inlineMessage className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="task" value={r.task} />
                  <span className="min-w-44 flex-1 font-medium">{r.label}</span>
                  <Input name="cost" type="number" min={0} defaultValue={r.cost} className="h-9 w-24" aria-label="Kredi" />
                  <label className="flex items-center gap-1.5 text-sm text-slate-600">
                    <input type="checkbox" name="active" defaultChecked={r.is_active} className="size-4 accent-brand-600" /> Ücretli
                  </label>
                  <SubmitButton size="sm" variant="secondary">Kaydet</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="self-start p-5">
          <h2 className="font-bold">Hoş geldin kredisi</h2>
          <p className="mt-1 text-sm text-slate-500">Yeni kayıt olan her kullanıcıya verilen başlangıç kredisi.</p>
          <ActionForm action={updateSignupBonus} className="mt-4 flex items-end gap-2">
            <div className="flex-1">
              <Label htmlFor="bonus">Kredi</Label>
              <Input id="bonus" name="value" type="number" min={0} defaultValue={bonus?.value ?? 0} />
            </div>
            <SubmitButton>Kaydet</SubmitButton>
          </ActionForm>
          <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            Premium abonelik ve kredi paketleri ödeme sağlayıcısı entegrasyonuyla (Faz 4) açılacak. O zamana kadar satın alma ekranı gösterilmez; kredi ekleme Kullanıcılar sayfasından yapılabilir.
          </p>
        </Card>
      </div>
    </>
  );
}
