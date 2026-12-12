"use client";

import clsx from "clsx";
import { zodResolver } from "@hookform/resolvers/zod";
import { Copy, ExternalLink, Loader2, RotateCcw, Save, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { FormProvider, useForm, useWatch, type FieldPath } from "react-hook-form";
import { Badge } from "@/components/admin/page-header";
import { buttonClass } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import type { ProductFormOptions } from "@/lib/products/load";
import { checkSpecs, productInputSchema, type ProductInput } from "@/lib/products/schema";
import { duplicateProductAction, saveProductAction } from "../actions";
import { BasicTab } from "./basic-tab";
import { FormIdProvider } from "./field";
import { ImagesTab } from "./images-tab";
import { OffersTab } from "./offers-tab";
import { RelationsTab } from "./relations-tab";
import { SeoTab } from "./seo-tab";
import { SpecsTab } from "./specs-tab";

const AUTOSAVE_MS = 30_000;

const TABS = [
  { value: "basic", label: "Basic info", keys: ["name", "slug", "categoryId", "brandId", "type", "ean", "mpn", "model", "shortDescription", "description", "status", "releasedAt"] },
  { value: "specs", label: "Specifications", keys: ["specs"] },
  { value: "images", label: "Images", keys: ["images"] },
  { value: "offers", label: "Offers", keys: ["offers"] },
  { value: "seo", label: "SEO", keys: ["metaTitle", "metaDescription", "canonicalUrl", "ogImageUrl", "noindex"] },
  { value: "relations", label: "Relations", keys: ["related", "compatible", "variantGroupId", "variantGroupName"] },
] as const;
type TabValue = (typeof TABS)[number]["value"];
const tabOf = (path: string) => TABS.find((t) => (t.keys as readonly string[]).includes(path.split(".")[0]))?.value ?? "basic";

export type ProductMeta = {
  path: string | null;
  status: string; // as stored: DRAFT / PUBLISHED / ARCHIVED / MERGED, or NEW
  updatedAt: string | null;
  lowestTotal: number | null;
  offerCount: number;
  mergedInto?: { id: string; name: string } | null;
  otherEans?: string[];
};

type SaveState =
  | { kind: "idle" }
  | { kind: "saving"; auto: boolean }
  | { kind: "saved"; at: string; auto: boolean }
  | { kind: "local"; at: string }
  | { kind: "error"; message: string; auto: boolean };

const draftKey = (id?: string) => `pcdd:product-draft:${id ?? "new"}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

export function ProductForm({ options, initial, meta: initialMeta }: { options: ProductFormOptions; initial: ProductInput; meta: ProductMeta }) {
  const router = useRouter();
  const formId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const form = useForm<ProductInput>({
    resolver: zodResolver(productInputSchema),
    defaultValues: initial,
    mode: "onTouched",
  });
  const { control, getValues, setValue, setError, clearErrors, reset, trigger, formState } = form;
  const [meta, setMeta] = useState(initialMeta);
  const [tab, setTab] = useState<TabValue>("basic");
  const [brands, setBrands] = useState(options.brands);
  const [variantGroups, setVariantGroups] = useState(options.variantGroups);
  const [slugFollowsName, setSlugFollowsName] = useState(!initial.id && !initial.slug);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [restore, setRestore] = useState<{ at: string; values: ProductInput } | null>(null);
  const [duplicating, startDuplicate] = useTransition();
  const busy = useRef(false);
  const leaving = useRef(false);

  const [id, status, categoryId, name, images, offers] = useWatch({ control, name: ["id", "status", "categoryId", "name", "images", "offers"] });
  const category = options.categories.find((c) => c.id === categoryId);
  const isDirty = formState.isDirty;
  const dirtyRef = useRef(isDirty);
  useEffect(() => {
    dirtyRef.current = isDirty;
  }, [isDirty]);

  // ── A draft kept in this browser (for published products, or when the server can't autosave yet).
  useEffect(() => {
    // localStorage exists only in the browser, so this runs after the first paint.
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem(draftKey(initial.id));
        if (!raw) return;
        const d = JSON.parse(raw) as { at: string; values: ProductInput };
        const newer = !initialMeta.updatedAt || d.at > initialMeta.updatedAt;
        if (newer && JSON.stringify(d.values) !== JSON.stringify(initial)) setRestore(d);
        else localStorage.removeItem(draftKey(initial.id));
      } catch {
        /* storage blocked or corrupt */
      }
    }, 0);
    return () => clearTimeout(t);
  }, [initial, initialMeta.updatedAt]);

  // ── Leave warnings: closing the tab, and clicking a link inside the app.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current && !leaving.current) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (!dirtyRef.current || leaving.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (a.pathname === location.pathname && a.search === location.search) return;
      if (!window.confirm("You have unsaved changes. Leave this page and lose them?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  const applyServerErrors = useCallback(
    (fieldErrors?: Record<string, string>, specErrors?: Record<string, string>) => {
      const paths: string[] = [];
      for (const [k, message] of Object.entries(fieldErrors ?? {})) {
        setError(k as FieldPath<ProductInput>, { type: "server", message });
        paths.push(k);
      }
      for (const [k, message] of Object.entries(specErrors ?? {})) {
        setError(`specs.${k}`, { type: "server", message });
        paths.push(`specs.${k}`);
      }
      return paths;
    },
    [setError],
  );

  /** Saves the form. `then` = "new" opens a fresh form after saving. */
  const submit = useCallback(
    async (intent: "save" | "publish" | "autosave", then?: "new") => {
      if (busy.current) return false;
      const auto = intent === "autosave";
      if (!auto) {
        clearErrors();
        const valid = await trigger();
        const values = getValues();
        const willPublish = intent === "publish" || values.status === "PUBLISHED";
        const specCheck = checkSpecs(category?.fields ?? [], values.specs, willPublish);
        const specPaths = applyServerErrors(undefined, specCheck.errors);
        if (!valid || specPaths.length) {
          const first = Object.keys(form.formState.errors)[0] ?? specPaths[0];
          if (first) setTab(tabOf(first));
          toast.error(specPaths.length && valid ? "Fill in the required specifications to publish." : "Please fix the highlighted fields.");
          return false;
        }
      }
      busy.current = true;
      setSave({ kind: "saving", auto });
      const sent = getValues();
      const sentJson = JSON.stringify(sent);
      try {
        const res = await saveProductAction(sent, intent);
        if (!res.ok) {
          setSave({ kind: "error", message: res.message, auto });
          if (!auto) {
            const paths = applyServerErrors(res.fieldErrors, res.specErrors);
            if (paths[0]) setTab(tabOf(paths[0]));
            toast.error(res.message);
          }
          return false;
        }
        const at = res.updatedAt ?? new Date().toISOString();
        const groupId = res.values?.variantGroupId;
        if (groupId && !variantGroups.some((g) => g.id === groupId)) {
          setVariantGroups((list) => [...list, { id: groupId, name: sent.variantGroupName.trim() || "New group" }]);
        }
        setMeta((m) => ({ ...m, path: res.path, status: res.status, updatedAt: at, lowestTotal: res.lowestTotal ?? m.lowestTotal, offerCount: res.values?.offers.length ?? m.offerCount }));
        if (res.values && JSON.stringify(getValues()) === sentJson) {
          reset(res.values);
        } else {
          // Typed on while autosaving: keep the new edits, take only the IDs the server assigned.
          setValue("id", res.id);
          const known = new Set(sent.offers.map((o) => o.id).filter(Boolean));
          const fresh = res.values?.offers.filter((o) => o.id && !known.has(o.id)) ?? [];
          getValues("offers").forEach((o, i) => {
            if (o.id) return;
            const hit = fresh.find((f) => f.shopId === o.shopId && f.url === o.url.trim());
            if (hit) setValue(`offers.${i}.id`, hit.id);
          });
          if (getValues("variantGroupId") === "new" && res.values?.variantGroupId) setValue("variantGroupId", res.values.variantGroupId);
          if (intent === "publish") setValue("status", "PUBLISHED");
        }
        try {
          localStorage.removeItem(draftKey(sent.id));
          localStorage.removeItem(draftKey(res.id));
        } catch {}
        setRestore(null);
        setSave({ kind: "saved", at, auto });
        if (!auto) toast.success(res.message);
        if (then === "new") {
          leaving.current = true;
          router.push(`/admin/products/new?category=${encodeURIComponent(sent.categoryId)}&n=${Date.now()}`);
        } else if (!sent.id && !auto) {
          // First manual save of a new product: continue on its edit page. (Autosaves stay here; the
          // form already holds the new ID, so the next save updates that draft.)
          router.replace(`/admin/products/${res.id}/edit`);
        }
        return true;
      } catch (e) {
        const message = e instanceof Error && e.message ? "Saving failed: check your connection and try again." : "Saving failed.";
        setSave({ kind: "error", message, auto });
        if (!auto) toast.error(message);
        return false;
      } finally {
        busy.current = false;
      }
    },
    [applyServerErrors, category, clearErrors, form.formState, getValues, reset, router, setValue, trigger, variantGroups],
  );

  // ── Autosave every 30 s: drafts to the server, everything else to this browser only.
  useEffect(() => {
    const t = setInterval(() => {
      if (!dirtyRef.current || busy.current || leaving.current) return;
      const v = getValues();
      const serverDraft = v.status === "DRAFT" && (meta.status === "DRAFT" || meta.status === "NEW");
      const minimal = v.name.trim().length >= 2 && v.slug.trim().length >= 2 && v.categoryId;
      if (serverDraft && minimal) {
        void submit("autosave");
      } else {
        try {
          const at = new Date().toISOString();
          localStorage.setItem(draftKey(v.id), JSON.stringify({ at, values: v }));
          setSave({ kind: "local", at });
        } catch {}
      }
    }, AUTOSAVE_MS);
    return () => clearInterval(t);
  }, [getValues, meta.status, submit]);

  const onDuplicate = () => {
    if (!id) return;
    if (dirtyRef.current && !window.confirm("Unsaved changes are not copied. Duplicate the last saved version?")) return;
    leaving.current = true;
    startDuplicate(() => duplicateProductAction(id));
  };

  const errorCount = (t: (typeof TABS)[number]) => Object.keys(formState.errors).filter((k) => (t.keys as readonly string[]).includes(k)).length;
  const published = meta.status === "PUBLISHED";
  const saving = save.kind === "saving";

  return (
    <FormProvider {...form}>
      <FormIdProvider value={formId}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit("save");
        }}
        className="pb-28"
      >
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight">{name.trim() || (id ? "Untitled product" : "New product")}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
              <StatusBadge status={meta.status} />
              {meta.updatedAt && <span>Last saved {new Date(meta.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>}
              {published && meta.path && (
                <a href={meta.path} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                  View on site <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
          </div>
        </header>

        {meta.mergedInto && (
          <p className="mb-6 rounded-xl border border-line bg-muted/60 px-4 py-3 text-sm">
            This product was merged into <a href={`/admin/products/${meta.mergedInto.id}/edit`} className="font-semibold text-brand hover:underline">{meta.mergedInto.name}</a>. Its URL redirects there.
          </p>
        )}
        {meta.otherEans && meta.otherEans.length > 0 && (
          <p className="mb-6 text-xs text-fg-muted">Also matched by EAN {meta.otherEans.join(", ")} (from feeds).</p>
        )}

        {restore && (
          <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
            <span>
              <strong>Unsaved changes from {time(restore.at)}</strong> were kept in this browser.
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                className={buttonClass("primary", "sm")}
                onClick={() => {
                  reset(initial);
                  for (const [k, v] of Object.entries(restore.values)) setValue(k as keyof ProductInput, v as never, { shouldDirty: true });
                  setRestore(null);
                  toast.success("Changes restored. Save to keep them.");
                }}
              >
                <RotateCcw className="size-4" aria-hidden /> Restore
              </button>
              <button
                type="button"
                className={buttonClass("secondary", "sm")}
                onClick={() => {
                  try { localStorage.removeItem(draftKey(initial.id)); } catch {}
                  setRestore(null);
                }}
              >
                Discard
              </button>
            </span>
          </div>
        )}

        <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)}>
          <TabsList aria-label="Product sections">
            {TABS.map((t) => {
              const n = errorCount(t);
              return (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                  {n > 0 && <span className="grid size-4 place-items-center rounded-full bg-danger text-[10px] font-bold text-white" aria-label={`${n} errors`}>!</span>}
                  {t.value === "images" && <Count n={images.length} />}
                  {t.value === "offers" && <Count n={offers.length} />}
                </TabsTrigger>
              );
            })}
          </TabsList>
          <TabsContent value="basic" forceMount hidden={tab !== "basic"}>
            <BasicTab
              options={options}
              brands={brands}
              onBrandCreated={(b) => setBrands((list) => (list.some((x) => x.id === b.id) ? list : [...list, b].sort((a, c) => a.name.localeCompare(c.name))))}
              slugFollowsName={slugFollowsName}
              setSlugFollowsName={setSlugFollowsName}
              categoryPath={category?.slug ?? ""}
            />
          </TabsContent>
          <TabsContent value="specs">
            <SpecsTab fields={category ? category.fields : null} />
          </TabsContent>
          <TabsContent value="images">
            <ImagesTab />
          </TabsContent>
          <TabsContent value="offers">
            <OffersTab shops={options.shops} />
          </TabsContent>
          <TabsContent value="seo">
            <SeoTab categoryPath={category?.slug ?? ""} lowestTotal={meta.lowestTotal} offerCount={meta.offerCount} />
          </TabsContent>
          <TabsContent value="relations">
            <RelationsTab variantGroups={variantGroups} />
          </TabsContent>
        </Tabs>

        {/* Sticky save bar */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
            <p className="mr-auto flex min-w-0 items-center gap-2 text-sm" aria-live="polite">
              <SaveStatus save={save} dirty={isDirty} />
            </p>
            {id && (
              <button type="button" onClick={onDuplicate} disabled={duplicating || saving} className={buttonClass("ghost", "md")}>
                {duplicating ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                <span className="hidden sm:inline">Duplicate</span>
              </button>
            )}
            <button type="button" onClick={() => void submit("save", "new")} disabled={saving} className={buttonClass("secondary", "md")}>
              Save &amp; add another
            </button>
            {status === "PUBLISHED" ? (
              <button type="button" onClick={() => void submit("save")} disabled={saving} className={buttonClass("primary", "md")}>
                {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
                {published ? "Save changes" : "Save & publish"}
              </button>
            ) : (
              <>
                <button type="button" onClick={() => void submit("save")} disabled={saving} className={buttonClass("secondary", "md")}>
                  {saving && save.kind === "saving" && !save.auto ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
                  {status === "ARCHIVED" ? "Save" : "Save draft"}
                </button>
                <button type="button" onClick={() => void submit("publish")} disabled={saving} className={buttonClass("primary", "md")}>
                  <Send className="size-4" aria-hidden /> Publish
                </button>
              </>
            )}
          </div>
        </div>
      </form>
      </FormIdProvider>
    </FormProvider>
  );
}

function Count({ n }: { n: number }) {
  return n > 0 ? <span className="rounded-full bg-muted px-1.5 text-[11px] font-semibold text-fg-muted">{n}</span> : null;
}

function StatusBadge({ status }: { status: string }) {
  if (status === "NEW") return <Badge>Not saved yet</Badge>;
  if (status === "PUBLISHED") return <Badge tone="best">Published</Badge>;
  if (status === "DRAFT") return <Badge tone="warn">Draft</Badge>;
  if (status === "MERGED") return <Badge tone="brand">Merged</Badge>;
  return <Badge>Archived</Badge>;
}

function SaveStatus({ save, dirty }: { save: SaveState; dirty: boolean }) {
  if (save.kind === "saving")
    return <span className="flex items-center gap-2 text-fg-muted"><Loader2 className="size-4 animate-spin" aria-hidden /> {save.auto ? "Autosaving…" : "Saving…"}</span>;
  if (save.kind === "error")
    return <span className={clsx("truncate font-medium", save.auto ? "text-warn" : "text-danger")}>{save.auto ? `Autosave paused: ${save.message}` : save.message}</span>;
  if (dirty) {
    if (save.kind === "local") return <span className="text-warn">Unsaved changes · kept in this browser at {time(save.at)}</span>;
    return <span className="font-medium text-warn">Unsaved changes</span>;
  }
  if (save.kind === "saved") return <span className="text-best">{save.auto ? "Autosaved" : "Saved"} at {time(save.at)}</span>;
  return <span className="text-fg-muted">No changes</span>;
}
