import "server-only";
import { db } from "@/lib/db";
import { flipkartCredentials as envCredentials } from "@/lib/env";
import { decryptSecret, encryptSecret } from "@/lib/secrets";

/**
 * Flipkart Affiliate API keys. Keys saved in the admin (Feeds & sources → Flipkart → API keys)
 * win over FK_AFFILIATE_ID / FK_AFFILIATE_TOKEN in .env, so they can be changed without
 * touching the server. The token is stored encrypted and never shown or logged.
 */
const KEY = "flipkart.credentials";

type Stored = { id: string; token: string };
export type FlipkartCredentials = { id: string; token: string; from: "admin" | "env" };
export type FlipkartKeyStatus = {
  from: "admin" | "env" | null;
  /** The affiliate ID in use (not secret: it is part of every Flipkart affiliate link). */
  id: string | null;
  /** Keys are saved in the admin but can't be decrypted (AUTH_SECRET changed). */
  unreadable: boolean;
  updatedAt: Date | null;
};

async function readStored() {
  const row = await db.setting.findUnique({ where: { key: KEY } });
  const v = row?.value as Partial<Stored> | undefined;
  if (!row || typeof v?.id !== "string" || typeof v.token !== "string") return null;
  return { id: v.id, token: decryptSecret(v.token), updatedAt: row.updatedAt };
}

export async function getFlipkartCredentials(): Promise<FlipkartCredentials | null> {
  const s = await readStored();
  if (s?.token) return { id: s.id, token: s.token, from: "admin" };
  return envCredentials ? { ...envCredentials, from: "env" } : null;
}

export async function flipkartKeyStatus(): Promise<FlipkartKeyStatus> {
  const s = await readStored();
  if (s?.token) return { from: "admin", id: s.id, unreadable: false, updatedAt: s.updatedAt };
  return { from: envCredentials ? "env" : null, id: envCredentials?.id ?? null, unreadable: Boolean(s), updatedAt: null };
}

export async function saveFlipkartCredentials(id: string, token: string) {
  const value = { id, token: encryptSecret(token) };
  await db.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
}

export async function clearFlipkartCredentials() {
  await db.setting.deleteMany({ where: { key: KEY } });
}
