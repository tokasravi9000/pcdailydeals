import { Badge } from "@/components/admin/page-header";

export function ProductStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "PUBLISHED":
      return <Badge tone="best">Published</Badge>;
    case "DRAFT":
      return <Badge tone="warn">Draft</Badge>;
    case "ARCHIVED":
      return <Badge>Archived</Badge>;
    case "MERGED":
      return <Badge tone="brand">Merged</Badge>;
    default:
      return <Badge>{status}</Badge>;
  }
}
