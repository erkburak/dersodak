import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { sql } from "@/lib/db";

/** KVKK veri taşınabilirliği: kullanıcının tüm verilerini JSON olarak indirir. */
export async function GET() {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ hata: "Oturum açmalısın." }, { status: 401 });
  const u = profile.id;
  const q = <T,>(rows: PromiseLike<T>) => rows;

  const data = {
    disa_aktarma_tarihi: new Date().toISOString(),
    profil: (await sql`select display_name, username, user_code, daily_goal_minutes, plan_slug, created_at from profiles where id = ${u}`)[0],
    eposta: profile.email,
    tercihler: (await sql`select profile_visibility, allow_friend_requests, show_in_leaderboards, email_notifications from user_preferences where user_id = ${u}`)[0] ?? null,
    sinav_hedefleri: await q(sql`select e.name as sinav, t.details from user_exam_targets t join exams e on e.id = t.exam_id where t.user_id = ${u}`),
    belgeler: await q(sql`select id, title, file_name, mime_type, size_bytes, page_count, status, created_at from documents where user_id = ${u}`),
    belge_analizleri: await q(sql`select document_id, summary, topics from document_analyses where user_id = ${u}`),
    ders_notlari: await q(sql`select id, document_id, title, level, content_md, created_at, updated_at from generated_notes where user_id = ${u}`),
    kart_setleri: await q(sql`select id, document_id, title, created_at from flashcard_sets where user_id = ${u}`),
    kartlar: await q(sql`select set_id, front, back, explanation, source_page, topic, is_favorite, ease, interval_days, repetitions, due_at from flashcards where user_id = ${u}`),
    quizler: await q(sql`select id, document_id, title, kind, difficulty, question_count, created_at from quizzes where user_id = ${u}`),
    quiz_sorulari: await q(sql`select quiz_id, position, type, prompt, correct_answer, explanation, source_page, topic from quiz_questions where user_id = ${u}`),
    quiz_denemeleri: await q(sql`select quiz_id, status, started_at, finished_at, correct_count, wrong_count, empty_count, score_percent from quiz_attempts where user_id = ${u}`),
    ogretmen_sohbetleri: await q(sql`select c.id, c.title, c.mode, c.created_at, coalesce(json_agg(json_build_object('rol', m.role, 'icerik', m.content, 'tarih', m.created_at) order by m.id) filter (where m.id is not null), '[]') as mesajlar from ai_conversations c left join ai_messages m on m.conversation_id = c.id where c.user_id = ${u} group by c.id`),
    calisma_oturumlari: await q(sql`select activity, started_at, duration_seconds from study_sessions where user_id = ${u} order by started_at`),
    konu_ilerlemesi: await q(sql`select topic, correct_count, total_count, last_studied_at from learning_progress where user_id = ${u}`),
    kredi_hareketleri: await q(sql`select amount, balance_after, kind, task, description, created_at from credit_transactions where user_id = ${u} order by id`),
    puanlar: await q(sql`select source, points, created_at from point_events where user_id = ${u} order by id`),
    lig_gecmisi: await q(sql`select period_start as hafta, league as lig, rank as sira, points as puan, outcome as sonuc from leaderboards where user_id = ${u} order by period_start`),
    arkadaslar: await q(sql`select coalesce(p.display_name, '#' || p.user_code) as arkadas, f.created_at from friendships f join profiles p on p.id = f.friend_id where f.user_id = ${u}`),
    yarismalar: await q(sql`select c.title, c.status, cp.status as katilim, cp.score, c.created_at from challenge_participants cp join challenges c on c.id = cp.challenge_id where cp.user_id = ${u} order by c.created_at`),
  };

  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="dersodak-verilerim-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
