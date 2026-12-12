import "server-only";
import { z } from "zod";
import type { FormState } from "@/lib/auth/validators";

export type { FormState };

/** Trimmed string value of a form field ("" when missing). */
export const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
/** Checkbox: present and "on"/"1"/"true". */
export const bool = (fd: FormData, key: string) => ["on", "1", "true"].includes(str(fd, key));
export const orNull = (s: string) => (s === "" ? null : s);

/** Every string field of the form, to refill it after a failed submit. */
export function formValues(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) out[k] = v;
  return out;
}

export function zodErrors(err: z.ZodError): Record<string, string[]> {
  const flat = z.flattenError(err).fieldErrors as Record<string, string[] | undefined>;
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(flat)) if (v?.length) out[k] = v;
  return out;
}

export function addError(errors: Record<string, string[]>, key: string, message: string) {
  (errors[key] ??= []).push(message);
}

/** Lines or commas → unique trimmed values. */
export function splitList(s: string, sep: RegExp = /\r?\n/) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of s.split(sep)) {
    const v = raw.trim();
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out;
}

/** An absolute http(s) URL or a site path like /shops/logo.svg. */
export const urlOrPath = z
  .string()
  .max(500)
  .refine((v) => v === "" || v.startsWith("/") || /^https?:\/\/[^\s]+$/i.test(v), "Use a full https:// address or a path starting with /.");
