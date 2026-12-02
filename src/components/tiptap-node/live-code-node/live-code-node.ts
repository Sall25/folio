import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { passMousemove } from "src/lib/pass-mousemove";
import { LiveCodeView } from "./live-code-view";

// A live code block (/live): HTML, CSS and JavaScript tabs with their result
// running beside them. The code is kept in the block's attributes, so
// everyone on the page sees it change as it's typed (the page's live sync).
// Readers can't edit it; "Try it myself" gives them their own copy, kept on
// their device (live-code-copy.ts).

// What the block is showing. In the page it is one or the other — a block
// sits in a column, and two panes there are two cramped things instead of
// one readable one — so "code" and "result" are what its button swaps
// between. Opened over the page there is room, and "split" and "stacked"
// are offered as well.
export type LiveCodeLayout = "code" | "split" | "stacked" | "result";

export interface LiveCodeAttrs {
  /** Stable id: a reader's own copy is kept under it. */
  blockId: string;
  html: string;
  css: string;
  js: string;
  layout: LiveCodeLayout;
  /** How tall the block is in the page, in pixels. */
  height: number;
  /** How much of the width the code takes when both are shown, in percent. */
  codeSize: number;
  /**
   * The project's files, by path.
   *
   * While a page is open the files are shared types in its own document,
   * where two people editing one file merge character by character
   * (live-code-files.ts). This is the copy that goes with the page itself:
   * what a reader sees, what an export holds, what the block is built from
   * again when it is pasted somewhere else.
   */
  files: Record<string, string>;
  /** Pictures and the like, uploaded rather than typed. */
  assets: { path: string; url: string }[];
  /** The page that runs when the result is shown. */
  entry: string;
}

/** Its own size, before anyone drags anything. */
export const LIVE_CODE_HEIGHT = 380;
export const LIVE_CODE_MIN_HEIGHT = 200;
export const LIVE_CODE_MAX_HEIGHT = 900;

export const LIVE_CODE_STARTER: Omit<LiveCodeAttrs, "blockId"> = {
  html: '<button class="bouton">S\'inscrire</button>\n',
  css: ".bouton {\n  background: #2f6fdb;\n  color: white;\n  padding: 12px 22px;\n  border: none;\n  border-radius: 10px;\n  font-weight: 600;\n  cursor: pointer;\n}\n\n.bouton:hover {\n  background: #1f4f9e;\n}\n",
  js: "",
  layout: "code",
  height: LIVE_CODE_HEIGHT,
  codeSize: 50,
  files: {},
  assets: [],
  entry: "index.html",
};

const newId = () =>
  crypto.randomUUID?.() ??
  `lc_${Date.now()}_${Math.random().toString(36).slice(2)}`;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    liveCode: {
      insertLiveCode: (attrs?: Partial<LiveCodeAttrs>) => ReturnType;
    };
  }
}

/** A number kept in the markup, clamped on the way back in. */
const numberAttr = (
  name: string,
  fallback: number,
  low: number,
  high: number,
) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => {
    const held = Number(el.getAttribute(`data-${name}`));
    return Number.isFinite(held)
      ? Math.min(high, Math.max(low, held))
      : fallback;
  },
  renderHTML: (attrs: Record<string, unknown>) => ({
    [`data-${name}`]: String(attrs[name] ?? fallback),
  }),
});

/** Something larger than a word, kept as JSON in the markup. */
const jsonAttr = <T>(name: string, fallback: T) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => {
    const raw = el.getAttribute(`data-${name}`);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      // A block whose markup was mangled on the way here still opens.
      return fallback;
    }
  },
  renderHTML: (attrs: Record<string, unknown>) => ({
    [`data-${name}`]: JSON.stringify(attrs[name] ?? fallback),
  }),
});

const textAttr = (name: string, fallback: string) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) ?? fallback,
  renderHTML: (attrs: Record<string, unknown>) => ({
    [`data-${name}`]: String(attrs[name] ?? ""),
  }),
});

export const LiveCodeExtension = Node.create({
  name: "liveCode",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  isolating: true,

  addAttributes() {
    return {
      blockId: textAttr("blockid", ""),
      html: textAttr("html", ""),
      css: textAttr("css", ""),
      js: textAttr("js", ""),
      layout: textAttr("layout", "code"),
      height: numberAttr(
        "height",
        LIVE_CODE_HEIGHT,
        LIVE_CODE_MIN_HEIGHT,
        LIVE_CODE_MAX_HEIGHT,
      ),
      codeSize: numberAttr("codesize", 50, 20, 80),
      files: jsonAttr<Record<string, string>>("files", {}),
      assets: jsonAttr<{ path: string; url: string }[]>("assets", []),
      entry: textAttr("entry", "index.html"),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="live-code"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "live-code" }),
    ];
  },

  addNodeView() {
    return passMousemove(ReactNodeViewRenderer(LiveCodeView));
  },

  addCommands() {
    return {
      insertLiveCode:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { ...LIVE_CODE_STARTER, blockId: newId(), ...attrs },
          }),
    };
  },
});
