export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-soft to-transparent" aria-hidden />
      <div className="relative mx-auto flex max-w-md flex-col px-4 py-12 sm:py-16">{children}</div>
    </div>
  );
}
