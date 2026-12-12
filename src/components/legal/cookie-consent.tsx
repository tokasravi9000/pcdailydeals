"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Cookie } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** Cookie that stores the choice ("necessary" or "all") for a year. */
export const CONSENT_COOKIE = "pcdd_consent";
export type Consent = "necessary" | "all";

const EVENT = "pcdd:consent";
const OPEN_EVENT = "pcdd:consent-open";
let reopened = false;

function read(): Consent | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=(necessary|all)`));
  return (m?.[1] as Consent | undefined) ?? null;
}

function subscribe(cb: () => void) {
  const open = () => {
    reopened = true;
    cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener(OPEN_EVENT, open);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener(OPEN_EVENT, open);
  };
}

/** "open" when the banner should show, otherwise the stored choice. "server" during server rendering. */
const snapshot = () => (reopened ? "open" : (read() ?? "open"));

/** For optional features (e.g. statistics added later): true only after "Allow optional cookies". */
export function hasOptionalConsent() {
  return typeof document !== "undefined" && read() === "all";
}

/** Shows the banner again (footer "Cookie settings"). */
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

function choose(value: Consent) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${365 * 86_400}; SameSite=Lax${secure}`;
  reopened = false;
  window.dispatchEvent(new Event(EVENT));
}

export function CookieConsent() {
  const state = useSyncExternalStore(subscribe, snapshot, () => "server");
  if (state !== "open") return null;
  const current = read();
  return (
    <section
      role="region"
      aria-label="Cookie settings"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-2xl border border-line bg-surface p-5 shadow-2xl sm:inset-x-6 sm:bottom-6"
    >
      <div className="flex gap-3">
        <Cookie className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
        <div className="text-sm leading-6">
          <h2 className="font-semibold">Cookies on PCdailydeals</h2>
          <p className="mt-1 text-fg-muted">
            We only use cookies that are needed for sign-in, security and remembering this choice. If we add optional cookies (such as statistics),
            they stay off unless you allow them here. No advertising cookies. <Link href="/cookies" className="font-medium text-brand hover:underline">Cookie details</Link>
          </p>
          {current && <p className="mt-1 text-xs text-fg-muted">Your current choice: {current === "all" ? "optional cookies allowed" : "necessary only"}.</p>}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => choose("necessary")} className={buttonClass("secondary", "md")}>
              Necessary only
            </button>
            <button type="button" onClick={() => choose("all")} className={buttonClass("primary", "md")}>
              Allow optional cookies
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      Cookie settings
    </button>
  );
}
