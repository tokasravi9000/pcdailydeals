import type { RunStatus } from "@/generated/prisma/enums";
import { Badge } from "@/components/admin/page-header";

export { scheduleLabel } from "./schedules";

const RUN: Record<RunStatus, { label: string; tone: "muted" | "brand" | "best" | "warn" | "danger" }> = {
  QUEUED: { label: "Queued", tone: "muted" },
  RUNNING: { label: "Running", tone: "brand" },
  SUCCESS: { label: "Success", tone: "best" },
  PARTIAL: { label: "With errors", tone: "warn" },
  FAILED: { label: "Failed", tone: "danger" },
};

export function RunStatusBadge({ status }: { status: RunStatus | null }) {
  if (!status) return null;
  return <Badge tone={RUN[status].tone}>{RUN[status].label}</Badge>;
}
