/**
 * Plain class strings for form controls. Kept out of the "use client" form module so
 * server components can import them as strings (not client references).
 */
export const controlBase =
  "block w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-fg placeholder:text-fg-muted/70 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15 aria-[invalid=true]:border-danger disabled:bg-muted disabled:text-fg-muted";
export const inputClass = `${controlBase} h-11`;
export const selectClass = `${controlBase} h-11 pr-8`;
export const textareaClass = `${controlBase} min-h-24 py-2.5 leading-relaxed`;
export const checkboxClass = "size-4 shrink-0 rounded border-line accent-[var(--brand)]";
export const labelClass = "mb-1.5 block text-sm font-medium text-fg";
export const cardClass = "rounded-2xl border border-line bg-surface";
