import "server-only";

/** A manual price applies while it is set and not past its end date. */
export function overrideActive(o: { overridePrice: number | null; overrideUntil: Date | null }, at = Date.now()) {
  return o.overridePrice !== null && (!o.overrideUntil || o.overrideUntil.getTime() > at);
}

export const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
