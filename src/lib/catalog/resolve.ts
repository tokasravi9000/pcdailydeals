import "server-only";
import { categoryIndex, getAllCategories, getCategorySlugHistory } from "./categories";

/**
 * Looks up a category by slug together with the index helpers. `renamed` is set when the
 * slug is an old one: the caller redirects to the category's current URL.
 */
export async function resolveCategory(slug: string) {
  const [all, history] = await Promise.all([getAllCategories(), getCategorySlugHistory()]);
  const idx = categoryIndex(all);
  const category = idx.bySlug.get(slug) ?? null;
  const renamedId = category ? undefined : history[slug];
  const renamed = renamedId ? (idx.byId.get(renamedId) ?? null) : null;
  return { category, renamed, idx, history };
}
