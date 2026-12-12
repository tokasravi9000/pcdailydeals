import { formatSpec, type SpecFieldLite } from "@/lib/catalog/specs";

type Field = SpecFieldLite & { group: string | null };

export function SpecsTable({ fields, specs }: { fields: Field[]; specs: Record<string, unknown> }) {
  const groups = new Map<string, { label: string; value: string }[]>();
  for (const f of fields) {
    const value = formatSpec(f, specs[f.key]);
    if (!value) continue;
    const g = f.group ?? "General";
    const rows = groups.get(g) ?? [];
    rows.push({ label: f.label, value });
    groups.set(g, rows);
  }
  if (!groups.size) return <p className="text-sm text-fg-muted">No specifications yet.</p>;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {[...groups.entries()].map(([group, rows]) => (
        <table key={group} className="w-full text-sm">
          <caption className="mb-2 text-left text-xs font-semibold uppercase tracking-wide text-fg-muted">{group}</caption>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-line last:border-b-0">
                <th scope="row" className="w-1/2 py-2.5 pr-4 text-left font-normal text-fg-muted">
                  {r.label}
                </th>
                <td className="py-2.5 font-medium">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}
