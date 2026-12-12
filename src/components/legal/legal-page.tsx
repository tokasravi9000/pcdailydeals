import { Breadcrumbs } from "@/components/layout/breadcrumbs";

/** Typography for long texts (legal pages, the bot page). */
export const proseClass =
  "text-[15px] leading-7 text-fg/90 [&_a]:font-medium [&_a]:text-brand [&_a:hover]:underline [&_h2]:mt-10 [&_h2]:scroll-mt-24 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-fg [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-fg [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5 [&_code]:font-mono [&_code]:text-[13px] [&_table]:mt-4 [&_table]:w-full [&_table]:text-sm [&_th]:border-b [&_th]:border-line [&_th]:py-2 [&_th]:pr-4 [&_th]:text-left [&_td]:border-b [&_td]:border-line [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top";

export function LegalPage({
  title,
  intro,
  updated,
  template = true,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  updated?: string;
  /** Shows the "template, needs a lawyer's review" note. */
  template?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ name: title }]} />
      <article className="mt-5">
        <header>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
          {updated && <p className="mt-2 text-sm text-fg-muted">Last updated: {updated}</p>}
          {intro && <p className="mt-4 text-lg text-fg-muted">{intro}</p>}
        </header>
        {template && (
          <p className="mt-6 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn" data-legal-template>
            Template text: this page has not yet been reviewed by a lawyer and may change.
          </p>
        )}
        <div className={`mt-6 ${proseClass}`}>{children}</div>
      </article>
    </div>
  );
}
