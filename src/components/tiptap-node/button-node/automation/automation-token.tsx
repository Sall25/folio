import { forwardRef, useImperativeHandle, useState } from "react";
import { Mention } from "@tiptap/extension-mention";
import { ReactRenderer } from "@tiptap/react";
import {
  type SuggestionKeyDownProps,
  type SuggestionOptions,
  type SuggestionProps,
} from "@tiptap/suggestion";
import { computePosition, flip, shift } from "@floating-ui/dom";
import i18n from "src/i18n/config";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardItemGroup } from "src/components/tiptap-ui-primitive/card";
import { DATE_KINDS, type DynamicKind } from "./tokens";

// "@" in an "Insert blocks" step: today's date, tomorrow's…, or the person
// who clicked. Each is a chip in the step; the click turns it into a real
// date or person mention (tokens.ts). Not the page editor's "@" menu: that
// one lists the workspace and needs the app around it.

const KINDS: DynamicKind[] = [...DATE_KINDS, "clicker"];
const nameOf = (kind: DynamicKind) => i18n.t(`automation.dynamic.${kind}`);

type Item = { id: DynamicKind; label: string };

interface ListRef {
  onKeyDown: (props: SuggestionKeyDownProps) => boolean;
}

const TokenList = forwardRef<ListRef, SuggestionProps<Item>>(
  ({ items, command }, ref) => {
    const [selected, setSelected] = useState(0);
    // A new list starts from its first item (reset while rendering, not in
    // an effect, so there is no second render pass).
    const [seen, setSeen] = useState(items);
    if (seen !== items) {
      setSeen(items);
      setSelected(0);
    }
    useImperativeHandle(ref, () => ({
      onKeyDown: ({ event }) => {
        if (!items.length) return false;
        if (event.key === "ArrowDown") {
          setSelected((s) => (s + 1) % items.length);
          return true;
        }
        if (event.key === "ArrowUp") {
          setSelected((s) => (s + items.length - 1) % items.length);
          return true;
        }
        if (event.key === "Enter") {
          command(items[selected]);
          return true;
        }
        return false;
      },
    }));
    if (!items.length) return null;
    return (
      <Card className="button-steps__menu button-steps__tokens">
        <CardItemGroup>
          {items.map((item, i) => (
            <Button
              key={item.id}
              variant="ghost"
              data-active={i === selected || undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => command(item)}
            >
              <span className="tiptap-button-text">{item.label}</span>
            </Button>
          ))}
        </CardItemGroup>
      </Card>
    );
  },
);
TokenList.displayName = "TokenList";

const suggestion: Omit<SuggestionOptions<Item>, "editor"> = {
  char: "@",
  allowSpaces: false,
  items: ({ query }) => {
    const q = query.trim().toLowerCase();
    return KINDS.map((id) => ({ id, label: nameOf(id) })).filter((item) =>
      item.label.toLowerCase().includes(q),
    );
  },
  command: ({ editor, range, props }) => {
    editor
      .chain()
      .focus()
      .insertContentAt(range, [
        {
          type: "automationToken",
          attrs: { id: props.id, label: props.label },
        },
        { type: "text", text: " " },
      ])
      .run();
  },
  render: () => {
    let renderer: ReactRenderer<ListRef> | null = null;
    const place = (props: SuggestionProps<Item>) => {
      const rect = props.clientRect?.();
      if (!rect || !renderer) return;
      void computePosition(
        { getBoundingClientRect: () => rect },
        renderer.element,
        {
          placement: "bottom-start",
          strategy: "fixed",
          middleware: [flip(), shift()],
        },
      ).then(({ x, y }) => {
        if (!renderer) return;
        Object.assign(renderer.element.style, {
          left: `${x}px`,
          top: `${y}px`,
        });
      });
    };
    const close = () => {
      renderer?.element.remove();
      renderer?.destroy();
      renderer = null;
    };
    return {
      onStart: (props) => {
        renderer = new ReactRenderer(TokenList, {
          props,
          editor: props.editor,
        });
        // Fixed before it is measured, or it is placed as if it sat in the
        // page's flow, far from the "@".
        Object.assign(renderer.element.style, {
          position: "fixed",
          left: "0px",
          top: "0px",
          width: "max-content",
          zIndex: "1200",
        });
        document.body.appendChild(renderer.element);
        place(props);
      },
      onUpdate: (props) => {
        renderer?.updateProps(props);
        place(props);
      },
      onKeyDown: (props) => {
        if (props.event.key === "Escape") {
          close();
          return true;
        }
        return renderer?.ref?.onKeyDown(props) ?? false;
      },
      onExit: close,
    };
  },
};

/** The chip: its kind is the node's id, and it reads in the language of the
 *  page it's on. */
export const AutomationToken = Mention.extend({
  name: "automationToken",
}).configure({
  HTMLAttributes: { class: "mention automation-token" },
  renderText: ({ node }) =>
    `@${nameOf((node.attrs.id as DynamicKind) ?? "today")}`,
  suggestion,
});
