import "server-only";
import { env } from "@/lib/env";

/** Who runs the site. Missing values show a placeholder so a forgotten setting is visible. */
export const SITE = {
  name: "PCdailydeals",
  url: env.APP_URL,
  operator: env.SITE_OPERATOR ?? "[Company name: set SITE_OPERATOR]",
  address: env.SITE_ADDRESS ?? "[Postal address: set SITE_ADDRESS]",
  contactEmail: env.CONTACT_EMAIL ?? "[set CONTACT_EMAIL]",
  grievance: {
    name: env.GRIEVANCE_OFFICER_NAME ?? "[Name: set GRIEVANCE_OFFICER_NAME]",
    email: env.GRIEVANCE_OFFICER_EMAIL ?? env.CONTACT_EMAIL ?? "[set GRIEVANCE_OFFICER_EMAIL]",
  },
  /** Date shown as "Last updated" on the legal pages. Change it when the texts change. */
  legalUpdated: "9 December 2026",
};

/** Whether all legal settings are filled in (shown on the admin dashboard otherwise). */
export const legalSettingsMissing = () =>
  (["SITE_OPERATOR", "SITE_ADDRESS", "CONTACT_EMAIL", "GRIEVANCE_OFFICER_NAME", "GRIEVANCE_OFFICER_EMAIL"] as const).filter((k) => !env[k]);
