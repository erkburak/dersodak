import Link from "next/link";
import { ArrowLeft, Info, Swords } from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { sql } from "@/lib/db";
import { displayName, listFriends } from "@/lib/social/friends";
import { ActionForm } from "@/components/action-form";
import { Card, EmptyState } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { newChallenge } from "../actions";

export const metadata = { title: "Meydan oku" };

export default async function NewChallengePage({ searchParams }: PageProps<"/panel/yarismalar/yeni">) {
  const profile = await requireProfile();
  const sp = await searchParams;
  const [friends, quizzes] = await Promise.all([
    listFriends(profile.id),
    sql<{ id: string; title: string; usable: number; solved: boolean }[]>`
      select q.id, q.title,
        (select count(*)::int from quiz_questions qq where qq.quiz_id = q.id and qq.type <> 'acik_uclu') as usable,
        exists (select 1 from quiz_attempts a where a.quiz_id = q.id and a.user_id = ${profile.id}) as solved
      from quizzes q where q.user_id = ${profile.id} and q.challenge_id is null
      order by solved, q.created_at desc limit 100`,
  ]);
  const usable = quizzes.filter((q) => q.usable >= 3);
  const preselected = typeof sp.arkadas === "string" ? sp.arkadas : "";

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/panel/yarismalar" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-ink"><ArrowLeft className="size-4" /> Yarışmalarım</Link>
      <h1 className="text-2xl font-extrabold tracking-tight">Meydan oku</h1>
      <p className="mb-6 mt-1 text-slate-600">Bir quizinden rastgele seçilen aynı soruları ikiniz de çözersiniz. Çok doğru yapan, eşitlikte daha hızlı olan kazanır. Kredi harcanmaz.</p>

      {friends.length === 0 ? (
        <Card><EmptyState icon={<Swords className="size-5" />} title="Önce bir arkadaş ekle" description="Yarışmak için en az bir arkadaşın olmalı." action={<ButtonLink href="/panel/arkadaslar">Arkadaş ekle</ButtonLink>} /></Card>
      ) : usable.length === 0 ? (
        <Card><EmptyState icon={<Swords className="size-5" />} title="Uygun quiz yok" description="Yarışma için en az 3 çoktan seçmeli, doğru/yanlış veya boşluk doldurma sorusu olan bir quiz gerekir." action={<ButtonLink href="/panel/dosyalar?olustur=quiz">Quiz oluştur</ButtonLink>} /></Card>
      ) : (
        <Card className="p-5 sm:p-6">
          <ActionForm action={newChallenge} className="space-y-4">
            <div>
              <Label htmlFor="friendId">Rakibin</Label>
              <Select id="friendId" name="friendId" defaultValue={preselected} required>
                <option value="" disabled>Arkadaşını seç</option>
                {friends.map((f) => <option key={f.id} value={f.id}>{displayName(f)}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="quizId">Sorular hangi quizden gelsin?</Label>
              <Select id="quizId" name="quizId" required defaultValue="">
                <option value="" disabled>Quiz seç</option>
                {usable.map((q) => (
                  <option key={q.id} value={q.id}>{q.title} · {q.usable} soru{q.solved ? " · daha önce çözdün" : ""}</option>
                ))}
              </Select>
              <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 size-3.5 shrink-0" /> En adil yarış için henüz çözmediğin bir quiz seç. Daha önce çözdüğün quizler rakibine belirtilir.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="count">Soru sayısı</Label>
                <Select id="count" name="count" defaultValue="10">
                  {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n} soru (en fazla)</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="minutes">Süre</Label>
                <Select id="minutes" name="minutes" defaultValue="10">
                  <option value="">Süresiz</option>
                  {[3, 5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} dakika</option>)}
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-sm text-slate-500">Rakibinin kabul edip çözmesi için 48 saati var.</p>
              <SubmitButton pendingText="Hazırlanıyor"><Swords className="size-4" /> Meydan oku</SubmitButton>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
