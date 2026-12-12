import "server-only";
import { descendantIdsOf, flattenTree, MAX_DEPTH, subtreeHeight, type AdminCategory } from "@/lib/admin/categories";

/** Parent choices, indented, with impossible ones (itself, its branch, too deep) disabled. */
export function parentOptions(all: AdminCategory[], self?: string) {
  const blocked = self ? new Set([self, ...descendantIdsOf(all, self)]) : new Set<string>();
  const height = self ? subtreeHeight(all, self) : 1;
  return flattenTree(all).map(({ c, depth }) => ({
    value: c.id,
    label: `${"   ".repeat(depth - 1)}${depth > 1 ? "└ " : ""}${c.name}`,
    disabled: blocked.has(c.id) || depth + height > MAX_DEPTH,
  }));
}
