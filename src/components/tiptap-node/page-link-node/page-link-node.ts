import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { PageLinkNodeView } from "./page-link-node-view.js";
import type { Page } from "src/types/types.js";
import type { ID } from "src/types/types.js";

interface PageLinkOptions {
  onNavigate: (pageId: ID) => void;
}

interface PageLinkStorage {
  pages: Page[];
}

declare module "@tiptap/core" {
  interface Options {
    pageLink: PageLinkOptions;
  }
}

declare module "@tiptap/core" {
  interface Storage {
    pageLink: PageLinkStorage;
  }
}

export const PageLinkNode = Node.create<PageLinkOptions, PageLinkStorage>({
  name: "pageLink",
  group: "block",
  atom: false,
  selectable: true,
  draggable: true,
  content: "inline*",
  addOptions() {
    return {
      onNavigate() {},
    };
  },
  addStorage() {
    return {
      pages: [],
    };
  },
  addAttributes() {
    return {
      pageId: {
        default: null,
      },
      parentId: {
        default: null,
      },
      title: {
        default: null,
      },
      nodeId: { default: null },
      showIcon: { default: true },
      // This link's own name and icon, in place of its page's (null: follow
      // the page). The page itself is never renamed by them.
      alias: { default: null },
      aliasIcon: {
        default: null,
        parseHTML: (el: HTMLElement) => {
          try {
            return JSON.parse(el.getAttribute("data-alias-icon") ?? "null");
          } catch {
            return null;
          }
        },
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.aliasIcon
            ? { "data-alias-icon": JSON.stringify(attrs.aliasIcon) }
            : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="page-link"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "page-link" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageLinkNodeView);
  },
});
