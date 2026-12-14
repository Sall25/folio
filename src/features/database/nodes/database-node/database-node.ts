import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import type { DatabaseView, ID } from "src/types";
import { Plugin } from "@tiptap/pm/state";
import { DatabaseNodeViewLazy } from "./database-node-view-lazy";
import { DatabaseRecordNodeViewLazy } from "../database-record-node-view/database-record-node-view-lazy";
import { DatabaseCellNodeViewLazy } from "./database-cell-node-view-lazy";
import FormQuestionNodeView from "../database-form-question-node/form-question-node-view";
import {
  createDatabaseStorage,
  type DatabaseStorage,
} from "../../utils/database-bridge";
import { makeDefaultView } from "../../utils";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    database: {
      insertDatabaseWithSource: (sourceId: ID, pageId?: ID) => ReturnType;
      /** A new inline database showing one view of `type` (table by default). */
      insertDatabaseNode: (type?: DatabaseView["type"]) => ReturnType;
    };
  }
}

export const DatabaseNode = Node.create<unknown, DatabaseStorage>({
  name: "database",
  group: "block",
  content: "(databaseRecord | formQuestion)*",
  selectable: false,
  draggable: true,
  isolating: true,

  addStorage() {
    // The bridge storage lives here so all database/record/cell NodeViews can
    // reach it via editor.storage.databaseBridge.
    return createDatabaseStorage();
  },

  addAttributes() {
    return {
      id: { default: null },
      sourceId: { default: null },
      title: { default: "Untitled" },
      views: { default: [] },
      activeViewId: { default: null },
      icon: { default: null },
      cover: { default: null },
      templateId: { default: null },
      hideTitle: { default: null },
      pageId: { default: null },
      properties: { default: [] },
      locked: { default: false },
      isLinked: { default: false },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="database"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "database" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DatabaseNodeViewLazy);
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            mousedown: (_view, event) => {
              const target = event.target as HTMLElement;
              // TEMP: plugin disabled for diagnosis — always pass clicks
              // through so we can tell whether THIS plugin is what blocks cell
              // editing. If cells become editable now, the swallow logic below
              // (restored after) is the culprit.
              void target;
              return false;
            },
          },
        },
      }),
    ];
  },

  addCommands() {
    return {
      insertDatabaseWithSource:
        (sourceId: ID, pageId?: ID) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              id: crypto.randomUUID(),
              sourceId,
              title: "Untitled",
              views: [
                {
                  id: crypto.randomUUID(),
                  name: "Table",
                  type: "table",
                  filters: [],
                  sorts: [],
                  hiddenProperties: [],
                  propertyOrder: [],
                },
              ],
              activeViewId: null,
              pageId: pageId ?? null,
              locked: false,
              isLinked: true,
            },
          }),
      insertDatabaseNode:
        (type = "table") =>
        ({ commands }) =>
          commands.insertContent({
            type: "database",
            attrs: {
              id: crypto.randomUUID(),
              sourceId: null,
              pageId: null,
              title: "",
              views: [
                makeDefaultView(
                  type,
                  type.charAt(0).toUpperCase() + type.slice(1),
                ),
              ],
              activeViewId: null,
              locked: false,
            },
          }),
    };
  },
});

export const DatabaseRecordNode = Node.create({
  name: "databaseRecord",
  content: "databaseCell*",
  isolating: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      recordId: { default: null },
      sourceId: { default: null },
      databaseId: { default: null },
      hideHandle: { default: false },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="database-record"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "database-record" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DatabaseRecordNodeViewLazy);
  },
});

export const DatabaseCellNode = Node.create({
  name: "databaseCell",
  content: "inline*",
  isolating: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      recordId: { default: null },
      propertyId: { default: null },
      databaseId: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="database-cell"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "database-cell" }),
      0,
    ];
  },

  addKeyboardShortcuts() {
    return {
      // Enter while editing inside a cell → commit and mark this cell active
      // (ring + dot), Notion-style. Uses the active-cell DECORATION, not a
      // NodeSelection, so it doesn't fight the editor's selection/focus.
      Enter: ({ editor }) => {
        const { $from } = editor.state.selection;
        for (let depth = $from.depth; depth > 0; depth--) {
          if ($from.node(depth).type.name === "databaseCell") {
            const pos = $from.before(depth);
            return editor.commands.setActiveCell(pos);
          }
        }
        return false; // not in a cell → normal Enter
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(DatabaseCellNodeViewLazy);
  },
});

// A question of a form view. Its card is drawn by the form builder, into the
// element this node's view offers (database-form-question-node).
export const FormQuestionNode = Node.create({
  name: "formQuestion",
  group: "formQuestion",
  atom: true,
  isolating: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      /** The form view it belongs to (a database can have several). */
      viewId: { default: null },
      /** The property the question asks. */
      questionId: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="form-question"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "form-question" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FormQuestionNodeView);
  },
});

export const DatabaseNodes = [
  DatabaseNode,
  DatabaseRecordNode,
  DatabaseCellNode,
  FormQuestionNode,
];
