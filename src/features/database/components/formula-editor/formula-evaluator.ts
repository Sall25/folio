/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
import type {
  DatabaseProperty,
  CellValue,
  PropertyType,
  CellValueMap,
  Page,
} from "src/types";
import type { MathJsInstance } from "mathjs";
import { getFormulaEngine, loadFormulaEngine } from "./formula-engine";

// ─── expression pre-processing ────────────────────────────────────────────────

// Rename Notion functions that clash with JS/mathjs reserved words. Only
// calls are renamed (`if(` → `_if(`), and never inside "text" or 'text', so
// a string like "Yes and no" or the operator form `a and b` stay as they are.
const RESERVED_CALLS: [RegExp, string][] = [
  [/\bif(\s*\()/g, "_if$1"],
  [/\blets(\s*\()/g, "_lets$1"],
  [/\blet(\s*\()/g, "_let$1"],
  [/\band(\s*\()/g, "_and$1"],
  [/\bor(\s*\()/g, "_or$1"],
  [/\bnot(\s*\()/g, "_not$1"],
  [/\btoString(\s*\()/g, "_toString$1"],
];

// The symbol forms of the operators: !a, a && b, a || b.
function symbolOperators(code: string): string {
  return code
    .replace(/&&/g, " and ")
    .replace(/\|\|/g, " or ")
    .replace(/!(?!=)/g, " not ");
}

const RESERVED_NAMES = new Set([
  "if",
  "let",
  "lets",
  "and",
  "or",
  "not",
  "toString",
]);

function preprocessExpression(expression: string): string {
  // Split into code and quoted-string parts; rename in code parts only.
  const parts = expression.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/);
  return parts
    .map((part, i) => {
      if (i % 2 === 1) return part; // a string literal
      let out = symbolOperators(part);
      for (const [pattern, replacement] of RESERVED_CALLS) {
        out = out.replace(pattern, replacement);
      }
      return out;
    })
    .join("");
}

// list.map(current * 2) and "text".upper() call the function with the thing
// on the left as its first argument: map(list, current * 2), upper("text").
type MathNode = {
  type: string;
  transform: (cb: (n: MathNode) => MathNode) => MathNode;
  [key: string]: any;
};

function rewriteMethodCalls(math: MathJsInstance, node: MathNode): MathNode {
  const rewrite = (n: MathNode): MathNode =>
    n.transform((inner) => {
      const fn = inner.fn as MathNode | undefined;
      if (inner.type !== "FunctionNode" || fn?.type !== "AccessorNode")
        return inner;
      const key = fn.index?.dimensions?.[0];
      if (!fn.index?.dotNotation || key?.type !== "ConstantNode") return inner;
      const name = String(key.value);
      return new (math as any).FunctionNode(
        new (math as any).SymbolNode(
          RESERVED_NAMES.has(name) ? `_${name}` : name,
        ),
        [fn.object, ...inner.args].map(rewrite),
      );
    });
  return rewrite(node);
}

// prop("Name") → __prop_2__: the variable holding the third property's value.
// Properties are numbered rather than named, so any name works (accents,
// quotes, symbols) and "Prix (€)" and "Prix (£)" stay two variables.
function propVarName(index: number): string {
  return `__prop_${index}__`;
}

// prop("Date d'échéance"), prop('x'), prop( "x" ) and prop("Say \"hi\"") all
// name a property. A name no property has is an error that says so, rather
// than the engine's "Undefined function prop".
const PROP_CALL = /prop\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*\)/g;

function substitutePropCalls(
  expression: string,
  properties: DatabaseProperty[],
): string {
  return expression.replace(PROP_CALL, (_call: string, quoted: string) => {
    const name = quoted.slice(1, -1).replace(/\\(.)/g, "$1");
    const index = properties.findIndex((p) => p.name === name);
    if (index === -1) throw new Error(`No property named "${name}"`);
    return propVarName(index);
  });
}

// The prop("...") call for a property, with " and \ escaped so any name works.
export function propCall(name: string): string {
  return `prop("${name.replace(/[\\"]/g, "\\$&")}")`;
}

// ─── typed values ─────────────────────────────────────────────────────────────

// A person and a date range keep what they are inside a formula, so name(),
// id(), dateStart() and dateEnd() have something to read. Everywhere else
// they behave as before: as their name, and as their start date.
export class FormulaPerson {
  readonly id: string;
  readonly name: string;
  constructor(id: string, name: string) {
    this.id = id;
    this.name = name;
  }
  toString() {
    return this.name;
  }
}

export class FormulaRange {
  readonly start: string;
  readonly end: string | null;
  constructor(start: string, end: string | null) {
    this.start = start;
    this.end = end;
  }
  toString() {
    return this.end ? `${this.start} → ${this.end}` : this.start;
  }
}

// What makes two values "the same item" in includes() and unique().
const keyOf = (v: unknown): unknown =>
  v instanceof FormulaPerson ? `person:${v.id}` : v;

// ─── cell value → formula value ───────────────────────────────────────────────

// What prop("X") gives inside a formula. Values that live on the page itself
// (title, created / edited time and person) come from `page` when the caller
// passes it; a status is stored as an item id and becomes its name; a date
// range gives its start; people give a list of names.
function cellToFormulaValue(
  prop: DatabaseProperty,
  value: CellValue,
  page: Page | undefined,
  personName?: (id: string) => string | undefined,
): string | number | boolean | unknown[] | object | null {
  const type: PropertyType = prop.config.type;

  switch (type) {
    case "title":
      return page ? (page.title ?? "") : ((value as string) ?? null);
    case "created_time":
      return page?.createdAt != null
        ? new Date(page.createdAt).toISOString()
        : null;
    case "edited_time": {
      const t = page?.updatedAt ?? page?.createdAt;
      return t != null ? new Date(t).toISOString() : null;
    }
    case "created_by":
    case "edited_by": {
      const id =
        type === "edited_by"
          ? ((page as (Page & { editedBy?: string | null }) | undefined)
              ?.editedBy ?? page?.ownerId)
          : page?.ownerId;
      if (!id) return null;
      // The person's name when the caller can look it up, else the id.
      return new FormulaPerson(id, personName?.(id) ?? id);
    }
  }

  if (value === null || value === undefined) return null;

  switch (type) {
    case "text":
    case "url":
    case "email":
    case "phone":
    case "live":
      return value as string;

    case "number":
    case "unique_id": // its number (the prefix is display only)
      return (value as number) ?? null;

    case "checkbox":
      return value as boolean;

    case "select": {
      const v = value as CellValueMap["select"];
      return v?.label ?? null;
    }

    case "status": {
      if (prop.config.type !== "status") return null;
      for (const g of prop.config.groups)
        for (const item of g.items)
          if (item.id === value || item.name === value) return item.name;
      return null;
    }

    case "multi_select": {
      const v = value as CellValueMap["multi_select"];
      return v?.map((o) => o.label) ?? [];
    }

    case "date": {
      if (typeof value === "string") return value;
      const range = value as { start?: string; end?: string | null };
      if (range?.start && range.end)
        return new FormulaRange(range.start, range.end);
      return range?.start ?? null;
    }

    case "person":
      return Array.isArray(value)
        ? (value as { name?: string; id?: string }[]).map(
            (p) => new FormulaPerson(p?.id ?? "", p?.name ?? p?.id ?? ""),
          )
        : null;

    case "files":
      // The files' names: enough for length(), empty() and contains().
      return Array.isArray(value)
        ? (value as { name?: string; url?: string }[]).map(
            (f) => f?.name ?? f?.url ?? "",
          )
        : null;

    case "relation":
      // Linked rows' titles when cached on the value, else their ids — enough
      // for length() and empty().
      return Array.isArray(value)
        ? (value as unknown[]).map((v) =>
            typeof v === "string"
              ? v
              : String(
                  (v as { title?: string; pageId?: string })?.title ??
                    (v as { pageId?: string })?.pageId ??
                    "",
                ),
          )
        : null;

    case "formula":
      // Another formula's computed value (resolved before this one).
      return typeof value === "object" ? null : (value as string);

    case "rollup":
      // The rollup's computed value (resolved into the row upstream).
      return typeof value === "object" ? null : (value as string | number);

    default:
      return null;
  }
}

// ISO 8601 week number (weeks start on Monday; week 1 holds the year's first
// Thursday), as Notion's week() gives it.
function isoWeek(date: Date): number {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); // Thursday of this week
  const firstThursday = new Date(d.getFullYear(), 0, 4);
  firstThursday.setDate(
    firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7),
  );
  return 1 + Math.round((d.getTime() - firstThursday.getTime()) / 604_800_000);
}

// ─── Notion built-in function scope ───────────────────────────────────────────

const UNIT_MS: Record<string, number> = {
  milliseconds: 1,
  seconds: 1000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 604_800_000,
};

// Whole calendar months from one date to another (negative when it's
// earlier); a part month doesn't count.
function wholeMonthsBetween(from: Date, to: Date): number {
  let months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth());
  const rest = (d: Date) =>
    d.getUTCDate() * 86_400_000 +
    d.getUTCHours() * 3_600_000 +
    d.getUTCMinutes() * 60_000 +
    d.getUTCSeconds() * 1000;
  if (months > 0 && rest(to) < rest(from)) months--;
  if (months < 0 && rest(to) > rest(from)) months++;
  return months;
}

// A date moved by n units. Months and years are calendar months: Jan 31 plus
// one month is the end of February, not March 2nd.
function shiftDate(date: Date, n: number, unit: string): string {
  if (unit === "months" || unit === "years") {
    const months = Math.trunc(unit === "years" ? n * 12 : n);
    const out = new Date(date.getTime());
    const day = out.getUTCDate();
    out.setUTCDate(1);
    out.setUTCMonth(out.getUTCMonth() + months);
    const last = new Date(
      Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0),
    ).getUTCDate();
    out.setUTCDate(Math.min(day, last));
    return out.toISOString();
  }
  return new Date(date.getTime() + n * (UNIT_MS[unit] ?? 0)).toISOString();
}

function buildFunctionScope(): Record<string, unknown> {
  function parseAnyDate(v: unknown): Date {
    if (typeof v === "string") return new Date(v);
    if (v instanceof FormulaRange) return new Date(v.start);
    if (v instanceof Date) return v;
    throw new Error(`Cannot parse date from ${v}`);
  }

  // Date functions given an empty date give an empty result (Notion does
  // the same) instead of throwing and blanking the whole formula.
  const dateFn =
    <A extends unknown[]>(fn: (d: unknown, ...rest: A) => unknown) =>
    (d: unknown, ...rest: A) =>
      d == null || d === "" ? null : fn(d, ...rest);

  return {
    // ── Logic (renamed to avoid reserved word conflicts) ───────────────────
    // _if, ifs, _and, _or are lazy and live on the math instance (above);
    // defining them here would shadow those.
    _not: (a: unknown) => !a,

    empty: (v: unknown) =>
      v === null ||
      v === undefined ||
      v === "" ||
      (Array.isArray(v) && v.length === 0) ||
      v === 0,

    // ── Text ───────────────────────────────────────────────────────────────
    length: (v: string | unknown[]) => (v == null ? 0 : (v as any).length),
    substring: (s: string, start: number, end?: number) =>
      s == null ? null : String(s).substring(start, end),
    contains: (s: string, search: string) =>
      s == null ? false : String(s).includes(search),
    test: (s: string, regex: string) =>
      s == null ? false : new RegExp(regex).test(String(s)),
    match: (s: string, regex: string) =>
      s == null ? [] : (String(s).match(new RegExp(regex, "g")) ?? []),
    replace: (s: string, regex: string, rep: string) =>
      s == null ? null : String(s).replace(new RegExp(regex), rep),
    replaceAll: (s: string, regex: string, rep: string) =>
      s == null ? null : String(s).replaceAll(new RegExp(regex, "g"), rep),
    lower: (s: string) => (s == null ? null : String(s).toLowerCase()),
    upper: (s: string) => (s == null ? null : String(s).toUpperCase()),
    repeat: (s: string, n: number) => (s == null ? null : String(s).repeat(n)),
    link: (label: string, url: string) => `[${label}](${url})`,
    style: (s: string, ..._styles: string[]) => s,
    unstyle: (s: string) => s,
    format: (v: unknown) => (v == null ? "" : String(v)),
    trim: (s: string) => (s == null ? null : String(s).trim()),
    toNumber: (v: unknown) => (v == null || v === "" ? null : Number(v)),
    _toString: (v: unknown) => (v == null ? "" : String(v)),
    ln: (n: number) => Math.log(n),
    formatNumber: (n: number, locale?: string, options?: unknown) => {
      if (n == null) return null;
      try {
        return new Intl.NumberFormat(
          locale || undefined,
          typeof options === "string"
            ? { style: options as Intl.NumberFormatOptions["style"] }
            : undefined,
        ).format(n);
      } catch {
        return String(n);
      }
    },

    // ── Date ───────────────────────────────────────────────────────────────
    now: () => new Date().toISOString(),
    // Today's date where the person is, not in UTC.
    today: () => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    },
    parseDate: (s: string) => new Date(s).toISOString(),
    timestamp: dateFn((d: unknown) => parseAnyDate(d).getTime()),
    fromTimestamp: (ms: number) => new Date(ms).toISOString(),
    formatDate: dateFn((d: unknown, fmt: string) => {
      const date = parseAnyDate(d);
      const weekNum = isoWeek(date);

      const tokens: Record<string, string> = {
        dddd: date.toLocaleString("en", { weekday: "long" }),
        ddd: date.toLocaleString("en", { weekday: "short" }),
        MMMM: date.toLocaleString("en", { month: "long" }),
        MMM: date.toLocaleString("en", { month: "short" }),
        MM: String(date.getMonth() + 1).padStart(2, "0"),
        YYYY: String(date.getFullYear()),
        YY: String(date.getFullYear()).slice(-2),
        DD: String(date.getDate()).padStart(2, "0"),
        D: String(date.getDate()),
        HH: String(date.getHours()).padStart(2, "0"),
        hh: String(date.getHours() % 12 || 12).padStart(2, "0"),
        h: String(date.getHours() % 12 || 12),
        mm: String(date.getMinutes()).padStart(2, "0"),
        ss: String(date.getSeconds()).padStart(2, "0"),
        A: date.getHours() >= 12 ? "PM" : "AM",
        a: date.getHours() >= 12 ? "pm" : "am",
        w: String(weekNum),
      };

      const pattern = new RegExp(
        Object.keys(tokens)
          .sort((a, b) => b.length - a.length) // longer tokens first
          .join("|"),
        "g",
      );

      return fmt.replace(pattern, (match) => tokens[match] ?? match);
    }),
    dateBetween: (a: unknown, b: unknown, unit: string) => {
      if (a == null || a === "" || b == null || b === "") return null;
      const from = parseAnyDate(b);
      const to = parseAnyDate(a);
      // Months and years are calendar units: Jan 31 to Mar 1 is one month,
      // not 29 / 30 days.
      if (unit === "months" || unit === "years")
        return (wholeMonthsBetween(from, to) / (unit === "years" ? 12 : 1)) | 0;
      const ms = to.getTime() - from.getTime();
      return Math.round(ms / (UNIT_MS[unit] ?? 1));
    },
    dateAdd: dateFn((d: unknown, n: number, unit: string) =>
      shiftDate(parseAnyDate(d), n, unit),
    ),
    dateSubtract: dateFn((d: unknown, n: number, unit: string) =>
      shiftDate(parseAnyDate(d), -n, unit),
    ),
    minute: dateFn((d: unknown) => parseAnyDate(d).getMinutes()),
    hour: dateFn((d: unknown) => parseAnyDate(d).getHours()),
    day: dateFn((d: unknown) => parseAnyDate(d).getDay() || 7),
    date: dateFn((d: unknown) => parseAnyDate(d).getDate()),
    month: dateFn((d: unknown) => parseAnyDate(d).getMonth() + 1),
    year: dateFn((d: unknown) => parseAnyDate(d).getFullYear()),
    week: dateFn((d: unknown) => isoWeek(parseAnyDate(d))),

    // A date range of two dates, and its two ends. A single date is a range
    // that starts and ends on it.
    dateRange: dateFn((start: unknown, end: unknown) =>
      end == null || end === ""
        ? parseAnyDate(start) && String(start)
        : new FormulaRange(String(start), String(end)),
    ),
    dateStart: dateFn((d: unknown) =>
      d instanceof FormulaRange ? d.start : String(d),
    ),
    dateEnd: dateFn((d: unknown) =>
      d instanceof FormulaRange ? (d.end ?? d.start) : String(d),
    ),

    // ── People ─────────────────────────────────────────────────────────────
    name: (v: unknown) =>
      v == null ? null : v instanceof FormulaPerson ? v.name : String(v),
    id: (v: unknown) => (v instanceof FormulaPerson ? v.id : null),

    // ── List ───────────────────────────────────────────────────────────────
    at: (list: unknown[], i: number) => (list == null ? null : list[i]),
    first: (list: unknown[]) => (list == null ? null : list[0]),
    last: (list: unknown[]) => (list == null ? null : list[list.length - 1]),
    slice: (list: unknown[], s: number, e?: number) =>
      list == null ? [] : list.slice(s, e),
    concat: (...lists: unknown[][]) =>
      ([] as unknown[]).concat(...lists.map((l) => l ?? [])),
    sort: (list: unknown[]) => (list == null ? [] : [...list].sort()),
    reverse: (list: unknown[]) => (list == null ? [] : [...list].reverse()),
    join: (list: unknown[], sep: string) =>
      list == null ? "" : list.join(sep),
    split: (s: string, sep: string) =>
      s == null || s === "" ? [] : String(s).split(sep),
    unique: (list: unknown[]) => {
      if (list == null) return [];
      const seen = new Set<unknown>();
      return list.filter((v) => {
        const key = keyOf(v);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    // A person is found by name or by id.
    includes: (list: unknown[], v: unknown) =>
      list == null
        ? false
        : list.some(
            (item) =>
              keyOf(item) === keyOf(v) ||
              (item instanceof FormulaPerson &&
                (typeof v === "string" || v instanceof String) &&
                (item.name === v || item.id === v)),
          ),
    flat: (list: unknown[][]) => (list == null ? [] : list.flat()),
  };
}

// ─── cast result ──────────────────────────────────────────────────────────────

function castResult(result: unknown): string | number | boolean | null {
  if (result === null || result === undefined) return null;
  if (typeof result === "boolean") return result;
  if (typeof result === "number") return isFinite(result) ? result : null;
  if (typeof result === "string") return result;
  if (Array.isArray(result)) return result.join(", ");
  return String(result);
}

// ─── public API ───────────────────────────────────────────────────────────────

export interface EvaluationContext {
  properties: DatabaseProperty[];
  cellValues: Record<string, CellValue>;
  /** The row itself, for values stored on the page (title, created / edited
   *  time and person). Without it those come out empty. */
  page?: Page;
  /** Person id → name, so Created by / Edited by read as names. */
  personName?: (id: string) => string | undefined;
}

// Shared core. THROWS on any failure (parse error, unknown function, runtime).
// Both the swallowing evaluateFormula and the reporting validateFormula build
// on this so they evaluate identically — they only differ in how they treat a
// thrown error.
function evaluateFormulaCore(
  expression: string,
  ctx: EvaluationContext,
): string | number | boolean | null {
  return castResult(evaluateFormulaRaw(expression, ctx));
}

// The result as the engine produced it, before it is cast to a plain value.
function evaluateFormulaRaw(
  expression: string,
  ctx: EvaluationContext,
): unknown {
  if (!expression?.trim()) return null;

  const propScope: Record<string, unknown> = {};
  ctx.properties.forEach((prop, index) => {
    const raw = ctx.cellValues[prop.id] ?? null;
    propScope[propVarName(index)] = cellToFormulaValue(
      prop,
      raw,
      ctx.page,
      ctx.personName,
    );
  });
  // mathjs is downloaded on first use. Until it's in, there's no value yet;
  // components re-render once it lands (useFormulaEngineReady).
  const math = getFormulaEngine();
  if (!math) {
    void loadFormulaEngine();
    return null;
  }
  const substituted = preprocessExpression(
    substitutePropCalls(expression, ctx.properties),
  );
  const scope = { ...buildFunctionScope(), ...propScope };
  return rewriteMethodCalls(math, math.parse(substituted) as MathNode)
    .compile()
    .evaluate(scope);
}

// ─── typed result, for display ────────────────────────────────────────────────

/** What a formula came out as, so its cell can show it the way a property of
 *  that type is shown. The stored / filtered / sorted value stays the plain
 *  one (evaluateFormula). */
export type FormulaResult =
  | { kind: "empty" }
  | { kind: "boolean"; value: boolean }
  | { kind: "number"; value: number }
  | { kind: "text"; value: string }
  | { kind: "date"; value: string; hasTime: boolean }
  | { kind: "range"; start: string; end: string | null }
  | { kind: "list"; items: string[] }
  | { kind: "people"; people: { id: string; name: string }[] };

// A date is a text in the engine (ISO 8601), so a result is shown as a date
// when it is written as one: "2026-03-01" or "2026-03-01T09:30:00.000Z".
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;

export function classifyResult(result: unknown): FormulaResult {
  if (result === null || result === undefined) return { kind: "empty" };
  if (typeof result === "boolean") return { kind: "boolean", value: result };
  if (typeof result === "number") {
    return isFinite(result)
      ? { kind: "number", value: result }
      : { kind: "empty" };
  }
  if (typeof result === "string") {
    if (result === "") return { kind: "empty" };
    if (ISO_DATE.test(result)) {
      return { kind: "date", value: result, hasTime: false };
    }
    if (ISO_DATE_TIME.test(result) && !isNaN(new Date(result).getTime())) {
      return { kind: "date", value: result, hasTime: true };
    }
    return { kind: "text", value: result };
  }
  if (result instanceof FormulaRange) {
    return { kind: "range", start: result.start, end: result.end };
  }
  if (result instanceof FormulaPerson) {
    return { kind: "people", people: [{ id: result.id, name: result.name }] };
  }
  if (Array.isArray(result)) {
    if (result.length === 0) return { kind: "empty" };
    if (result.every((r) => r instanceof FormulaPerson)) {
      return {
        kind: "people",
        people: (result as FormulaPerson[]).map((r) => ({
          id: r.id,
          name: r.name,
        })),
      };
    }
    return { kind: "list", items: result.map((r) => String(r)) };
  }
  return { kind: "text", value: String(result) };
}

// For display paths: swallows errors like evaluateFormula does.
export function evaluateFormulaTyped(
  expression: string,
  ctx: EvaluationContext,
): FormulaResult {
  try {
    return classifyResult(evaluateFormulaRaw(expression, ctx));
  } catch (err) {
    console.error(`evaluateFormula error in ${expression}:`, err);
    return { kind: "empty" };
  }
}

// For the editor's preview: reports a failure instead of logging it, since
// a formula is wrong most of the time while it is being typed.
export function tryEvaluateFormulaTyped(
  expression: string,
  ctx: EvaluationContext,
): { result: FormulaResult } | { error: string } {
  try {
    return { result: classifyResult(evaluateFormulaRaw(expression, ctx)) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

// Evaluation for render/resolve paths: swallows errors and returns null so a
// bad formula doesn't crash the table. Behavior unchanged from before.
export function evaluateFormula(
  expression: string,
  ctx: EvaluationContext,
): string | number | boolean | null {
  try {
    return evaluateFormulaCore(expression, ctx);
  } catch (err) {
    console.error(`evaluateFormula error in ${expression}:`, err);
    return null;
  }
}

// Validation for the editor: returns null if the expression is valid, or the
// error message if it's not. This is the detector behind the error strip.
//
// IMPORTANT: this PARSES, it does not EVALUATE. Evaluating against empty (or
// any) data makes valid formulas throw runtime errors — e.g. formatDate on a
// null date — which produced false positives on formulas that actually work.
// Parsing checks structure only (parentheses, strings, tokens, call syntax)
// and never runs the functions, so well-formed formulas pass regardless of
// data, and only genuinely malformed syntax fails. This matches the intended
// scope: catching syntactical mistakes.
//
// Note: because it doesn't evaluate, this does NOT catch semantic errors like
// unknown function names or wrong argument counts — only true syntax errors.
export function validateFormula(
  expression: string,
  ctx: EvaluationContext,
): string | null {
  if (!expression?.trim()) return null; // empty is not an error
  const math = getFormulaEngine();
  if (!math) {
    void loadFormulaEngine();
    return null; // can't tell yet; the editor re-checks once it's loaded
  }
  try {
    // Mirror the transforms evaluation applies, then parse (no evaluate).
    const substituted = preprocessExpression(
      substitutePropCalls(expression, ctx.properties),
    );
    math.parse(substituted);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Invalid formula";
  }
}
