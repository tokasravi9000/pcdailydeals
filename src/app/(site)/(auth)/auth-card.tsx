export function AuthCard({ title, subtitle, children, footer }: {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <>
      <div className="rounded-3xl border border-line bg-surface p-6 shadow-xl shadow-black/5 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-fg-muted">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
      {footer && <div className="mt-6 text-center text-sm text-fg-muted">{footer}</div>}
    </>
  );
}

export function FormSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i}>
          <div className="mb-1.5 h-4 w-24 rounded bg-muted" />
          <div className="h-11 rounded-xl bg-muted" />
        </div>
      ))}
      <div className="h-11 rounded-xl bg-brand-soft" />
    </div>
  );
}
