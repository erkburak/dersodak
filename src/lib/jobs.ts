import "server-only";
import { sql } from "./db";
import { refund } from "./credits";
import { AppError } from "./errors";

export type JobKind = "analiz" | "ders_notu" | "flashcard" | "quiz" | "kitapcik" | "podcast";
export type JobResult = { type: "not" | "kart_seti" | "quiz" | "belge" | "kitapcik" | "podcast"; id: string };

export async function createJob(userId: string, documentId: string | null, kind: JobKind, params: Record<string, unknown>) {
  const [job] = await sql<{ id: string }[]>`
    insert into generation_jobs (user_id, document_id, kind, params)
    values (${userId}, ${documentId}, ${kind}, ${sql.json(params as never)})
    returning id`;
  return job.id;
}

export async function attachCredit(jobId: string, txId: number | null) {
  if (txId) await sql`update generation_jobs set credit_transaction_id = ${txId} where id = ${jobId}`;
}

/** İşi çalıştırır; hata olursa iş "hata" olarak işaretlenir ve kredi iade edilir. */
export async function runJob(jobId: string, work: (progress: (p: number) => Promise<void>) => Promise<JobResult>) {
  await sql`update generation_jobs set status = 'calisiyor', progress = 5 where id = ${jobId}`;
  const progress = async (p: number) => {
    await sql`update generation_jobs set progress = ${Math.min(99, Math.max(0, Math.round(p)))} where id = ${jobId}`;
  };
  try {
    const result = await work(progress);
    await sql`
      update generation_jobs set status = 'tamamlandi', progress = 100, result_type = ${result.type},
        result_id = ${result.id}, completed_at = now() where id = ${jobId}`;
  } catch (e) {
    const message = e instanceof AppError ? e.message : "İşlem tamamlanamadı. Kredin iade edildi; lütfen tekrar dene.";
    console.error(`[is ${jobId}]`, e);
    const [job] = await sql<{ credit_transaction_id: string | null }[]>`
      update generation_jobs set status = 'hata', error_message = ${message}, completed_at = now()
      where id = ${jobId} returning credit_transaction_id`;
    await refund(job?.credit_transaction_id ? Number(job.credit_transaction_id) : null);
  }
}

/** after() en iyi çaba ile çalışır: sunucu yeniden başlarsa yarım kalan işleri kapatıp krediyi iade eder. */
export async function reapStaleJobs(userId: string) {
  const stale = await sql<{ id: string; credit_transaction_id: string | null; document_id: string | null; kind: string }[]>`
    update generation_jobs set status = 'hata', error_message = 'İşlem zaman aşımına uğradı. Kredin iade edildi.', completed_at = now()
    where user_id = ${userId} and status in ('bekliyor','calisiyor') and updated_at < now() - interval '15 minutes'
    returning id, credit_transaction_id, document_id, kind`;
  for (const j of stale) {
    await refund(j.credit_transaction_id ? Number(j.credit_transaction_id) : null, "Zaman aşımı iadesi");
    if (j.kind === "analiz" && j.document_id) {
      await sql`update documents set status = 'hata', error_message = 'Analiz zaman aşımına uğradı.' where id = ${j.document_id} and status = 'isleniyor'`;
    }
  }
}
