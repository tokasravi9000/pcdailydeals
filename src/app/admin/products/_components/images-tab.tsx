"use client";

import clsx from "clsx";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { inputClass } from "@/components/ui/styles";
import { toast } from "@/components/ui/toaster";
import type { ProductInput } from "@/lib/products/schema";
import { Section, useFieldId } from "./field";

const MAX_IMAGES = 20;
const MAX_BYTES = 10 * 1024 * 1024;
/** For the file picker. The server checks the real content, so the client only filters obvious non-images. */
const ACCEPT = ".jpg,.jpeg,.jfif,.png,.webp,.avif,.gif,image/jpeg,image/png,image/webp,image/avif,image/gif";
const looksLikeImage = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|jfif|png|webp|avif|gif)$/i.test(f.name);

type Uploaded = { id: string; key: string; alt: string; suggestedAlt: string; thumb: string; medium: string };

export function ImagesTab() {
  const fid = useFieldId();
  const { control, register, getValues, formState: { errors } } = useFormContext<ProductInput>();
  const { fields, append, remove, move } = useFieldArray({ control, name: "images", keyName: "_k" });
  const [uploading, setUploading] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  async function upload(files: FileList | File[]) {
    const list = [...files];
    const room = MAX_IMAGES - getValues("images").length - uploading.length;
    if (list.length > room) toast.error(`At most ${MAX_IMAGES} images: ${list.length - Math.max(room, 0)} skipped.`);
    const ok = list.slice(0, Math.max(room, 0)).filter((f) => {
      if (!looksLikeImage(f)) return void toast.error(`${f.name}: not an image. Use JPG, PNG, WebP, AVIF or GIF.`), false;
      if (f.size > MAX_BYTES) return void toast.error(`${f.name}: larger than 10 MB.`), false;
      return true;
    });
    // Three at a time keeps the server's image processing responsive.
    const queue = [...ok];
    const worker = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        const tag = `${f.name}-${Math.random()}`;
        setUploading((u) => [...u, tag]);
        try {
          const body = new FormData();
          body.append("file", f);
          const res = await fetch("/api/admin/images", { method: "POST", body });
          const json = (await res.json().catch(() => ({}))) as Partial<Uploaded> & { error?: string };
          if (!res.ok || !json.id) throw new Error(json.error ?? `Upload failed (${res.status}).`);
          const name = getValues("name").trim();
          append({ id: json.id, key: json.key!, alt: name || json.suggestedAlt || "", thumb: json.thumb!, medium: json.medium! });
        } catch (e) {
          toast.error(`${f.name}: ${e instanceof Error ? e.message : "upload failed"}`);
        } finally {
          setUploading((u) => u.filter((x) => x !== tag));
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }

  const onDragEnd = ({ active, over: target }: DragEndEvent) => {
    if (!target || active.id === target.id) return;
    const from = fields.findIndex((f) => f.id === active.id);
    const to = fields.findIndex((f) => f.id === target.id);
    if (from >= 0 && to >= 0) move(from, to);
  };

  const imageErrors = errors.images as unknown as ({ alt?: { message?: string } } | undefined)[] | { message?: string } | undefined;

  return (
    <Section
      title="Images"
      description="The first image is the main one (cards, search, sharing). Drag to reorder. Each upload is converted to WebP in three sizes (200, 600, 1200 px)."
    >
      <div
        role="button"
        tabIndex={0}
        aria-describedby={hintId}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), inputRef.current?.click())}
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) void upload(e.dataTransfer.files); }}
        className={clsx(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors",
          over ? "border-brand bg-brand-soft" : "border-line hover:border-brand/60 hover:bg-muted/50",
        )}
      >
        <ImagePlus className="size-7 text-fg-muted" aria-hidden />
        <p className="text-sm font-medium">Drop images here or click to choose</p>
        <p id={hintId} className="text-xs text-fg-muted">JPG / JPEG, PNG, WebP, AVIF or GIF · up to 10 MB · at least 200 px · max {MAX_IMAGES} images</p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose images"
          onChange={(e) => { if (e.target.files?.length) void upload(e.target.files); e.target.value = ""; }}
        />
      </div>

      {(fields.length > 0 || uploading.length > 0) && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={fields.map((f) => f.id)} strategy={rectSortingStrategy}>
            <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {fields.map((f, i) => {
                const err = Array.isArray(imageErrors) ? imageErrors[i]?.alt?.message : undefined;
                return (
                  <SortableImage key={f._k} id={f.id} thumb={f.thumb} main={i === 0} index={i}>
                    <label htmlFor={fid(`img-alt-${i}`)} className="sr-only">Alt text for image {i + 1}</label>
                    <input
                      id={fid(`img-alt-${i}`)}
                      {...register(`images.${i}.alt`)}
                      placeholder="Alt text (describe the image)"
                      aria-invalid={err ? true : undefined}
                      className={clsx(inputClass, "!h-9 text-xs")}
                    />
                    {err && <p className="text-xs text-danger">{err}</p>}
                    <div className="flex items-center justify-between">
                      {i === 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand"><Star className="size-3.5 fill-current" aria-hidden /> Main image</span>
                      ) : (
                        <button type="button" onClick={() => move(i, 0)} className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-brand">
                          <Star className="size-3.5" aria-hidden /> Make main
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => remove(i)}
                        className="rounded-md p-1 text-fg-muted hover:bg-danger-soft hover:text-danger"
                        aria-label={`Remove image ${i + 1}`}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </div>
                  </SortableImage>
                );
              })}
              {uploading.map((u) => (
                <li key={u} className="grid aspect-square place-items-center rounded-xl border border-line bg-muted/50">
                  <Loader2 className="size-6 animate-spin text-fg-muted" aria-label="Uploading" />
                </li>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      {fields.length > 0 && <p className="mt-3 text-xs text-fg-muted">Removed images are deleted from storage when you save.</p>}
    </Section>
  );
}

function SortableImage({ id, thumb, main, index, children }: { id: string; thumb: string; main: boolean; index: number; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={clsx("flex flex-col gap-2 rounded-xl border bg-surface p-2", main ? "border-brand" : "border-line", isDragging && "z-10 shadow-lg")}
    >
      <div className="relative aspect-square overflow-hidden rounded-lg bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- our own WebP thumbnail */}
        <img src={thumb} alt="" className="size-full object-contain" />
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag image ${index + 1} to reorder`}
          className="absolute left-1.5 top-1.5 cursor-grab rounded-md bg-surface/90 p-1 text-fg-muted shadow-sm hover:text-fg active:cursor-grabbing"
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
      </div>
      {children}
    </li>
  );
}
