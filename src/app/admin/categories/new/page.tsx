import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { getAdminCategories } from "@/lib/admin/categories";
import { requireStaff } from "@/lib/auth/session";
import { CategoryForm } from "../forms";
import { parentOptions } from "../parent-options";

export const metadata: Metadata = { title: "New category" };
export const instant = false;

export default async function NewCategoryPage({ searchParams }: PageProps<"/admin/categories/new">) {
  await requireStaff();
  const [all, sp] = await Promise.all([getAdminCategories(), searchParams]);
  const parent = typeof sp.parent === "string" && all.some((c) => c.id === sp.parent) ? sp.parent : "";
  return (
    <>
      <PageHeader
        title="New category"
        description="After creating it, add spec fields (they become filters). Products arrive from feeds or are added by hand."
        back={{ href: "/admin/categories", label: "Categories" }}
      />
      <div className="rounded-2xl border border-line bg-surface p-6">
        <CategoryForm
          parents={parentOptions(all)}
          initialValues={{
            name: "", shortName: "", slug: "", parentId: parent, icon: "", intro: "", imageUrl: "",
            metaTitle: "", metaDescription: "", isDigital: false, showInMenu: true, active: true,
          }}
        />
      </div>
    </>
  );
}
