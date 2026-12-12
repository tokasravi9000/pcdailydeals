import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Badge, Notice, PageHeader } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { getAdminCategories } from "@/lib/admin/categories";
import { requireStaff } from "@/lib/auth/session";
import { categoryIndex } from "@/lib/catalog/categories";
import { db } from "@/lib/db";
import { deleteCategoryAction, deleteSpecFieldAction } from "../actions";
import { CategoryForm, SpecFieldForm, type SpecFieldValues } from "../forms";
import { SPEC_TYPES } from "../spec-types";
import { parentOptions } from "../parent-options";

export const metadata: Metadata = { title: "Edit category" };
export const instant = false;

const TYPE_LABEL = Object.fromEntries(SPEC_TYPES.map((t) => [t.value, t.label.replace(/ \(.*\)$/, "")]));

export default async function EditCategoryPage({ params, searchParams }: PageProps<"/admin/categories/[id]">) {
  await requireStaff();
  const [{ id }, sp, all] = await Promise.all([params, searchParams, getAdminCategories()]);
  const cat = all.find((c) => c.id === id);
  if (!cat) notFound();

  const idx = categoryIndex(all);
  const chain = idx.chain(cat);
  const [fields, history] = await Promise.all([
    db.specField.findMany({ where: { categoryId: { in: chain.map((c) => c.id) } }, orderBy: [{ sortOrder: "asc" }, { label: "asc" }] }),
    db.categorySlugHistory.findMany({ where: { categoryId: id }, orderBy: { createdAt: "desc" } }),
  ]);
  const own = fields.filter((f) => f.categoryId === id);
  const inherited = fields.filter((f) => f.categoryId !== id);
  const children = all.filter((c) => c.parentId === id);
  const canDelete = cat._count.products === 0 && children.length === 0;
  const path = idx.path(cat);
  const visible = chain.every((c) => all.find((x) => x.id === c.id)?.active);

  const toValues = (f: (typeof own)[number]): SpecFieldValues => ({
    id: f.id, key: f.key, label: f.label, group: f.group ?? "", type: f.type, unit: f.unit ?? "",
    options: f.options.join("\n"), sortOrder: String(f.sortOrder),
    filterable: f.filterable, matchKey: f.matchKey, showInCard: f.showInCard, required: f.required,
  });
  const nextOrder = Math.max(0, ...own.map((f) => f.sortOrder)) + 10;

  return (
    <>
      <PageHeader
        title={cat.name}
        description={chain.length > 1 ? chain.slice(0, -1).map((c) => c.name).join(" › ") : "Top-level group"}
        back={{ href: "/admin/categories", label: "Categories" }}
        actions={
          <>
            {chain.length < 3 && (
              <Link href={`/admin/categories/new?parent=${cat.id}`} className={buttonClass("secondary", "md")}>
                <Plus className="size-4" aria-hidden /> Sub-category
              </Link>
            )}
            {visible && (
              <a href={path} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md")}>
                <ExternalLink className="size-4" aria-hidden /> View page
              </a>
            )}
          </>
        }
      />
      {sp.created && <Notice>Category created. Add its spec fields below.</Notice>}
      {sp.error === "not-empty" && <Notice tone="error">Only empty categories can be deleted: move its products and sub-categories first.</Notice>}

      <section aria-labelledby="details" className="rounded-2xl border border-line bg-surface p-6">
        <h2 id="details" className="mb-5 text-lg font-semibold">Details</h2>
        <CategoryForm
          parents={parentOptions(all, cat.id)}
          currentUrl={path}
          initialValues={{
            id: cat.id, name: cat.name, shortName: cat.shortName ?? "", slug: cat.slug, parentId: cat.parentId ?? "",
            icon: cat.icon ?? "", intro: cat.intro ?? "", imageUrl: cat.imageUrl ?? "", metaTitle: cat.metaTitle ?? "",
            metaDescription: cat.metaDescription ?? "", isDigital: cat.isDigital, showInMenu: cat.showInMenu, active: cat.active,
          }}
        />
        {history.length > 0 && (
          <p className="mt-5 text-xs text-fg-muted">
            Old slugs that redirect here: {history.map((h) => <code key={h.slug} className="mr-2 font-mono">{h.slug}</code>)}
          </p>
        )}
      </section>

      <section aria-labelledby="fields" className="mt-8 rounded-2xl border border-line bg-surface p-6">
        <h2 id="fields" className="text-lg font-semibold">Spec fields</h2>
        <p className="mt-1 text-sm text-fg-muted">
          The template for products in this category{children.length ? " and its sub-categories" : ""}. Filterable fields become
          filters on the category page; variant keys keep e.g. 8 GB and 16 GB versions apart when offers are matched.
        </p>

        {inherited.length > 0 && (
          <div className="mt-5">
            <h3 className="text-sm font-semibold">Inherited</h3>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {inherited.map((f) => (
                <li key={f.id} className="rounded-lg border border-line px-2 py-1 text-xs">
                  {f.label} <span className="font-mono text-fg-muted">{f.key}</span>{" "}
                  <span className="text-fg-muted">· from {idx.byId.get(f.categoryId)?.name}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <ul className="mt-5 divide-y divide-line rounded-xl border border-line">
          {own.length === 0 && <li className="px-4 py-6 text-center text-sm text-fg-muted">No fields yet.</li>}
          {own.map((f) => (
            <li key={f.id}>
              <details className="group">
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm hover:bg-muted/50">
                  <span className="w-8 text-xs tabular-nums text-fg-muted">{f.sortOrder}</span>
                  <span className="font-medium">{f.label}</span>
                  <code className="font-mono text-xs text-fg-muted">{f.key}</code>
                  <span className="text-xs text-fg-muted">
                    {TYPE_LABEL[f.type]}
                    {f.unit ? ` · ${f.unit}` : ""}
                    {f.options.length ? ` · ${f.options.length} values` : ""}
                    {f.group ? ` · ${f.group}` : ""}
                  </span>
                  <span className="ml-auto flex gap-1">
                    {f.filterable && <Badge tone="brand">Filter</Badge>}
                    {f.matchKey && <Badge>Variant</Badge>}
                    {f.showInCard && <Badge>Card</Badge>}
                    {f.required && <Badge tone="warn">Required</Badge>}
                  </span>
                </summary>
                <div className="border-t border-line bg-bg/50 p-4">
                  <SpecFieldForm categoryId={cat.id} initialValues={toValues(f)} />
                  <form action={deleteSpecFieldAction.bind(null, cat.id, f.id)} className="mt-4 border-t border-line pt-4">
                    <ConfirmButton message={`Delete the field “${f.label}”?`} className={buttonClass("ghost", "sm", "text-danger")}>
                      <Trash2 className="size-4" aria-hidden /> Delete field
                    </ConfirmButton>
                    <span className="ml-2 text-xs text-fg-muted">Product values stay stored but are no longer shown or filterable.</span>
                  </form>
                </div>
              </details>
            </li>
          ))}
        </ul>

        <div className="mt-6 rounded-xl border border-dashed border-line p-4">
          <h3 className="mb-4 text-sm font-semibold">Add a field</h3>
          <SpecFieldForm
            categoryId={cat.id}
            initialValues={{
              key: "", label: "", group: "", type: "NUMBER", unit: "", options: "", sortOrder: String(nextOrder),
              filterable: true, matchKey: false, showInCard: false, required: false,
            }}
          />
        </div>
      </section>

      <section aria-labelledby="danger" className="mt-8 rounded-2xl border border-danger/30 p-6">
        <h2 id="danger" className="text-lg font-semibold">Delete category</h2>
        {canDelete ? (
          <form action={deleteCategoryAction.bind(null, cat.id)} className="mt-3 flex flex-wrap items-center gap-3">
            <ConfirmButton message={`Delete the category “${cat.name}”?`} className={buttonClass("danger", "md")}>
              <Trash2 className="size-4" aria-hidden /> Delete “{cat.name}”
            </ConfirmButton>
            <span className="text-sm text-fg-muted">Removes the category and its spec fields. Can&apos;t be undone.</span>
          </form>
        ) : (
          <p className="mt-2 text-sm text-fg-muted">
            It has {cat._count.products} product{cat._count.products === 1 ? "" : "s"} and {children.length} sub-categor
            {children.length === 1 ? "y" : "ies"}. Only empty categories can be deleted — switch it off with “Active” instead.
          </p>
        )}
      </section>
    </>
  );
}
