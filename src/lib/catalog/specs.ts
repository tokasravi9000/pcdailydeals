import type { SpecType } from "@/generated/prisma/enums";

export type SpecFieldLite = { key: string; label: string; type: SpecType; unit: string | null };

/** Human-readable spec value: "16 GB", "Yes", "Windows, macOS". */
export function formatSpec(field: SpecFieldLite, value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (field.type === "BOOLEAN") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ");
  if (field.type === "NUMBER" && typeof value === "number") {
    if (field.unit === "GB" && value >= 1000 && value % 1000 === 0) return `${value / 1000} TB`;
    const n = value.toLocaleString("en-IN");
    if (!field.unit) return n;
    return field.unit === '"' ? `${n}"` : `${n} ${field.unit}`;
  }
  return String(value);
}
