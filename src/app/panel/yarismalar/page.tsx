import Link from "next/link";
import { ChevronRight, Swords, Users } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { listChallenges, settleExpired } from "@/lib/social/challenges";
import { Card, EmptyState } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

export const metadata = { title: "Yarışmalarım" };

export default async function ChallengesPage() {
  const profile = await requireProfile();
  await settleExpired(profile.id);
  const rows = await listChallenges(profile.id);

  const label = (r: (typeof rows)[number]) => {
    if (r.status === "iptal") return <Badge tone="slate">İptal</Badge>;
    if (r.status === "bitti") {
      const w = r.settings.winner;
      return w === "berabere" ? <Badge tone="amber">Berabere</Badge> : w === profile.id ? <Badge tone="green">Kazandın</Badge> : <Badge tone="red">Kaybettin</Badge>;
    }
    if (r.my_status === "davetli") return <Badge tone="brand">Davet</Badge>;
    if (r.my_status === "tamamladi") return <Badge tone="amber">Rakip bekleniyor</Badge>;
    return <Badge tone="brand">Sıra sende</Badge>;
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Yarışmalarım</h1>
          <p className="mt-1 text-slate-600">Arkadaşlarınla bire bir yarışmaların.</p>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/panel/arkadaslar" variant="secondary"><Users className="size-4" /> Arkadaşlarım</ButtonLink>
          <ButtonLink href="/panel/yarismalar/yeni"><Swords className="size-4" /> Meydan oku</ButtonLink>
        </div>
      </div>
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<Swords className="size-5" />} title="Henüz yarışma yok" description="Bir arkadaşına meydan oku; aynı soruları çözün, kim daha iyi görelim." action={<ButtonLink href="/panel/yarismalar/yeni">İlk yarışmanı başlat</ButtonLink>} />
        ) : (
          <ul className="divide-y divide-line p-2">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/panel/yarismalar/${r.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3.5 hover:bg-slate-50">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600"><Swords className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{r.opponent} ile · {r.settings.question_count} soru</p>
                    <p className="truncate text-xs text-slate-500">
                      {r.title} · {formatDate(r.created_at)}
                      {r.status === "bitti" && r.my_score != null ? ` · Sen %${Math.round(Number(r.my_score))} – Rakip %${Math.round(Number(r.their_score ?? 0))}` : ""}
                    </p>
                  </div>
                  {label(r)}
                  <ChevronRight className="size-4 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
