import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { serverEnv } from "./env";

// AES-256-GCM. Biçim: v1:<iv>:<tag>:<veri> (base64)
function key(): Buffer {
  const k = Buffer.from(serverEnv.encryptionKey, "base64");
  if (k.length !== 32) throw new Error("APP_ENCRYPTION_KEY 32 bayt (base64) olmalı.");
  return k;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64"), tag.toString("base64"), data.toString("base64")].join(":");
}

export function decryptSecret(payload: string): string {
  const [version, iv, tag, data] = payload.split(":");
  if (version !== "v1") throw new Error("Bilinmeyen şifreleme sürümü.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

/** Ekranda gösterilecek maskeli ipucu: sk-••••••••3f9a */
export function maskHint(plain: string): string {
  const prefix = plain.slice(0, Math.min(3, plain.length));
  const suffix = plain.length > 10 ? plain.slice(-4) : "";
  return `${prefix}••••••••••••${suffix}`;
}
