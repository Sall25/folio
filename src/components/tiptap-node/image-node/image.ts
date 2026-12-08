/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ResizableNodeViewDirection } from "@tiptap/core";
import {
  mergeAttributes,
  Node,
  nodeInputRule,
  //  ResizableNodeView,
} from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { ImageView } from "./image-view";
import { NodeSelection } from "@tiptap/pm/state";
import { requestImagePanel } from "./image-panels";

export interface ImageOptions {
  /**
   * Controls if the image node should be inline or not.
   * @default false
   * @example true
   */
  inline: boolean;

  /**
   * Controls if base64 images are allowed. Enable this if you want to allow
   * base64 image urls in the `src` attribute.
   * @default false
   * @example true
   */
  allowBase64: boolean;

  /**
   * HTML attributes to add to the image element.
   * @default {}
   * @example { class: 'foo' }
   */
  HTMLAttributes: Record<string, any>;

  /**
   * Controls if the image should be resizable and how the resize is configured.
   * @default false
   * @example { directions: { top: true, right: true, bottom: true, left: true, topLeft: true, topRight: true, bottomLeft: true, bottomRight: true }, minWidth: 100, minHeight: 100 }
   */
  resize:
    | {
        enabled: boolean;
        directions?: ResizableNodeViewDirection[];
        minWidth?: number;
        minHeight?: number;
        alwaysPreserveAspectRatio?: boolean;
      }
    | false;
}

export interface SetImageOptions {
  src: string;
  alt?: string;
  title?: string;
  width?: number;
  height?: number;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    imageNode: {
      /**
       * Add an image
       * @param options The image attributes
       * @example
       * editor
       *   .commands
       *   .setImage({ src: 'https://tiptap.dev/logo.png', alt: 'tiptap', title: 'tiptap logo' })
       */
      setImage: (options: SetImageOptions) => ReturnType;
      toggleImageCaption: () => ReturnType;
      focusImageCaption: () => ReturnType;
      replaceImage: () => ReturnType;
    };
  }
}

/**
 * Matches an image to a ![image](src "title") on input.
 */
export const inputRegex =
  /(?:^|\s)(!\[(.+|:?)]\((\S+)(?:(?:\s+)["'](\S+)["'])?\))$/;

/**
 * This extension allows you to insert images.
 * @see https://www.tiptap.dev/api/nodes/image
 */
export const Image = Node.create<ImageOptions>({
  name: "image",

  addOptions() {
    return {
      inline: false,
      allowBase64: false,
      HTMLAttributes: {},
      resize: false,
    };
  },

  content: "block*",

  inline() {
    return this.options.inline;
  },

  group() {
    return this.options.inline ? "inline" : "block";
  },

  draggable: true,

  addAttributes() {
    return {
      src: {
        default: null,
      },
      alt: {
        default: null,
      },
      title: {
        default: null,
      },
      width: {
        default: null,
      },
      height: {
        default: null,
      },
      align: {
        default: "left",
      },
      // Where a click on the image goes: a page's id, or a web address.
      link: {
        default: null,
        // Read back from a link around the image (pasted or imported HTML).
        parseHTML: (el) => el.closest("a")?.getAttribute("href") ?? null,
        rendered: false,
      },
      widthPreset: {
        default: null,
      },
      showCaption: {
        default: false,
      },
      caption: {
        default: "",
      },
      // The image's real size, saved on its first load so later loads can
      // reserve the right box before the bytes arrive. Not written to HTML.
      naturalWidth: {
        default: null,
        rendered: false,
      },
      naturalHeight: {
        default: null,
        rendered: false,
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: this.options.allowBase64
          ? "img[src]"
          : 'img[src]:not([src^="data:"])',
      },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    const img = [
      "img",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
    ] as const;
    const link = node.attrs.link as string | null;
    return link ? ["a", { href: link }, img] : img;
  },

  parseMarkdown: (token, helpers) => {
    return helpers.createNode("image", {
      src: token.href,
      title: token.title,
      alt: token.text,
    });
  },

  renderMarkdown: (node) => {
    const src = node.attrs?.src ?? "";
    const alt = node.attrs?.alt ?? "";
    const title = node.attrs?.title ?? "";
    const link = node.attrs?.link as string | null | undefined;

    const image = title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`;
    return link ? `[${image}](${link})` : image;
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },

  addKeyboardShortcuts() {
    return {
      // Ctrl/Cmd+K on a selected image: where it links to.
      "Mod-k": ({ editor }) => {
        const { selection } = editor.state;
        if (
          !(selection instanceof NodeSelection) ||
          selection.node.type.name !== this.name
        )
          return false;
        requestImagePanel("link");
        return true;
      },
    };
  },

  addCommands() {
    return {
      setImage:
        (options) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: options,
          });
        },
      replaceImage:
        () =>
        ({ state, commands }) => {
          const { selection } = state;
          if (!(selection instanceof NodeSelection)) return false;
          const node = selection.node;
          if (node.type.name !== "image") return false;

          const pos = selection.from;

          return commands.insertContentAt(
            { from: pos, to: pos + node.nodeSize },
            {
              type: "imageUpload",
              attrs: {
                accept: "image/*",
                limit: 1,
                maxSize: 0,
                // A plain copy: node.attrs has no prototype, which Yjs can't store.
                _replaceAttrs: { ...node.attrs },
              },
            },
          );
        },
      toggleImageCaption:
        () =>
        ({ commands, state }) => {
          const { selection } = state;
          const node = selection.$anchor.nodeAfter ?? selection.$anchor.parent;
          if (node?.type.name !== this.name) return false;
          const showCaption = node.attrs.showCaption ?? false;
          return commands.updateAttributes(this.name, {
            showCaption: !showCaption,
          });
        },
      focusImageCaption:
        () =>
        ({ state, view, dispatch }) => {
          const { selection } = state;

          // NodeSelection gives us the node directly
          const isNodeSelection = "node" in selection;
          const node = isNodeSelection
            ? (selection as NodeSelection).node
            : null;

          if (!node || node.type.name !== "image") return false;

          const pos = selection.$anchor.pos;

          if (!node.attrs.showCaption) {
            if (dispatch) {
              dispatch(
                state.tr.setNodeMarkup(pos, undefined, {
                  ...node.attrs,
                  showCaption: true,
                }),
              );
            }
          }

          requestAnimationFrame(() => {
            const nodeDOM = view.nodeDOM(pos) as HTMLElement | null;
            const caption = nodeDOM?.querySelector<HTMLElement>(
              "[data-image-caption]",
            );
            caption?.focus();
          });

          return true;
        },
    };
  },

  addInputRules() {
    return [
      nodeInputRule({
        find: inputRegex,
        type: this.type,
        getAttributes: (match) => {
          const [, , alt, src, title] = match;

          return { src, alt, title };
        },
      }),
    ];
  },
});
