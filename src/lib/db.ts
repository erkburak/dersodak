import "server-only";
import postgres from "postgres";
import { serverEnv } from "./env";

// Sunucu tarafı veritabanı erişimi. RLS'yi atlar; bu yüzden her sorgu
// kullanıcı kimliğini (user_id) açıkça filtrelemelidir.
const globalForDb = globalThis as unknown as { __sql?: postgres.Sql };

export const sql =
  globalForDb.__sql ??
  postgres(serverEnv.databaseUrl, {
    ssl: "require",
    max: 8,
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false, // Supabase transaction pooler ile uyumlu
    transform: { undefined: null },
  });

if (process.env.NODE_ENV !== "production") globalForDb.__sql = sql;
