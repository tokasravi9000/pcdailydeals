import "server-only";
import { z } from "zod";

/** Server-side environment, validated once at startup. Fails fast with a readable message. */
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional().transform((v) => v || undefined),
  /** Meilisearch. Empty = search falls back to PostgreSQL. */
  MEILI_URL: z.string().optional().transform((v) => v || undefined),
  MEILI_MASTER_KEY: z.string().optional().transform((v) => v || undefined),
  APP_URL: z.url().transform((v) => v.replace(/\/+$/, "")),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters (openssl rand -base64 33)"),
  AUTH_GOOGLE_ID: z.string().optional().transform((v) => v || undefined),
  AUTH_GOOGLE_SECRET: z.string().optional().transform((v) => v || undefined),
  SMTP_HOST: z.string().optional().transform((v) => v || undefined),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  SMTP_USER: z.string().optional().transform((v) => v || undefined),
  SMTP_PASS: z.string().optional().transform((v) => v || undefined),
  EMAIL_FROM: z.string().min(3).default("PCdailydeals <no-reply@pcdailydeals.com>"),
  /** How the worker reaches the web app (e.g. http://app:3000 in Docker). Defaults to APP_URL. */
  INTERNAL_APP_URL: z.url().optional().or(z.literal("").transform(() => undefined)),
  /** Where uploaded images are stored (served at /uploads/…). On the VPS, Nginx serves this folder directly. */
  UPLOADS_DIR: z.string().default("uploads"),
  /** Where uploaded feed files are stored (relative to the project folder). */
  FEEDS_DIR: z.string().default("data/feeds"),
  /** Dev only: allow feed URLs on localhost / private networks (blocked by default against SSRF). */
  FEED_ALLOW_PRIVATE_URLS: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  /** Flipkart Affiliate API (Admin → Feeds & sources → Flipkart). FK_* names, or the older AFFILIATE_* ones. */
  FK_AFFILIATE_ID: z.string().optional().transform((v) => v || undefined),
  FK_AFFILIATE_TOKEN: z.string().optional().transform((v) => v || undefined),
  AFFILIATE_TRACKING_ID: z.string().optional().transform((v) => v || undefined),
  AFFILIATE_TOKEN: z.string().optional().transform((v) => v || undefined),
  /** Legal pages, footer and the grievance officer (IT Rules 2021). Empty = a visible placeholder. */
  SITE_OPERATOR: z.string().optional().transform((v) => v || undefined),
  SITE_ADDRESS: z.string().optional().transform((v) => v || undefined),
  CONTACT_EMAIL: z.string().optional().transform((v) => v || undefined),
  GRIEVANCE_OFFICER_NAME: z.string().optional().transform((v) => v || undefined),
  GRIEVANCE_OFFICER_EMAIL: z.string().optional().transform((v) => v || undefined),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  • ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid environment variables (check your .env):\n${issues}`);
}

export const env = parsed.data;

export const googleEnabled = Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET);

/** Flipkart Affiliate API credentials, or null when not set. The token is never logged. */
export const flipkartCredentials =
  (env.FK_AFFILIATE_ID ?? env.AFFILIATE_TRACKING_ID) && (env.FK_AFFILIATE_TOKEN ?? env.AFFILIATE_TOKEN)
    ? { id: (env.FK_AFFILIATE_ID ?? env.AFFILIATE_TRACKING_ID)!, token: (env.FK_AFFILIATE_TOKEN ?? env.AFFILIATE_TOKEN)! }
    : null;
