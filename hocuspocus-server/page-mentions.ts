import * as Y from "yjs";

// People mentioned in a page, read straight from its live Yjs doc.
//
// The server does this so a mention reaches the person whoever has the page
// open: before, the writer's browser sent it, so it was lost if that tab
// closed first (or the sender's list of people hadn't loaded), and the
// mentioned person saw it only once THEY opened the page.
//
// Read from the Yjs tree, not from the JSON the page's content is saved as:
// the server's schema (seed-schema.ts) doesn't list every attribute a mention
// carries (nodeId, date), and a tree walk doesn't depend on it.

export interface FoundMention {
  /** The person mentioned (the chip's id). */
  personId: string;
  label: string;
  /** The chip's own id: one notification per chip. */
  nodeId: string;
  /** The sentence around it, quoted as the notification's message. */
  context: string;
}

/** Characters kept on each side of the mention. */
const SIDE = 70;

const collapse = (s: string) => s.replace(/\s+/g, " ");

function keepEnd(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(s.length - max);
  const space = cut.indexOf(" ");
  return "…" + (space > 0 && space < 20 ? cut.slice(space + 1) : cut);
}

function keepStart(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > max - 20 ? cut.slice(0, space) : cut) + "…";
}

type Child = ReturnType<Y.XmlElement["toArray"]>[number];

const attr = (el: Y.XmlElement, name: string): string => {
  const v = el.getAttribute(name);
  return typeof v === "string" ? v : "";
};

/** A chip that mentions a person: not a date, not @all, not a database row. */
function isPersonMention(el: Y.XmlElement): boolean {
  if (el.nodeName !== "mention") return false;
  if (attr(el, "date") || attr(el, "rowId")) return false;
  const id = attr(el, "id");
  return id !== "" && id !== "all" && attr(el, "nodeId") !== "";
}

function textOf(child: Child): string {
  if (child instanceof Y.XmlText) {
    return child
      .toDelta()
      .map((d: { insert?: unknown }) =>
        typeof d.insert === "string" ? d.insert : "",
      )
      .join("");
  }
  if (child instanceof Y.XmlElement) {
    if (child.nodeName === "mention") {
      const label = attr(child, "label");
      return label ? `@${label}` : "";
    }
    if (child.nodeName === "hardBreak") return " ";
  }
  return "";
}

function contextAround(siblings: Child[], index: number): string {
  const before = siblings.slice(0, index).map(textOf).join("");
  const after = siblings
    .slice(index + 1)
    .map(textOf)
    .join("");
  const me = textOf(siblings[index]);
  const text =
    keepEnd(collapse(before), SIDE) + me + keepStart(collapse(after), SIDE);
  return collapse(text).trim();
}

/** Every person mention in the doc, in order. */
export function findUserMentions(
  root: Y.XmlFragment | Y.XmlElement,
): FoundMention[] {
  const found: FoundMention[] = [];
  const walk = (parent: Y.XmlFragment | Y.XmlElement) => {
    const children = parent.toArray();
    children.forEach((child, i) => {
      if (!(child instanceof Y.XmlElement)) return;
      if (isPersonMention(child)) {
        found.push({
          personId: attr(child, "id"),
          label: attr(child, "label"),
          nodeId: attr(child, "nodeId"),
          context: contextAround(children, i),
        });
        return;
      }
      walk(child);
    });
  };
  walk(root);
  return found;
}
