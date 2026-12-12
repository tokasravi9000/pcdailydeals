/**
 * Adds spec fields from prisma/seed/categories.ts that a category doesn't have yet, without
 * touching anything else (unlike db:seed, which rebuilds the catalogue). Existing fields,
 * including ones changed in the admin, are left alone.
 *
 *   npm run db:sync-specs
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { categories } from "../prisma/seed/categories";

async function main() {
  let added = 0;
  for (const c of categories) {
    const cat = await db.category.findUnique({ where: { slug: c.slug }, include: { specFields: true } });
    if (!cat) continue;
    const max = Math.max(0, ...cat.specFields.map((f) => f.sortOrder));
    const missing = c.fields.filter((f) => !cat.specFields.some((x) => x.key === f.key));
    for (const [i, f] of missing.entries()) {
      await db.specField.create({
        data: {
          categoryId: cat.id, key: f.key, label: f.label, group: f.group ?? null, type: f.type, unit: f.unit ?? null,
          options: f.options ?? [], filterable: f.filterable ?? true, matchKey: f.matchKey ?? false,
          showInCard: f.showInCard ?? false, required: f.required ?? false,
          sortOrder: c.fields.indexOf(f) >= 0 ? c.fields.indexOf(f) : max + i + 1,
        },
      });
      added++;
      console.log(`+ ${c.slug}.${f.key}`);
    }
    // Options added to existing ENUM/MULTI fields in the seed file are merged in.
    for (const f of c.fields) {
      const ex = cat.specFields.find((x) => x.key === f.key);
      const extra = (f.options ?? []).filter((o) => ex && !ex.options.includes(o));
      if (ex && extra.length) {
        await db.specField.update({ where: { id: ex.id }, data: { options: [...ex.options, ...extra] } });
        console.log(`~ ${c.slug}.${f.key}: +${extra.join(", ")}`);
      }
    }
  }
  console.log(`${added} field(s) added. Restart npm run dev to see them on the site.`);
}
main().finally(() => db.$disconnect());
