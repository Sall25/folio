import type { FilterOperator, FilterGroup, FilterRule } from "./filter-types";
import type { JSONContent } from "@tiptap/core";
import type { Target } from "src/features/pages/cover/types";

export type ID = string;

export interface SelectOption {
  id: string;
  label: string;
  color: string;
  isDefault?: boolean;
}

export type PageView = "Full" | "Center" | "Peek";

// ─────────────────────────────────────────────────────────────────────────────
// Primitives
// ─────────────────────────────────────────────────────────────────────────────
export type StatusColor =
  | "gray"
  | "blue"
  | "green"
  | "orange"
  | "red"
  | "purple"
  | "yellow";

export interface StatusItem {
  id: string;
  name: string;
  color: StatusColor;
  isDefault?: boolean;
}

export interface StatusGroup {
  id: string;
  label: string;
  items: StatusItem[];
}

export interface StatusPropertyProps {
  groups?: StatusGroup[];
  onChange?: (groups: StatusGroup[]) => void;
}

export type SavedView = DatabaseView;

export interface RowTemplate {
  id: ID;
  name: string;
  icon?: string | null;
  /** pre-filled cells, keyed by propertyId (partial — unset cells use defaults) */
  values: Record<ID, CellValue>;
  /** optional seed content for the row-page body */
  content?: JSONContent | null;
  createdAt: CreatedAt;
  /** the editable template page (Model B) — open in center to customize */
  pageId?: ID;
}

export type DataSourceRecord = Page["values"];

// add to DataSource:
//   rowTemplates: RowTemplate[];
export interface DataSource {
  id: ID;
  /** the schema — moved off the database node */
  properties: DatabaseProperty[];
  /** the rows */
  createdAt: CreatedAt;
  updatedAt: UpdatedAt;
  /** The database's own page. Null until the database is given a title: a
   *  database made from a block is only a block until then. */
  pageId: ID | null;
  /** The page whose block made it, while it has no page of its own: who
   *  can see and edit it, and where its rows live (migration 046). */
  hostPageId?: ID | null;
  name: string;
  savedViews: SavedView[];
  views: DatabaseView[];
  rowTemplates: RowTemplate[];
  /** which template is the default for new rows (the check mark) */
  defaultTemplateId?: ID | null;
}

export type PropertyType =
  | "title"
  | "text"
  | "number"
  | "select"
  | "multi_select"
  | "status"
  | "checkbox"
  | "date"
  | "person"
  | "formula"
  | "relation"
  | "rollup"
  | "created_time"
  | "created_by"
  | "edited_time"
  | "url"
  | "email"
  | "phone"
  | "edited_by"
  | "unique_id"
  | "files"
  | "live"
  | "button";

export type ViewType =
  | "table"
  | "board"
  | "list"
  | "gallery"
  | "calendar"
  | "timeline"
  | "graph"
  | "form";

// ─────────────────────────────────────────────────────────────────────────────
// Property config primitives
// ─────────────────────────────────────────────────────────────────────────────
export type PersonLimit = "no-limit" | "single";

export type PersonDefault = "no-default" | "me";

export type PersonNotifications = "users-only" | "everyone";

export interface PersonPropertyValue {
  limit: PersonLimit;
  default: PersonDefault;
  notifications: PersonNotifications;
}

export type PersonPropertyPanel = "limit" | "default" | "notifications";

export interface PersonPropertyProps {
  value?: PersonPropertyValue;
  onNavigate?: (panel: PersonPropertyPanel) => void;
}

export type NumberFormat =
  | "number"
  | "number_with_commas"
  | "percent"
  | "dollar"
  | "euro"
  | "pound"
  | "yen"
  | "ruble"
  | "rupee"
  | "won"
  | "yuan";

export type DateFormat =
  | "full" // January 4, 2026
  | "short" // Jan 4, 2026
  | "relative" // 2 days ago
  | "iso"; // 2026-01-04

export type TimeFormat = "12h" | "24h";

export type AggregationFunction =
  | "count"
  | "count_values"
  | "count_unique"
  | "count_empty"
  | "count_not_empty"
  | "percent_empty"
  | "percent_not_empty"
  | "sum"
  | "average"
  | "median"
  | "min"
  | "max"
  | "range"
  | "earliest_date"
  | "latest_date"
  | "date_range"
  | "checked"
  | "unchecked"
  | "percent_checked"
  | "percent_unchecked"
  | "show_original";

// ─────────────────────────────────────────────────────────────────────────────
// Property configs — discriminated union, one per type
// ─────────────────────────────────────────────────────────────────────────────
export type DecimalPlaces = "default" | 0 | 1 | 2 | 3 | 4 | 5;
export type NumberShowAs = "number" | "bar" | "ring";
export type DateNotifications =
  | "none"
  | "same_day"
  | "1_day_before"
  | "2_days_before";

export type PropertyConfig =
  | { type: "title"; showPageIcon?: boolean }
  | { type: "text" }
  | { type: "checkbox" }
  | { type: "created_time" }
  | { type: "created_by" }
  | { type: "edited_time" }
  | { type: "edited_by" }
  | {
      type: "number";
      format: NumberFormat;
      prefix?: string;
      suffix?: string;
      decimalPlaces?: DecimalPlaces;
      showAs?: NumberShowAs;
    }
  | { type: "select"; options: SelectOption[] }
  | { type: "multi_select"; options: SelectOption[] }
  | { type: "status"; groups: StatusGroup[] }
  | {
      type: "date";
      format: DateFormat;
      timeFormat: TimeFormat;
      includeTime: boolean;
      notifications?: DateNotifications;
    }
  | {
      type: "person";
      limit: PersonLimit;
      default: PersonDefault;
      notifications: PersonNotifications;
    }
  | {
      type: "formula";
      expression: string;
      /** Steps run on a row when the formula turns on (features/database/
       *  components/formula-editor/formula-triggers.ts); a button's steps,
       *  kept loose here like its. */
      steps?: unknown;
    }
  | {
      type: "relation";
      showOnTarget: boolean;
      targetSourceId: ID;
      mirrorPropertyId: ID | null;
      /** The "Parent" side of the database's sub-items (a relation to
       *  itself; its mirror is the "Sub-items" side). utils/sub-items.ts */
      subItems?: boolean;
      /** The "Blocking" side of the database's dependencies (a relation to
       *  itself; its mirror is the "Blocked by" side).
       *  utils/dependencies.ts */
      dependency?: boolean;
    }
  | {
      type: "rollup";
      relationPropertyId: ID; // a relation property on this same source
      targetPropertyId: ID; // a property on the related source
      aggregation: AggregationFunction;
    }
  | { type: "url"; showFullUrl?: boolean }
  | { type: "phone" }
  | { type: "email" }
  | {
      type: "unique_id";
      /** Shown before the number: "TASK" → TASK-12. */
      prefix?: string;
    }
  | { type: "files" }
  // A stream or meeting link; the cell starts and ends a live session.
  | { type: "live" }
  // A button on each row: runs its steps on that row when clicked. The steps
  // are the button automation's (components/tiptap-node/button-node/
  // automation/steps.ts), kept loose here and read with its stepsOf().
  | {
      type: "button";
      label?: string;
      steps?: unknown;
      /** The label the button wears instead while its rule holds on the row
       *  ("Release" for the person who has the task). */
      labelWhen?: { when: FilterGroup[]; label: string };
    };

// Extract helper — used throughout cell nodes and views
export type ConfigOf<T extends PropertyType> = Extract<
  PropertyConfig,
  { type: T }
>;

// ─────────────────────────────────────────────────────────────────────────────
// Property definition
// ─────────────────────────────────────────────────────────────────────────────

export interface DatabaseProperty {
  id: ID;
  name: string;
  config: PropertyConfig;
  /** Display width in pixels — used by table view */
  width?: number;
  wrap?: boolean;
  icon?: string;
  iconColor?: string;
  description?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Cell value types — one per property type, no more union soup
// ─────────────────────────────────────────────────────────────────────────────

/** One person reference */
export interface PersonValue {
  id: ID;
  name: string;
  avatarUrl?: string;
}

/** One file in a Files & media cell: uploaded to Folio, or a link. */
export interface FileValue {
  id: ID;
  name: string;
  url: string;
  /** "upload": a file in Folio's uploads; "link": an address pasted in. */
  kind: "upload" | "link";
  /** Bytes, for uploads. */
  size?: number;
  mimeType?: string;
}

/** One relation link */
export interface RelationValue {
  pageId: ID; // the linked row-page — was recordId, renamed per the collapse
  databaseId: ID; // which database that row belongs to (denormalized convenience)
  title?: string; // cached for display — refreshed on read
}

/**
 * Maps each PropertyType to its concrete value type.
 * Use CellValue<T> anywhere you need a type-safe cell value.
 */
export type CellValueMap = {
  title: string; // plain text — content is the editable node
  text: string; // plain text — content is the editable node
  number: number | null;
  select: SelectOption;
  multi_select: SelectOption[]; // SelectOption.id[]
  status: ID | null; // StatusItem.id
  checkbox: boolean;
  date: string | { start: string; end?: string } | null; // ISO string
  person: PersonValue[];
  formula: string | number | boolean | null; // computed, read-only
  relation: RelationValue[];
  rollup: string | number | null; // computed, read-only
  created_time: CreatedAt | null; // read-only
  created_by: ID | null; // read-only
  edited_time: UpdatedAt | null; // read-only
  edited_by: ID | null; // read-only
  url: string;
  email: string;
  phone: string;
  /** The row's number, given once by the database (migration 045) and never
   *  reused; the prefix is the property's, added on display. */
  unique_id: number | null; // read-only
  /** Files & media: uploads and links, in order. */
  files: FileValue[];
  /** Live: the stream or meeting link (https). Whether it is live right now
   *  comes from the live_sessions table, not from the value. */
  live: string;
  /** Button: nothing is stored in the cell; the button is the config. */
  button: null;
};

export type CellValue<T extends PropertyType = PropertyType> = CellValueMap[T];

// ─────────────────────────────────────────────────────────────────────────────
// Cell node attrs — typed per cell node, used in NodeViewRendererProps
// ─────────────────────────────────────────────────────────────────────────────
export interface BaseCellAttrs {
  propertyId: ID;
  pageId: ID | null;
}

export interface TitleCellAttrs extends BaseCellAttrs {
  parentId: ID | null;
}

export interface ValueCellAttrs<T extends PropertyType> extends BaseCellAttrs {
  value: CellValue<T>;
}

// Concrete attrs per node — import these in node views
export type SelectCellAttrs = ValueCellAttrs<"select">;
export type MultiSelectCellAttrs = ValueCellAttrs<"multi_select">;
export type StatusCellAttrs = ValueCellAttrs<"status">;
export type NumberCellAttrs = ValueCellAttrs<"number">;
export type CheckboxCellAttrs = ValueCellAttrs<"checkbox">;
export type DateCellAttrs = ValueCellAttrs<"date">;
export type PersonCellAttrs = ValueCellAttrs<"person">;
export type FormulaCellAttrs = ValueCellAttrs<"formula">;
export type RelationCellAttrs = ValueCellAttrs<"relation">;
export type RollupCellAttrs = ValueCellAttrs<"rollup">;
export type TextCellAttrs = ValueCellAttrs<"text">; // content-based, no value attr

export interface DatabaseAttrs {
  id: ID;
  title: string;
  /** Ordered list of property definitions — the schema */
  properties: DatabaseProperty[];
  /** All view definitions — display config */
  views: DatabaseView[];
  /** The currently active view */
  activeViewId: ID;
  /** Icon — emoji or URL */
  icon?: string;
  /** Cover image URL */
  cover?: string;

  templateId?: ID;

  hideTitle?: boolean;

  sourceId?: ID;

  pageId?: ID;

  locked?: boolean;

  isLinked?: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Sorting
// ─────────────────────────────────────────────────────────────────────────────

export interface SortRule {
  id: ID;
  propertyId: ID;
  direction: "asc" | "desc";
}

// ─────────────────────────────────────────────────────────────────────────────
// Calculation types
// ─────────────────────────────────────────────────────────────────────────────

export type CalcType =
  | "none"
  | "count_all"
  | "count_values"
  | "count_unique"
  | "count_empty"
  | "count_not_empty"
  | "percent_empty"
  | "percent_not_empty"
  | "earliest_date"
  | "latest_date"
  | "date_range"
  | "sum"
  | "average"
  | "median"
  | "min"
  | "max"
  | "range";

// ─────────────────────────────────────────────────────────────────────────────
// Views
// ─────────────────────────────────────────────────────────────────────────────

export type OpenPageIn = "Full" | "Side" | "Center";

interface BaseView {
  id: ID;
  name: string;
  filters: FilterGroup[];
  sorts: SortRule[];
  hiddenProperties: ID[];
  /** Selected calculation per property (footer/summary row). Keyed by
   *  propertyId; absent or "none" means no calculation. */
  calculations?: Record<ID, CalcType>;
  openPageIn?: OpenPageIn;
  iconName?: string;
  target?: Target;
  color?: string;
  /** Conditional color: rows (or, in a table, cells) painted by rules. The
   *  first matching rule wins. */
  colorRules?: ColorRule[];
  /** Show the people bar (quick filter by assignee) above this view. Off
   *  unless turned on: the view's filters already cover it. */
  showPeopleBar?: boolean;
  /** How this view shows sub-items (when the database has them). */
  subItems?: SubItemsSettings;
  /** How this view shows dependencies (when the database has them). */
  dependencies?: DependenciesSettings;
  /**
   * The records this view is cut down to — a working set someone pinned,
   * which is a filter nobody had to write ("the twelve things from
   * Tuesday's meeting"). Absent is the ordinary state: every record.
   *
   * A set made in passing is not this: it lives for the session only
   * (utils/working-set.ts). Pinning one is an edit, made once, on purpose.
   */
  workingSet?: ID[];
}

/** A view's dependency settings (View options › Dependencies). */
export interface DependenciesSettings {
  /** Hide the arrows while keeping the links themselves. */
  hidden?: boolean;
  /**
   * What happens to a record when something blocking it moves:
   *  - "overlap": pushed only far enough to stop overlapping;
   *  - "gap": pushed by the same amount, keeping the time between them;
   *  - "none": left where it is.
   */
  shift?: "overlap" | "gap" | "none";
  /** A shifted record never starts or ends on a Saturday or a Sunday. */
  avoidWeekends?: boolean;
}

/** A view's sub-items settings (View options › Sub-items). */
export interface SubItemsSettings {
  /** Nested under their parent, every row on its own, or the top level. */
  display?: "nested" | "flat" | "top";
  /** Filters and search apply at every level (a match keeps its parents)
   *  or to the top level only (everything under a kept row shows). */
  filters?: "all" | "top";
  /** Rows start opened. */
  expanded?: boolean;
}

/** One conditional-color rule: when a record matches `rule` (a filter
 *  condition: property, operator, value), paint it `color`. */
export interface ColorRule {
  id: ID;
  rule: FilterRule;
  /** A pill colour name ("red", "blue"…). "default": the matched option's
   *  own colour (select, multi-select, status), gray otherwise. */
  color: string;
  /** Table only: paint just this property's cell, not the whole row. */
  cellOnly?: boolean;
}

export interface TableView extends BaseView {
  type: "table";
  propertyOrder: ID[];
  frozenPropertyId?: ID | null;
  unwrappedProperties?: ID[];
  groupByPropertyId?: ID | null;
  collapsedGroups?: string[]; // group value keys that are collapsed
  showEmptyGroups?: boolean;
  /** Row order set by dragging rows or Move up / down. Used when the view
   *  has no sort; ids not listed follow in their usual order. */
  manualOrder?: ID[];
  /** Layout › Show vertical lines. Absent = shown. */
  showVerticalLines?: boolean;
  /** Layout › Load limit: rows shown before "Load more". 0 = all; absent = 50. */
  loadLimit?: number;
  /** On a phone, keep the scrolling grid (title column frozen) instead of
   *  showing the rows as a list. */
  phoneTable?: boolean;
}

export interface ListView extends BaseView {
  type: "list";
  visibleProperties: ID[];
  groupByPropertyId?: ID | null;
  collapsedGroups?: string[];
  showEmptyGroups?: boolean;
  /** Same as TableView.manualOrder. */
  manualOrder?: ID[];
  /** Layout › Load limit: rows shown before "Load more". 0 = all; absent = 50. */
  loadLimit?: number;
}

export interface BoardView extends BaseView {
  type: "board";
  groupByPropertyId: ID;
  showEmptyGroups: boolean;
  cardSize: "small" | "medium" | "large";
  coverFit: "cover" | "contain";
  cardPreview?: "none" | "cover" | "content";
  /** With cardPreview "cover": a Files & media property whose first image
   *  is the card's cover, instead of the page's cover. */
  coverPropertyId?: ID;
  /** Record ids in user-arranged order. Applied after `sorts`; ids not present
   *  fall through in sorted order. Flat across columns — per-column order is
   *  derived by filtering this to the column's records. */
  manualOrder?: ID[];
  /** How cards list their properties; unset = "list". */
  cardLayout?: CardLayout;
  /** Column/group ids hidden from the board (the "No {group}" column uses the
   *  NONE_COLUMN_ID sentinel). Hidden groups are filtered out of the rendered
   *  columns and surfaced in Edit groups for un-hiding. */
  hiddenGroups?: ID[];
}

/** A gallery or board card's properties: side by side, wrapping
 *  ("compact"), or one per line ("list"). */
export type CardLayout = "compact" | "list";

export interface GalleryView extends BaseView {
  type: "gallery";
  coverPropertyId?: ID;
  cardSize: "small" | "medium" | "large";
  coverFit: "cover" | "contain";
  cardPreview?: "none" | "cover" | "content";
  /** How cards list their properties; unset = "list". */
  cardLayout?: CardLayout;
  /** Record ids in user-arranged order. Applied after `sorts`; ids not present
   *  fall through in sorted order. Flat across columns — per-column order is
   *  derived by filtering this to the column's records. */
  manualOrder?: ID[];
}

export interface CalendarView extends BaseView {
  type: "calendar";
  datePropertyId: string;
  manualOrder?: ID[];
}

/** A graph of the records and the relations between them. */
export interface GraphView extends BaseView {
  type: "graph";
  /** The relation properties drawn as links. Empty: every relation there
   *  is, which is what a graph is for on a database nobody has tuned. */
  linkPropertyIds?: ID[];
  /** Records linked from another database, drawn as nodes of their own. */
  includeLinked?: boolean;
  /** The select/status property a node takes its colour from. */
  colorPropertyId?: ID | null;
  /** Nodes dragged somewhere on purpose, kept where they were put. */
  pinned?: Record<ID, { x: number; y: number }>;
  /** The ground the canvas is drawn on. Dots when nobody has chosen. */
  background?: GraphBackground;
  /** Links written in the pages themselves, drawn beside the relations.
   *  Drawn unless this says otherwise. */
  showPageLinks?: boolean;
  /** Pages nothing is joined to: shown unless this says otherwise. */
  hideUnlinked?: boolean;
  /** How many links away a page stays lit while another is under the
   *  pointer. 1 when nobody has chosen — its own and nothing else — and 0
   *  to dim nothing at all. */
  focusDepth?: 0 | 1 | 2 | 3;
  /** Draw pages that share a colour nearer one another. */
  cluster?: boolean;
  /** The longer since a page was edited, the fainter it is drawn. */
  fadeByAge?: boolean;
  /** Write each connection's name along it, not only on the one under the
   *  pointer. */
  showLinkNames?: boolean;
  /** Hide the titles when zoomed far enough out that they are a smudge.
   *  On unless this says otherwise. */
  labelsByZoom?: boolean;
}

/** The grounds a graph canvas can be drawn on. */
export type GraphBackground = "dots" | "grid" | "glow";

export interface TimelineView extends BaseView {
  type: "timeline";
  startDatePropertyId: ID;
  endDatePropertyId: ID;
  timeframe: "day" | "week" | "month" | "quarter" | "year";
  showTable: boolean;
  /** How wide the table beside the grid is. Same as TableView.manualOrder:
   *  the panel is a table view, so it keeps the same things. */
  tableWidth?: number;
  /** Same as TableView.manualOrder — the order its rows were dragged into. */
  manualOrder?: ID[];
}
/** One question of a form: the property its answer fills. */
export interface FormQuestion {
  propertyId: ID;
  /** The question as asked. Unset = "synced": the question is titled with
   *  the property's name (and renaming the question renames the property).
   *  Set = an alias for this form; the property keeps its own (column)
   *  name. */
  label?: string;
  required?: boolean;
  /** Help under the question. */
  description?: string;
  /** The description field is on (it can be on and still empty). */
  showDescription?: boolean;
  /** A text question answered in a long box rather than one line. */
  long?: boolean;
  /** Shown only when an earlier select, status or checkbox question has one
   *  of these answers (option ids, status item ids, "true" / "false"). */
  showIf?: { propertyId: ID; values: string[] } | null;
  /** A multi-select question: the most choices one answer may pick. Unset =
   *  no limit. */
  maxChoices?: number | null;
}

/** Who can answer a form. */
export type FormAudience =
  | { kind: "workspace" }
  | { kind: "groups"; groupIds: ID[] }
  /** Anyone with the link, signed in or not (anonymous when not). */
  | { kind: "link" };

/** A form: a view whose questions are the database's properties. Each answer
 *  becomes a row, created by the server (submit_form_response), owned by the
 *  person who answered and visible to them and the database's owner only. */
export interface FormView extends BaseView {
  type: "form";
  /** The heading on the form; unset = the database's title. */
  formTitle?: string;
  /** Rich text (a document); older forms kept plain text. */
  formDescription?: JSONContent | string;
  questions: FormQuestion[];
  audience: FormAudience;
  /** Epoch ms; no answers after it. */
  closesAt?: number | null;
  /** One answer per person (the default). */
  onePerPerson?: boolean;
  /** Closed by hand, whatever the date. */
  closed?: boolean;
  /** An icon and a cover for the form: the same shape as a page's. */
  cover?: PageCover;
  /** What people see after they answer. */
  confirmation?: FormConfirmation;
  /** The submit button: its text and colour. */
  submit?: FormSubmit;
  /** People told when someone answers (inbox, and email where they allow). */
  notify?: ID[];
}

/** The colours a form's submit button can take (see FORM_SUBMIT_COLORS). */
export type FormSubmitColor =
  | "gray"
  | "brown"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "purple"
  | "pink"
  | "red";

/** A form's submit button. */
export interface FormSubmit {
  /** Replaces "Submit". */
  label?: string;
  /** Replaces the theme colour. */
  color?: FormSubmitColor;
}

/** What a form says after an answer. */
export interface FormConfirmation {
  /** Replaces the default thank-you line. */
  title?: string;
  /** Said under the title (replaces the default hint). */
  message?: string;
  /** Offer "Submit another response". */
  allowAnother?: boolean;
  /** An address to go to after answering (http or https). */
  redirectUrl?: string;
}

export type DatabaseView =
  | TableView
  | BoardView
  | ListView
  | GalleryView
  | CalendarView
  | TimelineView
  | GraphView
  | FormView;

// ─────────────────────────────────────────────────────────────────────────────
// UI state — ephemeral, never stored in the doc
// ─────────────────────────────────────────────────────────────────────────────

export interface CellAddress {
  propertyId: ID;
  pageId: ID;
}

export interface DatabaseUIState {
  editingCell: CellAddress | null;
  openRecordId: ID | null;
  openPropertyId: ID | null;
  searchQuery: string;
  /** The people bar's quick filter: person ids (and "__unassigned"). */
  personFilter: string[];
  /** Rows opened or closed by hand (sub-items); others follow the view. */
  openRows: Record<string, boolean>;
  panelStack: PanelView[];
  viewOptionsOpen: boolean;
  /** The view a trip to the calendar started from ("Manage in calendar"),
   *  so the calendar can offer the way back. Ephemeral: a reload lands on
   *  the calendar as an ordinary view, which it is. */
  managingFromViewId: ID | null;
}
export type PanelView =
  | { type: "main" }
  | { type: "properties" }
  | { type: "filter" }
  | { type: "sort" }
  | { type: "layout" }
  | { type: "open-pages-in" }
  | { type: "group" }
  | { type: "conditional-color" }
  | { type: "sub-items" }
  | { type: "dependencies" }
  | { type: "customize" };

// ─────────────────────────────────────────────────────────────────────────────
// Property registry
// ─────────────────────────────────────────────────────────────────────────────

export interface PropertyTypeMeta {
  type: PropertyType;
  label: string;
  icon: string;
  defaultConfig: PropertyConfig;
  readOnly: boolean;
  filterOperators: FilterOperator[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Type guards
// ─────────────────────────────────────────────────────────────────────────────

export function isTableView(view: DatabaseView): view is TableView {
  return view.type === "table";
}

export function isBoardView(view: DatabaseView): view is BoardView {
  return view.type === "board";
}

export function isListView(view: DatabaseView): view is ListView {
  return view.type === "list";
}

export function isGalleryView(view: DatabaseView): view is GalleryView {
  return view.type === "gallery";
}

export function hasOptions(
  config: PropertyConfig,
): config is Extract<PropertyConfig, { options: SelectOption[] }> {
  return "options" in config;
}

export function isReadOnlyProperty(type: PropertyType): boolean {
  return (
    type === "formula" ||
    type === "rollup" ||
    type === "created_time" ||
    type === "created_by" ||
    type === "edited_time" ||
    type === "edited_by" ||
    type === "unique_id"
  );
}

export function isGroupableProperty(type: PropertyType): boolean {
  // Group by any property except ones where every row is its own group
  // (title = the row name) or that have no stable value to bucket by.
  return type !== "title" && type !== "unique_id";
}

export function isContentBasedCell(
  type: PropertyType,
): type is "title" | "text" {
  return type === "title" || type === "text";
}

// -------------- Page --------------------------------------------------------------

// ── Shared timestamp aliases — ONE representation, everywhere ──────────────
// Epoch milliseconds (matches DataSource). updatedAt null = never updated.
export type CreatedAt = number;
export type UpdatedAt = number | null;

// ── Page ────────────────────────────────────────────────────────────────────

// Stored categories only. "Recent" is a derived view (sort by updatedAt),
// not a stored category — it lives in the sidebar code, not on the page.
export type PageCategory =
  | "Recent"
  | "Favorites"
  | "Shared"
  | "Private"
  | "Template"
  | "Teamspaces"
  /** Shared by a member, waiting for an owner's approval. */
  | "Drafts";

export type PageSettings = {
  width: "medium" | "full";
  text: "small" | "normal";
  locked: boolean;
  /** Set while a page is a template: the category "Turn into page" puts it
   *  back to. */
  templateFromCategory?: PageCategory;
  /** A line saying what a template is for, shown in the templates gallery. */
  templateDescription?: string;
};

export type PageCover = {
  iconName: string | null;
  coverImage: string | null;
  target: Target | null;
  color: string | null;
  gradient: string | null;
  positionY: number | null;
};

/**
 * The STORED page. Single source of truth for hierarchy is parentId —
 * there is no children array; trees are derived (see PageTreeNode).
 *
 * Post-collapse: a database row IS a page. A row-page has sourceId set and
 * carries its cell values; a normal page has both null.
 */
export type Page = {
  id: ID;
  title: string;
  settings: PageSettings;
  cover: PageCover;
  content: JSONContent;
  createdAt: CreatedAt;
  updatedAt: UpdatedAt;
  parentId: ID | null;
  /** The workspace this page belongs to. Explicit (not derived from the
   *  teamspace ancestor) so page queries can scope by workspace without a
   *  parentId walk. */
  workspaceId: ID;
  teamspaceId: ID | null;
  category: PageCategory;
  /** Set while the page is in Drafts. */
  draftStatus?: "pending" | "rejected" | null;
  /** Database membership — null when this page is not a database row. */
  sourceId: ID | null;
  /** Cell values keyed by propertyId — null when not a database row. */
  values: Record<ID, CellValue> | null;

  generalAccess: GeneralAccess;
  generalAccessRole: PageRole;

  ownerId: ID | null;
  /** Who last changed the page. Set by a database trigger (migration 036),
   *  never written by the client. Missing on pages loaded before it. */
  editedBy?: ID | null;
  deletedAt?: number | null;
  /** When the page was published to the web (/p/<id>); null = not
   *  published. Changed only through set_page_published (migration 042). */
  publishedAt?: string | null;
  /** Its subpages are published with it. */
  publishSubpages?: boolean;
};

/** Derived tree shape — built at read time from parentId, never stored. */
export type PageTreeNode = {
  page: Page;
  children: PageTreeNode[];
};

export type SaveState = "saved" | "unsaved" | "saving";

export type View =
  | "home"
  | "page"
  | "resources"
  | "library"
  | "inbox"
  | "trash"
  | "chat";

export type SimpleEditorContentProps = {
  activePage: Page;
  pages: Page[];
  updateCoverAsync: (cover: Page["cover"]) => Promise<void>;
  sidebarWidth: number;
  collapsed: boolean;
  updatePageAsync: (page: Page) => Promise<void>;
  addCoverAsync: (id: ID) => Promise<void>;
  addPageAsync: (args: {
    title: string; // was `number` — typo fixed
    parentId: ID | null;
  }) => Promise<Page>;
};

// ── Workspace admin domain — People & Groups ────────────────────────────────
// Separate from the inline-database engine: workspace membership, not rows.

export type MemberRole = "owner" | "member" | "guest";

export interface Person {
  id: ID;
  /** The workspace this person belongs to. */
  workspaceId: ID;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: MemberRole;
  createdAt: CreatedAt;
  /** Per type: false hides that kind of notification. `email: false` turns
   *  off the emails sent for notifications left unread. */
  notificationSettings?: Partial<Record<NotificationType | "email", boolean>>;
}

export interface Group {
  id: ID;
  /** Groups belong to the workspace, not a teamspace — they're referenced BY
   *  teamspaces (via groupIds) but owned here, so one group can grant access
   *  to several teamspaces. */
  workspaceId: ID;
  name: string;
  /** emoji or icon name */
  icon: string | null;
  /** Single source of truth for membership. A person's groups are derived. */
  memberIds: ID[];
  createdAt: CreatedAt;
}

export interface InviteLink {
  enabled: boolean;
  url: string;
}

// ── Workspace domain ─────────────────────────────────────────────────────────
// The top-level container. People, groups, teamspaces and pages each belong to
// exactly one workspace (via workspaceId). Folio ships single-workspace, but the
// model is multi-workspace-ready so the eventual switch is additive — no entity
// needs restructuring, only queries need scoping.

export type Theme = "light" | "dark" | "system";

export type WorkspaceLanguage = "en" | "fr" | "pt-BR";

// Where a newly-invited person lands the first time they enter the workspace.
export type InviteLanding = "welcome" | "top-page" | "library";

// Where a person lands when switching INTO this workspace from another.
//   last-visited — the page they were last on in this workspace
//   top-page     — the topmost page in the sidebar
//   library      — the Library view
export type SwitchLanding = "last-visited" | "top-page" | "library";

// Workspace-wide sidebar defaults. Individuals may override locally; this is
// the shipped default for new members.
export interface WorkspaceSidebarSettings {
  /** Sections collapsed by default. */
  defaultCollapsedSections: PageCategory[];
  /** Whether the Showcase section is shown at all. */
  showShowcase: boolean;
}

export interface WorkspaceSettings {
  /** Workspace DEFAULT theme. Individual members may override for themselves;
   *  this is the fallback, not a hard workspace-wide lock. */
  defaultTheme: Theme;
  language: WorkspaceLanguage;

  /** Landing rules — see InviteLanding / SwitchLanding. */
  landingOnInvite: InviteLanding;
  landingOnSwitch: SwitchLanding;

  sidebar: WorkspaceSidebarSettings;

  // People-directory surface (the three People-settings toggles).
  peopleDirectoryEnabled: boolean;
  showRecentActivityOnProfiles: boolean;
  hoverCardsEnabled: boolean;

  /** A member's shared page waits in Drafts until an owner approves it. */
  sharedNeedsApproval?: boolean;

  /** Invite link — folded in from the former standalone settings singleton. */
  inviteLink: InviteLink;

  /** The page shown as the banner on this workspace's Home; null = none. */
  bannerPageId?: ID | null;
  /** The workspace's accent colour (commit 2); null = Folio purple. */
  accentColor?: string | null;
}

export interface Workspace {
  id: ID;
  name: string;
  /** emoji or icon name — same convention as Group.icon. */
  icon: string | null;
  settings: WorkspaceSettings;
  createdAt: CreatedAt;
  updatedAt: UpdatedAt;
  iconColor: string | null;
  plan: WorkspacePlan;
  ownerId: ID;
  iconTarget: string | null; // "Emoji" | "Icons" | null
}

export type WorkspacePlan = "free" | "pro";

export interface PlanLimits {
  plan: WorkspacePlan;
  maxMembers: number | null; // null = unlimited
  maxTeamspaces: number | null;
  maxWorkspaces: number | null;
  versionHistory: boolean;
}

/** Defaults for a freshly created workspace — everything on. */
export const DEFAULT_WORKSPACE_SETTINGS: WorkspaceSettings = {
  defaultTheme: "system",
  language: "en",
  landingOnInvite: "welcome",
  landingOnSwitch: "last-visited",
  sidebar: {
    defaultCollapsedSections: [],
    showShowcase: true,
  },
  peopleDirectoryEnabled: true,
  showRecentActivityOnProfiles: true,
  hoverCardsEnabled: true,
  inviteLink: { enabled: false, url: "" },
};

// ── Derived helpers (pure) ───────────────────────────────────────────────

/** People belonging to a group, in the group's member order. */
export function membersOf(group: Group, people: Person[]): Person[] {
  const byId = new Map(people.map((p) => [p.id, p]));
  return group.memberIds
    .map((id) => byId.get(id))
    .filter((p): p is Person => !!p);
}

export function memberCount(group: Group): number {
  return group.memberIds.length;
}

/** Groups a given person is a member of (derived reverse side). */
export function groupsOfPerson(personId: ID, groups: Group[]): Group[] {
  return groups.filter((g) => g.memberIds.includes(personId));
}

export function isGuest(p: Person): boolean {
  return p.role === "guest";
}

export function isMember(p: Person): boolean {
  return p.role === "owner" || p.role === "member";
}

// ── Teamspace domain ─────────────────────────────────────────────────────────

export type TeamspaceAccess = "open" | "closed" | "private";
// open    — any workspace member can join/see it
// closed  — visible to all, join by request/invite
// private — only members/attached-group members can see it
export interface Teamspace {
  /**
   * Shared id: this IS the teamspace page's id. That identity is the link
   * between record and page — there is no separate pageId. Display fields
   * (name, icon) live on the page (title, cover.iconName), not here, to avoid
   * two sources of truth that can drift on rename.
   */
  id: ID;
  /** The workspace this teamspace belongs to. */
  workspaceId: ID;
  description: string | null;
  access: TeamspaceAccess;
  topLevelCreate?: "members" | "owners";
  /** People directly in the teamspace. */
  memberIds: ID[];
  /** Groups attached — their members gain access. */
  groupIds: ID[];
  /** Teamspace owners/admins (subset of effective members). */
  ownerIds: ID[];
  createdAt: CreatedAt;
  pinnedPageIds?: ID[];
  accentColor?: string | null;
}

// ── Derived helpers (pure) ───────────────────────────────────────────────

/** Direct member People, in order. */
export function directMembers(ts: Teamspace, people: Person[]): Person[] {
  const byId = new Map(people.map((p) => [p.id, p]));
  return ts.memberIds.map((id) => byId.get(id)).filter((p): p is Person => !!p);
}

/** Groups attached to the teamspace, in order. */
export function attachedGroups(ts: Teamspace, groups: Group[]): Group[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  return ts.groupIds.map((id) => byId.get(id)).filter((g): g is Group => !!g);
}

/**
 * Everyone with access: direct members UNION members of every attached group.
 * Deduped. This is the "effective membership" of a teamspace.
 */
export function effectiveMemberIds(ts: Teamspace, groups: Group[]): ID[] {
  const set = new Set<ID>(ts.memberIds);
  const byId = new Map(groups.map((g) => [g.id, g]));
  for (const gid of ts.groupIds) {
    const g = byId.get(gid);
    if (g) for (const pid of g.memberIds) set.add(pid);
  }
  return [...set];
}

export function effectiveMemberCount(ts: Teamspace, groups: Group[]): number {
  return effectiveMemberIds(ts, groups).length;
}

/** Teamspaces a given group is attached to (reverse of groupIds). */
export function teamspacesOfGroup(
  groupId: ID,
  teamspaces: Teamspace[],
): Teamspace[] {
  return teamspaces.filter((t) => t.groupIds.includes(groupId));
}

export type Version = {
  id: ID;
  pageId: ID;
  title: string;
  content: Page["content"] | null;
  createdAt: CreatedAt;
  name: string | null;
};

export type Reactions = Record<string, ID[]>;

export type Comment = {
  id: ID;
  threadId: ID;
  personId: ID;
  body: string;
  createdAt: CreatedAt;
  updatedAt: UpdatedAt;
  reactions?: Reactions;
};

export type ThreadStatus =
  | "active"
  | "resolved"
  | "drafted"
  | "open"
  | "deleted";

// A suggested replacement for the anchored text (a "suggestion" thread).
//   original — the text when it was suggested (shown struck through, and
//              checked on accept so a stale suggestion can't overwrite edits)
//   text     — the proposed replacement ("" = suggest deleting it)
export type SuggestionState = "pending" | "accepted" | "rejected";

export type ThreadSuggestion = {
  original: string;
  text: string;
  state: SuggestionState;
};

export type Thread = {
  id: ID;
  anchor: {
    from: number;
    to: number;
  } | null;
  status: ThreadStatus;
  pageId: ID;
  /** Set on suggestion threads; absent / null on plain comment threads. */
  suggestion?: ThreadSuggestion | null;
  /** A comment on a database cell: the row page's thread (anchor null),
   *  about this property. */
  propertyId?: ID | null;
};

export type MeasuredThread = {
  id: string;
  from: number;
  to: number;
  anchorTop: number;
  height: number;
};

export type PositionedThread = MeasuredThread & { resolvedTop: number };

export type NotificationType =
  | "user-mention"
  | "date-due"
  | "date-overdue"
  | "backlink"
  | "comment-mention"
  | "chat-mention"
  /** Someone asked you to look at a database row (its row menu). */
  | "row-look"
  /** Someone added you to a row's person property. */
  | "row-assign"
  /** Someone answered a form you asked to be told about. */
  | "form-response"
  /** A live activity started on a page you can open. */
  | "live-started";

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  sourcePageId?: string | number;
  sourcePageTitle?: string;
  mentionLabel?: string;
  mentionId?: string;
  targetNodeId?: string;
  sourceRoomId?: string;
  /** What the title is made of, so it can be written in the language of
   *  whoever reads it: its translation key, and what goes in it. Older
   *  notifications have neither, and are shown as they were stored. */
  i18nKey?: string;
  i18nParams?: Record<string, unknown>;
}

export interface NotificationContextValue {
  notifications: Notification[];
  unreadCount: number;
  // addNotification now accepts an optional recipientId (defaults to the
  // current user) and dedupKey (server-side idempotency).
  addNotification: (
    payload: Omit<Notification, "id" | "timestamp" | "read"> & {
      recipientId?: string;
      dedupKey?: string;
    },
  ) => void;
  markAllRead: () => void;
  markRead: (id: string) => void;
  dismiss: (id: string) => void;
  dismissAll: () => void;
  hasNotified: (key: string) => boolean;
  registerNotified: (key: string) => void;
}

// ── Add to src/types.ts ──────────────────────────────────────────────────────
// Per-page permissions. Roles are ordered view < comment < edit
// < full; the effective role is the highest reaching a person across direct
// grants, group grants, inherited ancestor grants, and general access.

export type PageRole = "view" | "comment" | "edit" | "full";

// How people WITHOUT an explicit grant reach a page.
//   private   — only explicitly granted people/groups (and ancestors' grants)
//   teamspace — everyone in the page's teamspace (the default)
//   workspace — every workspace member
//   public    — anyone with the link
export type GeneralAccess = "private" | "teamspace" | "workspace" | "public";

export type PageAccessSubject = "person" | "group";

export interface PageAccessGrant {
  id: ID;
  pageId: ID;
  subjectType: PageAccessSubject;
  subjectId: ID; // Person.id or Group.id
  role: PageRole;
  createdAt: CreatedAt;
}

// Ordered for max-role comparisons on the client (mirrors the SQL enum order).
export const PAGE_ROLE_ORDER: Record<PageRole, number> = {
  view: 0,
  comment: 1,
  edit: 2,
  full: 3,
};

export const higherRole = (a: PageRole, b: PageRole): PageRole =>
  PAGE_ROLE_ORDER[a] >= PAGE_ROLE_ORDER[b] ? a : b;

// ── Chat ─────────────────────────────────────────────────────────────────
export type ChatRoomKind = "room" | "dm" | "page";
export type ChatVisibility = "open" | "private";

export interface ChatMember {
  personId: string;
  role: "owner" | "member";
  lastReadAt: number;
}

export interface ChatRoom {
  id: string;
  kind: ChatRoomKind;
  name: string | null;
  icon: string | null;
  /** One line under the room's name; only owners change it. */
  topic: string | null;
  workspaceId: string | null;
  teamspaceId: string | null;
  /** Set for page discussions (kind "page"). */
  pageId: string | null;
  visibility: ChatVisibility;
  createdBy: string | null;
  createdAt: number;
  lastMessageAt: number | null;
  members: ChatMember[];
}

export interface ChatMessage {
  id: string;
  roomId: string;
  authorId: string | null;
  body: string;
  replyToId: string | null;
  createdAt: number;
  editedAt: number | null;
  deletedAt: number | null;
}

export interface ChatPerson {
  id: string;
  name: string;
  avatarUrl: string | null;
}

// ── Teamspace Invite ─────────────────────────────────────────────────────────────────

export type InviteStatus = "pending" | "accepted" | "declined";

export interface TeamspaceInvite {
  id: string;
  teamspaceId: string;
  email: string;
  invitedBy: string | null;
  inviterName: string | null;
  teamspaceName: string | null;
  iconName: string | null;
  iconTarget: string | null;
  status: InviteStatus;
  createdAt: number;
}
