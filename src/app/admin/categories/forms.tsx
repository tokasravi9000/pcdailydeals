"use client";

import clsx from "clsx";
import { useActionState, useState } from "react";
import { CATEGORY_ICONS } from "@/components/brand/category-icon";
import { Checkbox, Field, FormResult, Select, SubmitButton, TextArea } from "@/components/ui/form";
import type { FormState } from "@/lib/auth/validators";
import { saveCategoryAction, saveSpecFieldAction } from "./actions";
import { SPEC_TYPES } from "./spec-types";

const initial: FormState = {};

export type CategoryFormValues = {
  id?: string;
  name: string;
  shortName: string;
  slug: string;
  parentId: string;
  icon: string;
  intro: string;
  imageUrl: string;
  metaTitle: string;
  metaDescription: string;
  isDigital: boolean;
  showInMenu: boolean;
  active: boolean;
};

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/["'’]/g, "").replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Values after a failed submit win over the saved ones, so nothing typed is lost. */
function pick(state: FormState, key: string, fallback: string) {
  return state.values?.[key] ?? fallback;
}
function pickBool(state: FormState, key: string, fallback: boolean) {
  return state.values ? state.values[key] === "on" : fallback;
}

export function CategoryForm({
  initialValues,
  parents,
  currentUrl,
}: {
  initialValues: CategoryFormValues;
  parents: { value: string; label: string; disabled?: boolean }[];
  currentUrl?: string;
}) {
  const [state, action] = useActionState(saveCategoryAction, initial);
  const isNew = !initialValues.id;
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [slug, setSlug] = useState(initialValues.slug);
  const [icon, setIcon] = useState(pick(state, "icon", initialValues.icon));

  return (
    <form action={action} className="space-y-6">
      <FormResult state={state} />
      {initialValues.id && <input type="hidden" name="id" value={initialValues.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Name"
          name="name"
          required
          maxLength={80}
          defaultValue={pick(state, "name", initialValues.name)}
          errors={state.errors?.name}
          onChange={(e) => !slugTouched && setSlug(slugify(e.target.value))}
          hint="Shown as the page heading, e.g. “Graphics Cards”."
        />
        <Field
          label="Short name"
          name="shortName"
          maxLength={40}
          defaultValue={pick(state, "shortName", initialValues.shortName)}
          errors={state.errors?.shortName}
          hint="Optional, for menus and breadcrumbs, e.g. “GPUs”."
        />
        <Field
          label="URL slug"
          name="slug"
          maxLength={60}
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
          errors={state.errors?.slug}
          spellCheck={false}
          hint={
            currentUrl
              ? <>Now at <code className="font-mono">{currentUrl}</code>. Changing it keeps the old URL working (308 redirect).</>
              : "Lower-case words joined by hyphens. Filled in from the name."
          }
        />
        <Select
          label="Parent"
          name="parentId"
          defaultValue={pick(state, "parentId", initialValues.parentId)}
          options={[{ value: "", label: "— None (top-level group) —" }, ...parents]}
          errors={state.errors?.parentId}
          hint="Group → category → sub-category. Sub-categories inherit their parent's spec fields."
        />
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Icon</legend>
        <input type="hidden" name="icon" value={icon} />
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Icon">
          {Object.entries(CATEGORY_ICONS).map(([key, Icon]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={icon === key}
              aria-label={key}
              title={key}
              onClick={() => setIcon(icon === key ? "" : key)}
              className={clsx(
                "grid size-10 place-items-center rounded-xl border transition-colors",
                icon === key ? "border-brand bg-brand-soft text-brand-strong" : "border-line bg-surface text-fg-muted hover:bg-muted",
              )}
            >
              <Icon className="size-5" aria-hidden />
            </button>
          ))}
        </div>
        {state.errors?.icon && <p className="mt-1.5 text-xs font-medium text-danger">{state.errors.icon[0]}</p>}
      </fieldset>

      <TextArea
        label="Intro text"
        name="intro"
        rows={3}
        maxLength={1000}
        defaultValue={pick(state, "intro", initialValues.intro)}
        errors={state.errors?.intro}
        hint="One or two sentences shown above the product list."
      />

      <details className="rounded-xl border border-line p-4" open={Boolean(state.errors?.metaTitle || state.errors?.metaDescription || state.errors?.imageUrl)}>
        <summary className="cursor-pointer text-sm font-semibold">Search engines &amp; image</summary>
        <div className="mt-4 grid gap-4">
          <Field label="Meta title" name="metaTitle" maxLength={70} defaultValue={pick(state, "metaTitle", initialValues.metaTitle)} errors={state.errors?.metaTitle} hint="Optional. Default: “<Name> — compare prices in India”." />
          <TextArea label="Meta description" name="metaDescription" rows={2} maxLength={170} defaultValue={pick(state, "metaDescription", initialValues.metaDescription)} errors={state.errors?.metaDescription} hint="Optional. Default: the intro text." />
          <Field label="Image URL" name="imageUrl" maxLength={500} defaultValue={pick(state, "imageUrl", initialValues.imageUrl)} errors={state.errors?.imageUrl} hint="Optional. https://… or /path in the public folder." />
        </div>
      </details>

      <div className="grid gap-3 sm:grid-cols-3">
        <Checkbox label="Active" name="active" defaultChecked={pickBool(state, "active", initialValues.active)} hint="Off hides the category and everything below it." />
        <Checkbox label="Show in menu" name="showInMenu" defaultChecked={pickBool(state, "showInMenu", initialValues.showInMenu)} hint="Listed in the header menu." />
        <Checkbox label="Digital products" name="isDigital" defaultChecked={pickBool(state, "isDigital", initialValues.isDigital)} hint="Keys, licences, gift cards: shows seller-type notices." />
      </div>

      <SubmitButton className="sm:w-auto" pendingText="Saving…">
        {isNew ? "Create category" : "Save changes"}
      </SubmitButton>
    </form>
  );
}

export type SpecFieldValues = {
  id?: string;
  key: string;
  label: string;
  group: string;
  type: string;
  unit: string;
  options: string;
  sortOrder: string;
  filterable: boolean;
  matchKey: boolean;
  showInCard: boolean;
  required: boolean;
};

export function SpecFieldForm({ categoryId, initialValues }: { categoryId: string; initialValues: SpecFieldValues }) {
  const [state, action] = useActionState(saveSpecFieldAction, initial);
  const isNew = !initialValues.id;
  const [type, setType] = useState(pick(state, "type", initialValues.type));
  const idp = initialValues.id ?? "new";
  const needsOptions = type === "ENUM" || type === "MULTI";

  return (
    <form action={action} className="space-y-4">
      <FormResult state={state} />
      <input type="hidden" name="categoryId" value={categoryId} />
      {initialValues.id && <input type="hidden" name="fieldId" value={initialValues.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          id={`${idp}-key`}
          label="Key"
          name="key"
          required={isNew}
          disabled={!isNew}
          maxLength={40}
          spellCheck={false}
          defaultValue={pick(state, "key", initialValues.key)}
          errors={state.errors?.key}
          hint={isNew ? "e.g. vram_gb. Can't be changed later." : "Fixed: product data uses it."}
        />
        <Field id={`${idp}-label`} label="Label" name="label" required maxLength={60} defaultValue={pick(state, "label", initialValues.label)} errors={state.errors?.label} hint="Shown to visitors, e.g. VRAM." />
        <Field id={`${idp}-group`} label="Group" name="group" maxLength={40} defaultValue={pick(state, "group", initialValues.group)} errors={state.errors?.group} hint="Section on the product page, e.g. Memory." />
        <Select
          id={`${idp}-type`}
          label="Type"
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={SPEC_TYPES}
          errors={state.errors?.type}
        />
        <Field id={`${idp}-unit`} label="Unit" name="unit" maxLength={20} defaultValue={pick(state, "unit", initialValues.unit)} errors={state.errors?.unit} hint="Optional: GB, MHz, W, mm…" disabled={type === "BOOLEAN"} />
        <Field id={`${idp}-sortOrder`} label="Order" name="sortOrder" type="number" min={0} max={100000} defaultValue={pick(state, "sortOrder", initialValues.sortOrder)} errors={state.errors?.sortOrder} hint="Lower comes first." />
      </div>
      {needsOptions && (
        <TextArea
          id={`${idp}-options`}
          label="Allowed values"
          name="options"
          rows={4}
          defaultValue={pick(state, "options", initialValues.options)}
          errors={state.errors?.options}
          hint="One per line, in the order filters should list them."
        />
      )}
      <div className="grid gap-3 sm:grid-cols-4">
        <Checkbox id={`${idp}-filterable`} label="Filter" name="filterable" defaultChecked={pickBool(state, "filterable", initialValues.filterable)} hint="Facet on the category page." />
        <Checkbox id={`${idp}-matchKey`} label="Variant key" name="matchKey" defaultChecked={pickBool(state, "matchKey", initialValues.matchKey)} hint="Tells variants apart when matching offers." />
        <Checkbox id={`${idp}-showInCard`} label="On cards" name="showInCard" defaultChecked={pickBool(state, "showInCard", initialValues.showInCard)} hint="Shown on product cards." />
        <Checkbox id={`${idp}-required`} label="Required" name="required" defaultChecked={pickBool(state, "required", initialValues.required)} hint="Products must have it." />
      </div>
      <SubmitButton variant={isNew ? "primary" : "secondary"} className="sm:w-auto" pendingText="Saving…">
        {isNew ? "Add field" : "Save field"}
      </SubmitButton>
    </form>
  );
}
