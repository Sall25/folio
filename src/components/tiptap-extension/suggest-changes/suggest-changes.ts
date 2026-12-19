import { Extension, Mark, mergeAttributes } from "@tiptap/core";
import {
  applySuggestion,
  applySuggestions,
  isSuggestChangesEnabled,
  revertSuggestion,
  revertSuggestions,
  suggestChanges,
  suggestChangesKey,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import "./suggest-changes.scss";
import type { Mark as PMMark, Node as PMNode, Schema } from "@tiptap/pm/model";
import {
  EditorState as EditorStateClass,
  Plugin,
  PluginKey,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";

// Suggestions: edits that wait for someone to accept them. While a person is
// "suggesting" (always, with the Can suggest role), every change they make
// is turned into marks instead of being applied: what they type gets an
// `insertion` mark, what they delete keeps its place with a `deletion`
// mark, and a change of a block's attrs or marks gets a `modification`
// mark. Accepting a suggestion applies it; rejecting it puts the page back.
//
// The work is done by @handlewithcare/prosemirror-suggest-changes. This file
// gives its marks to Tiptap, turns suggesting on and off, and names each
// suggestion with an id that says who made it and when (see suggestionId).

export const SUGGESTION_MARKS = "insertion modification deletion";

/** A suggestion's id: "<personId>|<time>|<random>". Several marks share one
 *  id when they come from the same change. */
export function makeSuggestionId(personId: string | null, now = Date.now()) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${personId ?? "anon"}|${now}|${rand}`;
}

export interface SuggestionIdParts {
  authorId: string | null;
  createdAt: number | null;
}

/** Who made a suggestion, and when, from its id. Ids made elsewhere (plain
 *  numbers) give nulls. */
export function parseSuggestionId(id: unknown): SuggestionIdParts {
  if (typeof id !== "string") return { authorId: null, createdAt: null };
  const [author, time] = id.split("|");
  const at = Number(time);
  return {
    authorId: author && author !== "anon" ? author : null,
    createdAt: Number.isFinite(at) ? at : null,
  };
}

const idAttribute = {
  id: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      const raw = el.getAttribute("data-id");
      if (raw == null) return null;
      try {
        return JSON.parse(raw) as string | number;
      } catch {
        return raw;
      }
    },
    renderHTML: (attrs: Record<string, unknown>) => ({
      "data-id": JSON.stringify(attrs.id),
      "data-author": parseSuggestionId(attrs.id).authorId ?? undefined,
    }),
  },
};

const suggestionMark = (name: "insertion" | "deletion", tag: "ins" | "del") =>
  Mark.create({
    name,
    inclusive: false,
    excludes: SUGGESTION_MARKS,
    addAttributes: () => idAttribute,
    parseHTML: () => [{ tag: `${tag}[data-id]` }],
    renderHTML: ({ HTMLAttributes }) => [
      tag,
      mergeAttributes(HTMLAttributes, { class: `suggestion-${name}` }),
      0,
    ],
  });

export const SuggestionInsertion = suggestionMark("insertion", "ins");
export const SuggestionDeletion = suggestionMark("deletion", "del");

export const SuggestionModification = Mark.create({
  name: "modification",
  inclusive: false,
  excludes: "deletion insertion",
  addAttributes: () => ({
    ...idAttribute,
    type: { default: null },
    attrName: { default: null },
    previousValue: { default: null },
    newValue: { default: null },
  }),
  parseHTML: () => [{ tag: "span[data-modification]" }],
  renderHTML: ({ HTMLAttributes }) => [
    "span",
    mergeAttributes(HTMLAttributes, {
      "data-modification": "",
      class: "suggestion-modification",
    }),
    0,
  ],
});

const isSuggestionMark = (m: PMMark) =>
  m.type.name === "insertion" ||
  m.type.name === "deletion" ||
  m.type.name === "modification";

/** Lets every node that holds blocks carry the suggestion marks on its
 *  children. Nodes with inline content already allow every mark. Run once
 *  on a new schema, before any document is made with it. */
export function allowBlockSuggestions(schema: Schema): void {
  const extra = SUGGESTION_MARKS.split(" ")
    .map((name) => schema.marks[name])
    .filter(Boolean);
  if (extra.length === 0) return;
  for (const type of Object.values(schema.nodes)) {
    if (type.inlineContent || type.isLeaf) continue;
    // null: every mark is allowed already.
    if (type.markSet === null) continue;
    const set = type.markSet;
    type.markSet = [...set, ...extra.filter((m) => !set.includes(m))];
  }
}

/** The suggestion marks of a block, as its `suggestion` attribute holds
 *  them, or null. */
export function suggestionAttrOf(node: PMNode): string | null {
  const marks = node.marks.filter(isSuggestionMark);
  return marks.length ? JSON.stringify(marks.map((m) => m.toJSON())) : null;
}

const bridgeKey = new PluginKey("suggestionBlockBridge");

/** Keeps each block's suggestion marks and its `suggestion` attribute in
 *  step: a mark added here is written into the attribute (which syncs); a
 *  block that arrives with the attribute but not the marks gets them back. */
export function blockSuggestionBridge(): Plugin {
  return new Plugin({
    key: bridgeKey,
    appendTransaction(trs, _old, state) {
      if (!trs.some((tr) => tr.docChanged)) return null;
      if (trs.every((tr) => tr.getMeta(bridgeKey))) return null;
      const { schema } = state;
      if (!schema.marks.insertion) return null;
      // Changes that came in from the shared document carry the attribute
      // alone: their marks are put back. Anywhere else the marks lead, and
      // a mark removed here (a suggestion accepted or rejected) takes the
      // attribute with it — put back, it came straight back.
      const synced = trs.some(
        (tr) =>
          (tr.getMeta("y-sync$") as { isChangeOrigin?: boolean } | undefined)
            ?.isChangeOrigin,
      );
      let tr: Transaction | null = null;
      state.doc.descendants((node, pos) => {
        if (!node.isBlock || !("suggestion" in node.attrs)) return true;
        const fromMarks = suggestionAttrOf(node);
        const stored = node.attrs.suggestion as string | null;
        if (fromMarks === stored) return true;
        tr ??= state.tr;
        if (fromMarks === null && stored && synced) {
          // Arrived without its marks: put them back.
          try {
            const marks = (JSON.parse(stored) as unknown[]).map((j) =>
              schema.markFromJSON(j as Parameters<Schema["markFromJSON"]>[0]),
            );
            for (const m of marks) tr.addNodeMark(pos, m);
          } catch {
            tr.setNodeAttribute(pos, "suggestion", null);
          }
        } else {
          tr.setNodeAttribute(pos, "suggestion", fromMarks);
        }
        return true;
      });
      if (!tr) return null;
      const out = tr as Transaction;
      out.setMeta(bridgeKey, true);
      out.setMeta(suggestChangesKey, { skip: true });
      out.setMeta("addToHistory", false);
      return out;
    },
  });
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    suggestChanges: {
      /** Turn suggesting on or off for this editor, and say who suggests
       *  (written into each suggestion's id). */
      setSuggesting: (enabled: boolean, personId?: string | null) => ReturnType;
      acceptSuggestion: (id: string | number) => ReturnType;
      rejectSuggestion: (id: string | number) => ReturnType;
      acceptAllSuggestions: () => ReturnType;
      rejectAllSuggestions: () => ReturnType;
    };
  }
  interface Storage {
    suggestChanges: { personId: string | null };
  }
}

export interface SuggestChangesOptions {
  /** Who is suggesting: written into each suggestion's id. */
  personId: string | null;
}

export const SuggestChanges = Extension.create<
  SuggestChangesOptions,
  { personId: string | null }
>({
  name: "suggestChanges",

  addOptions: () => ({ personId: null }),

  addStorage() {
    return { personId: this.options.personId };
  },

  addExtensions: () => [
    SuggestionInsertion,
    SuggestionDeletion,
    SuggestionModification,
  ],

  // A block can be suggested (a new paragraph, a deleted list item): it
  // then carries a suggestion mark itself, which its parent must allow.
  // Tiptap builds each node's allowed marks from its own extension and gives
  // other extensions no say, so they are widened here, once, on the schema
  // the editor was given (see allowBlockSuggestions).
  onBeforeCreate() {
    allowBlockSuggestions(this.editor.schema);
  },

  // Block marks don't travel through the shared document (only text marks
  // and node attributes do), so a block's suggestion marks are also written
  // into its `suggestion` attribute, and put back from it when the block
  // arrives from someone else or from storage.
  addGlobalAttributes() {
    const blocks = this.extensions
      .filter((e) => e.type === "node" && e.name !== "text" && e.name !== "doc")
      .map((e) => e.name);
    return [
      {
        types: blocks,
        attributes: {
          suggestion: {
            default: null,
            keepOnSplit: false,
            parseHTML: (el) => el.getAttribute("data-suggestion"),
            renderHTML: (attrs) =>
              attrs.suggestion ? { "data-suggestion": attrs.suggestion } : {},
          },
        },
      },
    ];
  },

  addProseMirrorPlugins: () => [suggestChanges(), blockSuggestionBridge()],

  // While suggesting, a change made here becomes a suggestion before it is
  // applied. Changes from other people (y-sync), undo and redo, and the
  // suggestion commands themselves (skip) pass through.
  dispatchTransaction({ transaction, next }) {
    const state = this.editor.state;
    const ySync = (transaction.getMeta("y-sync$") ?? {}) as {
      isChangeOrigin?: boolean;
      isUndoRedoOperation?: boolean;
    };
    const skip = "skip" in (transaction.getMeta(suggestChangesKey) ?? {});
    const suggest =
      transaction.docChanged &&
      isSuggestChangesEnabled(state) &&
      !transaction.getMeta("history$") &&
      !ySync.isChangeOrigin &&
      !ySync.isUndoRedoOperation &&
      !skip;
    if (!suggest) {
      next(transaction);
      return;
    }
    const personId = this.storage.personId;
    next(
      transformToSuggestionTransaction(transaction, state, () =>
        makeSuggestionId(personId),
      ),
    );
  },

  addCommands() {
    return {
      setSuggesting:
        (enabled, personId) =>
        ({ tr, dispatch }) => {
          if (personId !== undefined) this.storage.personId = personId;
          dispatch?.(tr.setMeta(suggestChangesKey, { enabled }));
          return true;
        },
      acceptSuggestion:
        (id) =>
        ({ tr, dispatch }) =>
          intoTr(applySuggestion(id), tr, dispatch),
      rejectSuggestion:
        (id) =>
        ({ tr, dispatch }) =>
          intoTr(revertSuggestion(id), tr, dispatch),
      acceptAllSuggestions:
        () =>
        ({ tr, dispatch }) =>
          intoTr(applySuggestions, tr, dispatch),
      rejectAllSuggestions:
        () =>
        ({ tr, dispatch }) =>
          intoTr(revertSuggestions, tr, dispatch),
    };
  },
});

/**
 * Runs a ProseMirror command of the suggestion engine inside a Tiptap
 * command: its steps go onto Tiptap's transaction, which Tiptap then
 * dispatches. (Tiptap hands commands a `dispatch` that does nothing; a
 * command that dispatched its own transaction changed nothing.)
 *
 * The engine gets a plain state made from the transaction's document: the
 * state Tiptap passes is tied to that same transaction (its `tr` IS it), so
 * the engine wrote into it while reading it, and copying its steps back
 * onto it never ended.
 */
export function intoTr(
  command: (
    state: EditorState,
    dispatch?: (tr: Transaction) => void,
  ) => boolean,
  tr: Transaction,
  dispatch: unknown,
): boolean {
  const plain = EditorStateClass.create({
    doc: tr.doc,
    selection: tr.selection,
  });
  if (!dispatch) return command(plain);
  let made: Transaction | null = null;
  const ok = command(plain, (t) => {
    made = t;
  });
  const steps = (made as Transaction | null)?.steps ?? [];
  if (!ok || steps.length === 0) return ok;
  for (const step of steps) tr.step(step);
  tr.setMeta(suggestChangesKey, { skip: true });
  return true;
}

export interface SuggestionSummary {
  id: string | number;
  authorId: string | null;
  createdAt: number | null;
  /** Text added, text deleted (each possibly empty). */
  inserted: string;
  deleted: string;
  /** Position of its first mark, to scroll to it. */
  from: number;
}

/** Every suggestion in a document, in reading order, one entry per id. */
export function listSuggestions(
  doc: PMNode,
  schema: Schema,
): SuggestionSummary[] {
  const ins = schema.marks.insertion;
  const del = schema.marks.deletion;
  const mod = schema.marks.modification;
  const byId = new Map<string | number, SuggestionSummary>();
  doc.descendants((node, pos) => {
    for (const mark of node.marks) {
      if (mark.type !== ins && mark.type !== del && mark.type !== mod) continue;
      const id = mark.attrs.id as string | number;
      let entry = byId.get(id);
      if (!entry) {
        entry = {
          id,
          ...parseSuggestionId(id),
          inserted: "",
          deleted: "",
          from: pos,
        };
        byId.set(id, entry);
      }
      // A whole block suggested: its text, on its own line.
      const text = node.isText
        ? (node.text ?? "")
        : node.isBlock
          ? `${node.textContent}\n`
          : "";
      if (mark.type === ins) entry.inserted += text;
      if (mark.type === del) entry.deleted += text;
    }
    return true;
  });
  const zw = /\u200B/g;
  return [...byId.values()].map((e) => ({
    ...e,
    inserted: e.inserted.replace(zw, ""),
    deleted: e.deleted.replace(zw, ""),
  }));
}
