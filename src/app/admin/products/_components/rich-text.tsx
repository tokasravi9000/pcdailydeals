"use client";

import clsx from "clsx";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Heading3, Italic, Link2, List, ListOrdered, Quote, Redo2, Underline, Undo2, Unlink } from "lucide-react";
import { useEffect } from "react";

/**
 * Description editor (Tiptap). Produces simple HTML: headings, bold/italic/underline, lists,
 * quotes and links. The server sanitises it again before saving.
 */
export function RichTextEditor({ id, value, onChange, invalid }: { id: string; value: string; onChange: (html: string) => void; invalid?: boolean }) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        link: { openOnClick: false, autolink: true, protocols: ["https", "http", "mailto"], HTMLAttributes: { rel: "nofollow noopener", target: "_blank" } },
      }),
    ],
    content: value,
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        class: "rich-text min-h-48 px-3.5 py-3 text-sm leading-relaxed focus:outline-none",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });

  // Outside changes (restoring a local draft, a reset after saving).
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    if (value !== current) editor.commands.setContent(value || "", { emitUpdate: false });
  }, [editor, value]);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            h2: e.isActive("heading", { level: 2 }),
            h3: e.isActive("heading", { level: 3 }),
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            underline: e.isActive("underline"),
            bullet: e.isActive("bulletList"),
            ordered: e.isActive("orderedList"),
            quote: e.isActive("blockquote"),
            link: e.isActive("link"),
            undo: e.can().undo(),
            redo: e.can().redo(),
          }
        : null,
  });

  const setLink = () => {
    if (!editor) return;
    const prev = (editor.getAttributes("link").href as string | undefined) ?? "https://";
    const url = window.prompt("Link address (https://…)", prev);
    if (url === null) return;
    if (url === "" || url === "https://") editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else if (/^(https?:\/\/|mailto:)/i.test(url)) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  const btn = (label: string, active: boolean | undefined, onClick: () => void, Icon: React.ComponentType<{ className?: string }>, disabled = false) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={!editor || disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={clsx("rounded-md p-1.5 hover:bg-muted disabled:opacity-40", active ? "bg-muted text-fg" : "text-fg-muted")}
    >
      <Icon className="size-4" />
    </button>
  );

  const c = () => editor!.chain().focus();
  return (
    <div
      className={clsx(
        "overflow-hidden rounded-xl border bg-surface focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15",
        invalid ? "border-danger" : "border-line",
      )}
    >
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-0.5 border-b border-line bg-muted/40 px-1.5 py-1">
        {btn("Heading", state?.h2, () => c().toggleHeading({ level: 2 }).run(), Heading2)}
        {btn("Sub-heading", state?.h3, () => c().toggleHeading({ level: 3 }).run(), Heading3)}
        <span className="mx-1 w-px bg-line" aria-hidden />
        {btn("Bold", state?.bold, () => c().toggleBold().run(), Bold)}
        {btn("Italic", state?.italic, () => c().toggleItalic().run(), Italic)}
        {btn("Underline", state?.underline, () => c().toggleUnderline().run(), Underline)}
        <span className="mx-1 w-px bg-line" aria-hidden />
        {btn("Bullet list", state?.bullet, () => c().toggleBulletList().run(), List)}
        {btn("Numbered list", state?.ordered, () => c().toggleOrderedList().run(), ListOrdered)}
        {btn("Quote", state?.quote, () => c().toggleBlockquote().run(), Quote)}
        <span className="mx-1 w-px bg-line" aria-hidden />
        {btn("Link", state?.link, setLink, Link2)}
        {btn("Remove link", false, () => c().unsetLink().run(), Unlink, !state?.link)}
        <span className="ml-auto" />
        {btn("Undo", false, () => c().undo().run(), Undo2, !state?.undo)}
        {btn("Redo", false, () => c().redo().run(), Redo2, !state?.redo)}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
