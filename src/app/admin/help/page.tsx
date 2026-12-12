import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { proseClass } from "@/components/legal/legal-page";
import { requireStaff } from "@/lib/auth/session";
import { loadGuide } from "@/lib/help/guide";
import { HelpToc } from "./toc";

export const metadata: Metadata = { title: "Help" };
export const instant = false;

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function HelpPage() {
  await requireStaff();
  const guide = await loadGuide();
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_15rem] xl:gap-12">
      <div className="min-w-0">
        <PageHeader title="Help & user guide" description={guide.intro} />
        <p className="-mt-6 mb-8 text-xs text-fg-muted">Last updated {dateFmt.format(guide.updatedAt)} · edit docs/user-guide.md to change this page.</p>
        <div className="lg:hidden">
          <HelpToc toc={guide.toc} variant="mobile" />
        </div>
        {/* The guide is our own Markdown file from the repo, rendered on the server. */}
        <article className={`help-guide max-w-3xl ${proseClass}`} dangerouslySetInnerHTML={{ __html: guide.html }} />
      </div>
      <aside className="hidden lg:block">
        <HelpToc toc={guide.toc} variant="sidebar" />
      </aside>
    </div>
  );
}
