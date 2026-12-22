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
    // Pooler, aynı bağlantıda cevabı beklenmeden art arda gönderilen sorgularda takılıyor
    // (sorgu "ClientRead" durumunda kalıyor, sayfa hiç açılmıyor). Bağlantı başına tek sorgu gönder.
    max_pipeline: 1,
    transform: { undefined: null },
  });

if (process.env.NODE_ENV !== "production") globalForDb.__sql = sql;
