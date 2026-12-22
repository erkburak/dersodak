import "server-only";
import { sql } from "./db";
import { AppError } from "./errors";

export async function getCreditCost(task: string): Promise<number> {
  const [r] = await sql<{ cost: number; is_active: boolean }[]>`select cost, is_active from credit_rules where task = ${task}`;
  if (!r || !r.is_active) return 0;
  return r.cost;
}

export async function getBalance(userId: string): Promise<number> {
  const [r] = await sql<{ balance: number }[]>`select balance from credit_wallets where user_id = ${userId}`;
  return r?.balance ?? 0;
}

/** Krediyi atomik olarak düşer; işlem başarısız olursa refund() ile iade edilir. */
export async function spend(userId: string, task: string, amount: number, jobId: string | null, desc: string): Promise<number | null> {
  if (amount <= 0) return null;
  try {
    const [r] = await sql<{ id: string }[]>`select spend_credits(${userId}, ${amount}, ${task}, ${jobId}, ${desc}) as id`;
    return Number(r.id);
  } catch (e) {
    if (e instanceof Error && e.message.includes("YETERSIZ_KREDI")) {
      throw new AppError(`Bu işlem için ${amount} kredi gerekiyor, bakiyen yetersiz.`);
    }
    throw e;
  }
}

export async function refund(txId: number | null, desc = "Başarısız işlem iadesi") {
  if (!txId) return;
  await sql`select refund_credits(${txId}, ${desc})`;
}
