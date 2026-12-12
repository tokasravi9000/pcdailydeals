import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth/session";
import { feedQueue } from "@/lib/feeds/queue";
import { SourceForm } from "../forms";
import { shopOptions } from "../shops";

export const metadata: Metadata = { title: "New source" };
export const instant = false;

export default async function NewSourcePage() {
  await requireAdmin();
  const shops = await shopOptions();
  return (
    <>
      <PageHeader
        title="New feed source"
        description="Step 1: where the feed comes from. Next you check the preview and map the columns, then run the first import."
        back={{ href: "/admin/sources", label: "Feeds & sources" }}
      />
      <div className="rounded-2xl border border-line bg-surface p-6">
        <SourceForm
          shops={shops}
          redis={Boolean(feedQueue())}
          initialValues={{
            name: "", shopId: "", format: "csv", preset: "generic-csv", delimiter: "auto", itemPath: "", priceUnit: "rupees",
            inputMode: "file", url: "", schedule: "", enabled: true,
          }}
        />
      </div>
    </>
  );
}
