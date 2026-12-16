import type { JSONContent } from "@tiptap/core";
import type { CellValue, DatabaseProperty, PersonValue } from "src/types";

// Values a button works out when it is clicked, not when it is set up:
// "Today" is the day of the click, "Person who clicked" is whoever clicked.

export type DynamicKind =
  | "today"
  | "tomorrow"
  | "yesterday"
  | "nextWeek"
  | "clicker"
  | "clickerAdd"
  | "clickerRemove";

/** The kinds that are a day, counted from the click. */
export const DATE_KINDS = [
  "today",
  "tomorrow",
  "yesterday",
  "nextWeek",
] as const;

const DAY_OFFSET: Record<(typeof DATE_KINDS)[number], number> = {
  today: 0,
  tomorrow: 1,
  yesterday: -1,
  nextWeek: 7,
};

export const isDateKind = (k: unknown): k is (typeof DATE_KINDS)[number] =>
  typeof k === "string" && k in DAY_OFFSET;

/** A property value that is worked out at the click. */
export interface DynamicValue {
  dynamic: DynamicKind;
}

export const isDynamic = (v: unknown): v is DynamicValue =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  typeof (v as DynamicValue).dynamic === "string";

/** Who and when: what the dynamic values are worked out from. */
export interface ClickContext {
  now: Date;
  /** Null outside the app's data (nobody to name). */
  person: PersonValue | null;
}

/** The day itself, at local midnight (how a date cell stores a day). */
export function dayOf(kind: (typeof DATE_KINDS)[number], now: Date): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + DAY_OFFSET[kind]);
  return d;
}

/** The kinds a property can take instead of a fixed value. */
export function dynamicKindsFor(
  property: DatabaseProperty,
  /** A page that doesn't exist yet has no people to add to or take from. */
  adding = false,
): DynamicKind[] {
  switch (property.config.type) {
    case "date":
      return [...DATE_KINDS];
    case "person":
      return adding ? ["clicker"] : ["clicker", "clickerAdd", "clickerRemove"];
    default:
      return [];
  }
}

/** A dynamic value as the cell holds it; undefined when it can't be worked
 *  out (a person property with nobody to name, or a kind the property
 *  can't take). `current` is what the cell holds now: adding or removing
 *  the clicker works from it. */
export function resolveValue(
  value: DynamicValue,
  property: DatabaseProperty,
  ctx: ClickContext,
  current?: CellValue | null,
): CellValue | undefined {
  const type = property.config.type;
  if (type === "date" && isDateKind(value.dynamic))
    return dayOf(value.dynamic, ctx.now).toISOString() as CellValue;
  if (type !== "person" || !ctx.person) return undefined;
  const people = Array.isArray(current) ? (current as PersonValue[]) : [];
  const me = ctx.person.id;
  switch (value.dynamic) {
    case "clicker":
      return [ctx.person] as CellValue;
    case "clickerAdd":
      return (
        people.some((p) => p.id === me) ? people : [...people, ctx.person]
      ) as CellValue;
    case "clickerRemove":
      return people.filter((p) => p.id !== me) as CellValue;
    default:
      return undefined;
  }
}

/** The blocks of an "Insert blocks" step with each token replaced by what it
 *  stands for: a date chip for a day, a person chip for whoever clicked
 *  (nothing when there's no one). */
export function resolveBlocks(
  blocks: JSONContent[],
  ctx: ClickContext,
  label: (kind: DynamicKind) => string,
  /** A page with no mention chips (the landing's demo editor) gets the date
   *  and the name as plain text instead. */
  plainDate?: (day: Date) => string,
): JSONContent[] {
  const stamp = () =>
    `mention-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const walk = (nodes: JSONContent[]): JSONContent[] =>
    nodes.flatMap((node): JSONContent[] => {
      if (node.type === "automationToken") {
        const kind = node.attrs?.id as DynamicKind;
        if (isDateKind(kind) && plainDate)
          return [{ type: "text", text: plainDate(dayOf(kind, ctx.now)) }];
        if (isDateKind(kind)) {
          return [
            {
              type: "mention",
              attrs: {
                id: "date",
                label: label(kind),
                mentionSuggestionChar: "@",
                nodeId: stamp(),
                date: dayOf(kind, ctx.now).toISOString(),
                remind: null,
                includeTime: false,
              },
            },
          ];
        }
        if (kind === "clicker" && ctx.person && plainDate)
          return [{ type: "text", text: ctx.person.name }];
        if (kind === "clicker" && ctx.person) {
          return [
            {
              type: "mention",
              attrs: {
                id: ctx.person.id,
                label: ctx.person.name,
                mentionSuggestionChar: "@",
                nodeId: stamp(),
              },
            },
          ];
        }
        return [];
      }
      return node.content ? [{ ...node, content: walk(node.content) }] : [node];
    });
  return walk(blocks);
}
