import type { FilterGroup } from "src/types/filter-types";
import type {
  CellValue,
  DataSource,
  DatabaseProperty,
  ID,
  Page,
  PropertyType,
} from "src/types";
import {
  recordMatchesFilters,
  type FilterContext,
} from "src/features/database/utils/apply-filters";
import { makeRow } from "src/utils/make-row";
import type { ButtonStep, StepValues } from "./steps";
import { isDynamic, resolveValue, type ClickContext } from "./tokens";

type AddStep = Extract<ButtonStep, { type: "add" }>;
type EditStep = Extract<ButtonStep, { type: "edit" }>;

// What a person fills in by hand. The rest is worked out (formula, rollup,
// ids) or stamped by the app (who and when), so a step can't set it.
const NOT_SETTABLE: PropertyType[] = [
  "title",
  "formula",
  "rollup",
  "created_time",
  "created_by",
  "edited_time",
  "edited_by",
  "unique_id",
  "live",
];

/** The properties a step can give a value to. */
export function settableProperties(source: DataSource): DatabaseProperty[] {
  return source.properties.filter((p) => !NOT_SETTABLE.includes(p.config.type));
}

/** The values a step writes: dynamic ones worked out for this click, and
 *  only for properties that are still there and settable (a property deleted
 *  since the step was made is dropped, not written). */
export function usableValues(
  source: DataSource,
  values: StepValues,
  click: ClickContext,
  /** The page's values now, for adding or removing the clicker. */
  current: Record<ID, CellValue> = {},
): Record<ID, CellValue> {
  const settable = new Map(settableProperties(source).map((p) => [p.id, p]));
  const out: Record<ID, CellValue> = {};
  for (const [id, value] of Object.entries(values)) {
    const property = settable.get(id);
    if (!property) continue;
    if (isDynamic(value)) {
      const resolved = resolveValue(value, property, click, current[id]);
      if (resolved !== undefined) out[id] = resolved;
    } else {
      out[id] = value;
    }
  }
  return out;
}

/** The page an "Add page to…" step makes: the database's own defaults first,
 *  then the step's values on top. */
export function buildPage(
  source: DataSource,
  step: AddStep,
  who: Parameters<typeof makeRow>[1],
  click: ClickContext,
): Page {
  const row = makeRow(source, { ...who, title: step.title });
  row.values = {
    ...(row.values ?? {}),
    ...usableValues(source, step.values, click),
  };
  return row;
}

/** The pages an "Edit pages in…" step works on. */
export function pagesToEdit(
  rows: Page[],
  step: EditStep,
  source: DataSource,
  ctx: FilterContext = {},
): Page[] {
  return rows.filter((r) =>
    recordMatchesFilters(r, step.filters, source.properties, ctx),
  );
}

export interface PagePatchPlan {
  id: ID;
  /** The page's values with the step's on top. */
  values: Record<ID, CellValue>;
  /** What the step's properties held before, to put back on undo. */
  before: Record<ID, CellValue | undefined>;
}

/** What to write to each page, and what to put back. A page that already
 *  holds every value is left out (nothing to change, nothing to undo). */
export function planEdits(
  pages: Page[],
  source: DataSource,
  values: StepValues,
  click: ClickContext,
): PagePatchPlan[] {
  const plans: PagePatchPlan[] = [];
  for (const page of pages) {
    const current = page.values ?? {};
    // Per page: adding or removing the clicker depends on who is there.
    const set = usableValues(source, values, click, current);
    const ids = Object.keys(set);
    if (
      !ids.length ||
      ids.every((id) => JSON.stringify(current[id]) === JSON.stringify(set[id]))
    )
      continue;
    plans.push({
      id: page.id,
      values: { ...current, ...set },
      before: Object.fromEntries(ids.map((id) => [id, current[id]])),
    });
  }
  return plans;
}

/** Does the page satisfy a step's "only when" rule? (No rule: yes.) */
export function holdsFor(
  when: FilterGroup[] | undefined,
  page: Page,
  source: DataSource,
  ctx: FilterContext = {},
): boolean {
  return (
    !when?.length || recordMatchesFilters(page, when, source.properties, ctx)
  );
}

/** The values of a page with some properties put back (undo). A property
 *  that held nothing before is removed again. */
export function restoreValues(
  current: Record<ID, CellValue>,
  before: Record<ID, CellValue | undefined>,
): Record<ID, CellValue> {
  const next = { ...current };
  for (const [id, value] of Object.entries(before)) {
    if (value === undefined) delete next[id];
    else next[id] = value;
  }
  return next;
}

/** What changes when the database is changed: the old one's properties and
 *  filter mean nothing in the new one. */
export const switchDatabase = <T extends AddStep | EditStep>(
  step: T,
  sourceId: ID,
): T =>
  step.sourceId === sourceId
    ? step
    : step.type === "edit"
      ? { ...step, sourceId, filters: [], values: {} }
      : { ...step, sourceId, values: {} };

type ButtonConfig = Extract<DatabaseProperty["config"], { type: "button" }>;

/** The steps a button property keeps (stored loosely in its config). */
export const stepsOfConfig = (config: ButtonConfig): ButtonStep[] =>
  Array.isArray(config.steps) ? (config.steps as ButtonStep[]) : [];

/** The label for this page: the swapped one when its rule holds. */
export function labelFor(
  config: ButtonConfig,
  row: Page,
  properties: DatabaseProperty[],
  meId: string | null,
): string {
  const swap = config.labelWhen;
  if (
    swap?.when.length &&
    swap.label &&
    recordMatchesFilters(row, swap.when, properties, { meId })
  )
    return swap.label;
  return config.label ?? "";
}
