"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Archive, Copy, Eye, FileText, MoreHorizontal, Pencil, Send, Trash2, GitMerge } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toaster";
import { deleteProductAction, duplicateProductAction, setProductStatusAction } from "../actions";

/** The "⋯" menu on each row of the product list. */
export function ProductRowActions({ id, name, status, path, returnTo }: { id: string; name: string; status: string; path: string; returnTo: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const setStatus = (s: "DRAFT" | "PUBLISHED" | "ARCHIVED", label: string) =>
    start(async () => {
      await setProductStatusAction(id, s);
      toast.success(`${name}: ${label}.`);
      router.refresh();
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        aria-label={`Actions for ${name}`}
        className="rounded-lg p-1.5 text-fg-muted hover:bg-muted hover:text-fg disabled:opacity-50"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={() => router.push(`/admin/products/${id}/edit`)}>
          <Pencil className="size-4" aria-hidden /> Edit
        </DropdownMenuItem>
        {status === "PUBLISHED" && (
          <DropdownMenuItem onSelect={() => window.open(path, "_blank", "noopener")}>
            <Eye className="size-4" aria-hidden /> View on site
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => start(() => duplicateProductAction(id))}>
          <Copy className="size-4" aria-hidden /> Duplicate as draft
        </DropdownMenuItem>
        {status !== "MERGED" && (
          <DropdownMenuItem onSelect={() => router.push(`/admin/matching/merge?from=${id}`)}>
            <GitMerge className="size-4" aria-hidden /> Merge into another…
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {status !== "PUBLISHED" && status !== "MERGED" && (
          <DropdownMenuItem onSelect={() => setStatus("PUBLISHED", "published")}>
            <Send className="size-4" aria-hidden /> Publish
          </DropdownMenuItem>
        )}
        {status !== "DRAFT" && status !== "MERGED" && (
          <DropdownMenuItem onSelect={() => setStatus("DRAFT", "moved to drafts")}>
            <FileText className="size-4" aria-hidden /> Move to drafts
          </DropdownMenuItem>
        )}
        {status !== "ARCHIVED" && status !== "MERGED" && (
          <DropdownMenuItem onSelect={() => setStatus("ARCHIVED", "archived")}>
            <Archive className="size-4" aria-hidden /> Archive
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          danger
          onSelect={() => {
            if (!window.confirm(`Delete “${name}”? Feed offers go back to the matching queue; typed-in offers and images are deleted.`)) return;
            start(() => deleteProductAction(id, returnTo));
          }}
        >
          <Trash2 className="size-4" aria-hidden /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
