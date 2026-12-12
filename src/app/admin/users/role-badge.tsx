import { Badge } from "@/components/admin/page-header";

export function RoleBadge({ role }: { role: string }) {
  if (role === "ADMIN") return <Badge tone="danger">Admin</Badge>;
  if (role === "EDITOR") return <Badge tone="brand">Editor</Badge>;
  return <Badge>User</Badge>;
}
