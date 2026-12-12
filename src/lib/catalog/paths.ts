/** Product URL: /<category slug>/<product slug>. */
export const productPath = (categorySlug: string, productSlug: string) => `/${categorySlug}/${productSlug}`;

/** Appends Next.js searchParams to a path (used when redirecting old URLs). */
export function withQuery(path: string, sp: Record<string, string | string[] | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) q.append(k, x);
  const qs = q.toString();
  return qs ? `${path}?${qs}` : path;
}
