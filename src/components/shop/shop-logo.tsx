import clsx from "clsx";

/** Shop logo, or the first two letters of its name when it has none. */
export function ShopLogo({ name, logoUrl, size = "md" }: { name: string; logoUrl: string | null; size?: "md" | "lg" }) {
  const box = size === "lg" ? "size-16 rounded-2xl text-xl" : "size-10 rounded-xl text-sm";
  return logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element -- small local SVG logos
    <img src={logoUrl} alt="" width={size === "lg" ? 64 : 40} height={size === "lg" ? 64 : 40} className={clsx(box, "shrink-0 bg-surface object-contain")} />
  ) : (
    <span className={clsx(box, "grid shrink-0 place-items-center bg-muted font-bold")}>{name.slice(0, 2)}</span>
  );
}
