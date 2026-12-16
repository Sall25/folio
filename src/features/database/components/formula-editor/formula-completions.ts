import {
  pickedCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import type { DatabaseProperty, PropertyType } from "src/types";
import { FORMULA_HELP } from "./formula-help";
import { FORMULA_FUNCTIONS } from "./formula-language";
import { scopeAt } from "./formula-tokens";

// Function signatures shown as detail in the autocomplete popup
export const FUNCTION_SIGNATURES: Record<string, string> = {
  if: "if(condition, trueValue, falseValue)",
  ifs: "ifs(condition, value, ...)",
  empty: "empty(value)",
  length: "length(text | list)",
  substring: "substring(text, start, end?)",
  contains: "contains(text, search)",
  test: "test(text, regex)",
  match: "match(text, regex)",
  replace: "replace(text, regex, replacement)",
  replaceAll: "replaceAll(text, regex, replacement)",
  lower: "lower(text)",
  upper: "upper(text)",
  repeat: "repeat(text, n)",
  link: "link(label, url)",
  style: 'style(text, "b" | "i" | "u" | "s" | "c" | color)',
  unstyle: "unstyle(text, style?)",
  format: "format(value)",
  formatDate: 'formatDate(date, "MMMM D, YYYY")',
  formatNumber: 'formatNumber(number, "usd", decimals)',
  parseDate: 'parseDate("2024-01-01")',
  add: "add(a, b)",
  subtract: "subtract(a, b)",
  multiply: "multiply(a, b)",
  divide: "divide(a, b)",
  mod: "mod(a, b)",
  pow: "pow(base, exponent)",
  min: "min(a, b, ...)",
  max: "max(a, b, ...)",
  sum: "sum(a, b, ...)",
  median: "median(a, b, ...)",
  mean: "mean(a, b, ...)",
  abs: "abs(number)",
  round: "round(number, decimals?)",
  ceil: "ceil(number)",
  floor: "floor(number)",
  sqrt: "sqrt(number)",
  cbrt: "cbrt(number)",
  exp: "exp(number)",
  ln: "ln(number)",
  log10: "log10(number)",
  log2: "log2(number)",
  sign: "sign(number)",
  pi: "pi()",
  e: "e()",
  toNumber: "toNumber(value)",
  now: "now()",
  today: "today()",
  timestamp: "timestamp(date)",
  fromTimestamp: "fromTimestamp(ms)",
  minute: "minute(date)",
  hour: "hour(date)",
  day: "day(date)",
  date: "date(date)",
  week: "week(date)",
  month: "month(date)",
  year: "year(date)",
  dateAdd: 'dateAdd(date, n, "days" | "months" | "years" | ...)',
  dateSubtract: 'dateSubtract(date, n, "days" | "months" | "years" | ...)',
  dateBetween: 'dateBetween(date1, date2, "days" | "months" | ...)',
  dateRange: "dateRange(start, end)",
  dateStart: "dateStart(dateRange)",
  dateEnd: "dateEnd(dateRange)",
  name: "name(person)",
  email: "email(person)",
  id: "id(page?)",
  at: "at(list, index)",
  first: "first(list)",
  last: "last(list)",
  slice: "slice(list, start, end?)",
  concat: "concat(list, list, ...)",
  sort: "sort(list)",
  reverse: "reverse(list)",
  join: "join(list, separator)",
  split: 'split(text, ",")',
  unique: "unique(list)",
  includes: "includes(list, value)",
  find: "find(list, condition)",
  findIndex: "findIndex(list, condition)",
  filter: "filter(list, condition)",
  some: "some(list, condition)",
  every: "every(list, condition)",
  map: "map(list, expression)",
  count: "count(list, condition)",
  flat: "flat(list)",
  equal: "equal(a, b)",
  unequal: "unequal(a, b)",
  let: "let(name, value, expression)",
  lets: "lets(name, value, ..., expression)",
  trim: "trim(text)",
};

/** How a function is called, as the help panel writes it when it has it. */
export function signatureOf(name: string): string {
  return (
    FORMULA_HELP.find((f) => f.name === name)?.signature ??
    FUNCTION_SIGNATURES[name] ??
    name
  );
}

/** The parameters in `name(a, b?, ...)`, split where the commas are not
 *  inside a quote or a bracket. */
export function parametersOf(signature: string): string[] {
  const open = signature.indexOf("(");
  const close = signature.lastIndexOf(")");
  if (open === -1 || close < open) return [];
  const inner = signature.slice(open + 1, close);
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let current = "";
  for (const ch of inner) {
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (ch === "," && depth === 0) {
      out.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

// Called as part of a formula's flow, or with nothing to call it on.
const NOT_METHODS = new Set(["if", "ifs", "let", "lets", "id"]);

/** A function that can be called on a value: `list.join(", ")`. */
export function isMethod(name: string): boolean {
  return !NOT_METHODS.has(name) && parametersOf(signatureOf(name)).length > 0;
}

type Kind = "list" | "text" | "number" | "date" | "person";

const KIND_OF_PARAMETER: Record<string, Kind> = {
  list: "list",
  text: "text",
  number: "number",
  base: "number",
  date: "date",
  dateRange: "date",
  person: "person",
};

const KINDS_OF_PROPERTY: Partial<Record<PropertyType, Kind[]>> = {
  multi_select: ["list"],
  relation: ["list"],
  files: ["list"],
  person: ["list", "person"],
  created_by: ["person"],
  edited_by: ["person"],
  text: ["text"],
  title: ["text"],
  url: ["text"],
  email: ["text"],
  phone: ["text"],
  select: ["text"],
  status: ["text"],
  unique_id: ["text"],
  number: ["number"],
  date: ["date"],
  created_time: ["date"],
  edited_time: ["date"],
};

/** What a method suits, by what its first parameter is called; null when it
 *  takes anything (`value`) or is not known. */
function kindOfMethod(name: string): Kind | null {
  const first = parametersOf(signatureOf(name))[0]?.replace(/\?$/, "");
  return (first && KIND_OF_PARAMETER[first]) || null;
}

const RECEIVER = /prop\(\s*(["'])((?:[^"'\\]|\\.)*)\1\s*\)\s*$/;

function methodOptions(
  before: string,
  properties: DatabaseProperty[],
): Completion[] {
  const receiver = RECEIVER.exec(before);
  const prop = receiver
    ? properties.find((p) => p.name === receiver[2].replace(/\\(.)/g, "$1"))
    : undefined;
  const kinds = prop ? KINDS_OF_PROPERTY[prop.config.type] : undefined;

  return FORMULA_FUNCTIONS.filter(isMethod).map((fn): Completion => {
    const rest = parametersOf(signatureOf(fn)).slice(1);
    const kind = kindOfMethod(fn);
    const suits = !kinds || !kind ? 0 : kinds.includes(kind) ? 30 : -30;
    return {
      label: fn,
      type: "method",
      // The value on the left is the first argument, so it is left out.
      detail: `${fn}(${rest.join(", ")})`,
      boost: suits,
      apply: (view, completion, from, to) => {
        const text = `${fn}()`;
        view.dispatch({
          changes: { from, to, insert: text },
          // Between the brackets when there is something to put in them.
          selection: {
            anchor: from + (rest.length > 0 ? fn.length + 1 : text.length),
          },
          annotations: pickedCompletion.of(completion),
          scrollIntoView: true,
          userEvent: "input.complete",
        });
      },
    };
  });
}

export function formulaCompletions(properties: DatabaseProperty[]) {
  return (context: CompletionContext): CompletionResult | null => {
    // prop("...") — property name completions
    const propMatch = context.matchBefore(/prop\(["'][^"']*$/);
    if (propMatch) {
      const quoteChar = propMatch.text.includes('"') ? '"' : "'";
      return {
        from: propMatch.from + propMatch.text.indexOf(quoteChar) + 1,
        options: properties.map((prop) => ({
          label: prop.name,
          apply: `${prop.name}${quoteChar})`,
          type: "property",
          detail: prop.config.type,
        })),
        validFor: /^[^"']*/,
      };
    }

    // value.fn( — what can be called on the value to the left
    const dot = context.matchBefore(/\.[a-zA-Z_]?[a-zA-Z0-9_]*/);
    if (dot) {
      const before = context.state.sliceDoc(0, dot.from);
      // 3.14 is a number, not a call on 3.
      if (/\d$/.test(before)) return null;
      return {
        from: dot.from + 1,
        options: methodOptions(before, properties),
        validFor: /^[a-zA-Z0-9_]*$/,
      };
    }

    // Function / keyword completions
    // Ctrl+Space with nothing typed yet still lists them.
    const word =
      context.matchBefore(/[a-zA-Z_][a-zA-Z0-9_]*/) ??
      (context.explicit
        ? { from: context.pos, to: context.pos, text: "" }
        : null);
    if (!word) return null;

    // Names the formula made itself, and current / index inside a map.
    const { names, lambda } = scopeAt(
      context.state.sliceDoc(0, context.pos),
      word.from,
    );
    const local: Completion[] = [
      ...names.map((n): Completion => ({
        label: n,
        type: "variable",
        boost: 50,
      })),
      ...(lambda
        ? (["current", "index"] as const).map((n): Completion => ({
            label: n,
            type: "keyword",
            boost: 40,
            detail: n === "current" ? "the item" : "its position",
          }))
        : []),
    ];

    return {
      from: word.from,
      options: [
        ...local,
        ...FORMULA_FUNCTIONS.map((fn): Completion => ({
          label: fn,
          apply: `${fn}(`,
          type: "function",
          detail: signatureOf(fn),
        })),
      ],
      validFor: /^[a-zA-Z_][a-zA-Z0-9_]*/,
    };
  };
}
