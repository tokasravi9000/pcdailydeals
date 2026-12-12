import "server-only";
import { env } from "@/lib/env";
import { LocalStorage } from "./local";

/**
 * File storage for uploads. Only the local driver exists today (files under UPLOADS_DIR,
 * served at /uploads/…). For S3/R2 later: add a driver with the same four methods and pick
 * it here from an env var — nothing else in the app changes, because the database stores keys,
 * not URLs.
 */
export interface StorageDriver {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
  /** Public URL of a stored file. */
  url(key: string): string;
}

let driver: StorageDriver | null = null;
export function storage(): StorageDriver {
  driver ??= new LocalStorage(env.UPLOADS_DIR, "/uploads");
  return driver;
}

/** Safe storage keys only: letters, digits, - _ . / and no "..". */
export const isSafeKey = (key: string) => /^[a-z0-9][a-z0-9/_.-]*$/i.test(key) && !key.includes("..");
