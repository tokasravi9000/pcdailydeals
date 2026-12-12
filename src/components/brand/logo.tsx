import clsx from "clsx";

/** Wordmark with a price-tag-shaped mark. `tone="light"` for dark backgrounds. */
export function Logo({ tone = "default", className }: { tone?: "default" | "light"; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-2 font-bold tracking-tight", className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <defs>
          <linearGradient id="pcdd-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6366f1" />
            <stop offset="1" stopColor="#06b6d4" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#pcdd-g)" />
        <path d="M9 17.5 15.5 11H23v7.5L16.5 25z" fill="#fff" opacity=".95" />
        <circle cx="19.5" cy="14.5" r="1.8" fill="#4f46e5" />
        <path d="m11.5 12.5 2-4.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className={clsx("text-lg", tone === "light" ? "text-white" : "text-fg")}>
        PC<span className={tone === "light" ? "text-cyan-300" : "text-brand"}>daily</span>deals
      </span>
    </span>
  );
}
