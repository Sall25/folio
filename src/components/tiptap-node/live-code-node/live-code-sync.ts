import {
  Annotation,
  EditorSelection,
  Facet,
  type Extension,
} from "@codemirror/state";
import { keymap } from "@codemirror/view";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type PluginValue,
  type ViewUpdate,
} from "@codemirror/view";
import * as Y from "yjs";
import type { Awareness } from "y-protocols/awareness";

// A file's CodeMirror editor, bound to its shared text.
//
// Two people typing in the same file merge character by character, each
// sees where the other is, and undo undoes your own typing rather than
// your neighbour's. The binding is about eighty lines of arithmetic in
// two directions, and it is here rather than in a dependency because the
// dependency is one package whose name ends in an extension, which some
// installs resolve and some do not — a day lost to that is a day too
// many for eighty lines.
//
// The two directions:
//
//   the shared text changed  → its delta, as changes to the document
//   the document changed     → those changes, as edits to the shared text
//
// Each direction marks its own transactions so that the other ignores
// them, or the two would answer each other forever.

/** One step of a shared text's delta. */
export interface TextDeltaOp {
  insert?: string | object;
  delete?: number;
  retain?: number;
}

/** One change to the document, in the document's own positions. */
export interface TextChange {
  from: number;
  to: number;
  insert: string;
}

/** One edit to the shared text, in the shared text's positions. */
export interface TextEdit {
  at: number;
  remove: number;
  insert: string;
}

/**
 * A delta, as changes.
 *
 * Every position is in the document as it stands before any of them are
 * applied — which is what CodeMirror expects of a change set, and why an
 * insert does not move the mark along while a delete does.
 */
export function changesFromDelta(delta: readonly TextDeltaOp[]): TextChange[] {
  const changes: TextChange[] = [];
  let pos = 0;
  for (const d of delta) {
    if (typeof d.insert === "string") {
      changes.push({ from: pos, to: pos, insert: d.insert });
    } else if (d.delete != null) {
      changes.push({ from: pos, to: pos + d.delete, insert: "" });
      pos += d.delete;
    } else if (d.retain != null) {
      pos += d.retain;
    }
  }
  return changes;
}

/**
 * Changes, as edits.
 *
 * The other way about: a shared text is edited one operation at a time
 * and each one moves everything after it, so every edit after the first
 * is offset by what the ones before it added or took away.
 */
export function editsFromChanges(changes: readonly TextChange[]): TextEdit[] {
  const edits: TextEdit[] = [];
  let adj = 0;
  for (const c of changes) {
    const removed = c.to - c.from;
    edits.push({ at: c.from + adj, remove: removed, insert: c.insert });
    adj += c.insert.length - removed;
  }
  return edits;
}

/** Where somebody else is, as they publish it. */
export interface SharedCaret {
  /** Which file: a caret in another one is not drawn in this editor. */
  key: string;
  anchor: unknown;
  head: unknown;
}

/** What the page already knows about everyone (CollaborationCaret's). */
interface AwarenessUser {
  name?: string;
  color?: string;
}

/** The awareness field the carets travel in. */
const CARET_FIELD = "liveCodeCaret";

interface SyncConfig {
  ytext: Y.Text;
  awareness: Awareness | null;
  key: string;
}

const syncFacet = Facet.define<SyncConfig, SyncConfig>({
  combine: (inputs) => inputs[inputs.length - 1],
});

/** Marks the changes that came from the shared text, not from typing. */
const fromShared = Annotation.define<SyncConfig>();
/** Nothing changed but somebody moved: redraw the carets. */
const peersMoved = Annotation.define<null>();

class SyncPlugin implements PluginValue {
  private conf: SyncConfig;
  private observer: (event: Y.YTextEvent, tr: Y.Transaction) => void;

  constructor(view: EditorView) {
    this.conf = view.state.facet(syncFacet);
    this.observer = (event, tr) => {
      if (tr.origin === this.conf) return;
      const changes = changesFromDelta(event.delta as TextDeltaOp[]);
      if (changes.length)
        view.dispatch({ changes, annotations: [fromShared.of(this.conf)] });
    };
    this.conf.ytext.observe(this.observer);
  }

  update(update: ViewUpdate) {
    if (!update.docChanged) return;
    // Our own work coming back around.
    if (update.transactions.some((t) => t.annotation(fromShared) === this.conf))
      return;
    const { ytext } = this.conf;
    const changes: TextChange[] = [];
    update.changes.iterChanges((fromA, toA, _fromB, _toB, insert) => {
      changes.push({
        from: fromA,
        to: toA,
        insert: insert.sliceString(0, insert.length, "\n"),
      });
    });
    const edits = editsFromChanges(changes);
    ytext.doc?.transact(() => {
      for (const e of edits) {
        if (e.remove) ytext.delete(e.at, e.remove);
        if (e.insert) ytext.insert(e.at, e.insert);
      }
    }, this.conf);
  }

  destroy() {
    this.conf.ytext.unobserve(this.observer);
  }
}

const sync = ViewPlugin.fromClass(SyncPlugin);

/** Somebody else's cursor, with their name on it. */
class CaretWidget extends WidgetType {
  private name: string;
  private color: string;

  constructor(name: string, color: string) {
    super();
    this.name = name;
    this.color = color;
  }

  eq(other: CaretWidget) {
    return other.name === this.name && other.color === this.color;
  }

  toDOM() {
    const caret = document.createElement("span");
    caret.className = "cm-lc-caret";
    caret.style.borderLeftColor = this.color;
    caret.setAttribute("title", this.name);
    const tag = document.createElement("span");
    tag.className = "cm-lc-caret__name";
    tag.style.backgroundColor = this.color;
    tag.textContent = this.name;
    caret.appendChild(tag);
    return caret;
  }

  ignoreEvent() {
    return false;
  }
}

/** A position everyone agrees on, even after the text has changed. */
function held(ytext: Y.Text, pos: number, assoc: number): unknown {
  return Y.relativePositionToJSON(
    Y.createRelativePositionFromTypeIndex(ytext, pos, assoc),
  );
}

/** And back again, or nothing if it no longer points anywhere here. */
function found(ytext: Y.Text, json: unknown): number | null {
  if (!json || !ytext.doc) return null;
  try {
    const abs = Y.createAbsolutePositionFromRelativePosition(
      Y.createRelativePositionFromJSON(json),
      ytext.doc,
    );
    if (!abs || abs.type !== ytext) return null;
    return Math.min(abs.index, ytext.length);
  } catch {
    // A position from another document, or from a file since renamed.
    return null;
  }
}

class CaretPlugin implements PluginValue {
  decorations: DecorationSet = Decoration.none;
  private conf: SyncConfig;
  private view: EditorView;
  private listener: () => void;

  constructor(view: EditorView) {
    this.view = view;
    this.conf = view.state.facet(syncFacet);
    this.listener = () =>
      view.dispatch({ annotations: [peersMoved.of(null)] });
    this.conf.awareness?.on("change", this.listener);
    this.decorations = this.read();
  }

  update(update: ViewUpdate) {
    const moved = update.transactions.some(
      (t) => t.annotation(peersMoved) !== undefined,
    );
    if (update.docChanged || update.selectionSet || moved)
      this.decorations = this.read();
    // Where we are, for everyone else — only while this editor has the
    // cursor, so that two code blocks on one page do not each claim it.
    if (!update.selectionSet && !update.focusChanged) return;
    this.publish(update.view.hasFocus);
  }

  private publish(focused: boolean) {
    const { awareness, ytext, key } = this.conf;
    if (!awareness) return;
    if (!focused) {
      if (awareness.getLocalState()?.[CARET_FIELD])
        awareness.setLocalStateField(CARET_FIELD, null);
      return;
    }
    const range = this.view.state.selection.main;
    awareness.setLocalStateField(CARET_FIELD, {
      key,
      anchor: held(ytext, range.anchor, range.assoc),
      head: held(ytext, range.head, range.assoc),
    } satisfies SharedCaret);
  }

  private read(): DecorationSet {
    const { awareness, ytext, key } = this.conf;
    if (!awareness) return Decoration.none;
    const decorations: { from: number; to: number; value: Decoration }[] = [];
    const length = this.view.state.doc.length;

    awareness.getStates().forEach((state, clientId) => {
      if (clientId === awareness.clientID) return;
      const caret = (state as Record<string, unknown>)[CARET_FIELD] as
        | SharedCaret
        | null
        | undefined;
      if (!caret || caret.key !== key) return;
      const anchor = found(ytext, caret.anchor);
      const head = found(ytext, caret.head);
      if (anchor == null || head == null) return;
      if (anchor > length || head > length) return;

      const user = (state as { user?: AwarenessUser }).user;
      const name = user?.name || "Anonymous";
      const color = user?.color || "#999999";
      const range = EditorSelection.range(anchor, head);

      if (!range.empty)
        decorations.push({
          from: range.from,
          to: range.to,
          value: Decoration.mark({
            class: "cm-lc-selection",
            attributes: { style: `background-color: ${color}33` },
          }),
        });
      decorations.push({
        from: head,
        to: head,
        value: Decoration.widget({
          widget: new CaretWidget(name, color),
          side: 1,
        }),
      });
    });

    return Decoration.set(
      decorations.map((d) => d.value.range(d.from, d.to)),
      true,
    );
  }

  destroy() {
    this.conf.awareness?.off("change", this.listener);
    if (this.conf.awareness?.getLocalState()?.[CARET_FIELD])
      this.conf.awareness.setLocalStateField(CARET_FIELD, null);
  }
}

const carets = ViewPlugin.fromClass(CaretPlugin, {
  decorations: (plugin) => plugin.decorations,
});

const caretTheme = EditorView.theme({
  ".cm-lc-caret": {
    position: "relative",
    borderLeft: "2px solid",
    marginLeft: "-1px",
    marginRight: "-1px",
    pointerEvents: "none",
  },
  ".cm-lc-caret__name": {
    position: "absolute",
    left: "-2px",
    top: "-1.25em",
    maxWidth: "12em",
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
    fontSize: "10px",
    lineHeight: "1.3",
    padding: "0 3px",
    borderRadius: "2px",
    color: "#fff",
    opacity: "0",
    transition: "opacity 120ms ease",
  },
  ".cm-lc-caret:hover .cm-lc-caret__name": { opacity: "1" },
});

/**
 * Binds one file's editor to its shared text.
 *
 * `key` says which file this is, so that a cursor published from another
 * one is not drawn here. Undo is the shared text's own, scoped to what
 * this editor wrote: Mod-z takes back your last keystrokes and leaves
 * everyone else's alone.
 */
export function liveCodeSync(
  ytext: Y.Text,
  awareness: Awareness | null,
  key: string,
): Extension[] {
  const conf: SyncConfig = { ytext, awareness, key };
  const undoManager = new Y.UndoManager(ytext, { trackedOrigins: new Set([conf]) });
  return [
    syncFacet.of(conf),
    sync,
    carets,
    caretTheme,
    keymap.of([
      {
        key: "Mod-z",
        run: () => {
          undoManager.undo();
          return true;
        },
        preventDefault: true,
      },
      {
        key: "Mod-y",
        mac: "Mod-Shift-z",
        run: () => {
          undoManager.redo();
          return true;
        },
        preventDefault: true,
      },
      {
        key: "Mod-Shift-z",
        run: () => {
          undoManager.redo();
          return true;
        },
        preventDefault: true,
      },
    ]),
  ];
}
