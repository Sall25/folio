import type { SuggestionProps } from "@tiptap/suggestion";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardGroupLabel } from "src/components/tiptap-ui-primitive/card";
import { Separator } from "src/components/tiptap-ui-primitive/separator";
import { Button, ButtonGroup } from "src/components/tiptap-ui-primitive/button";

import "./slash-command-list.scss";
import { useMenuNavigation } from "src/hooks/use-menu-navigation";
import type { SlashCommand as SlashItem } from "./slash-commands";
import { SlashPreviewCard } from "./slash-preview-card";
import { slashPreviewFor } from "./slash-previews";

// The preview card appears this long after the pointer settles on a row.
const PREVIEW_DELAY = 120;

// The Markdown you could have typed instead, shown at the end of the row.
const MARKDOWN_HINTS: Record<string, string> = {
  h1: "#",
  h2: "##",
  h3: "###",
  bulletList: "-",
  orderedList: "1.",
  taskList: "[]",
  quote: '"',
  codeBlock: "```",
  separator: "---",
};

type Props = SuggestionProps<SlashItem> & {
  selectedIndex?: number;
  onClickItem?: (item: SlashItem) => void;
  onClose?: () => void;
};

export default function SlashList(props: Props) {
  const { items = [], onClickItem, onClose } = props;
  const { t } = useTranslation();
  const isSelectable = (item: SlashItem) => item.type === "command";

  const selectableItems = useMemo(() => items.filter(isSelectable), [items]);

  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  // containerRef → the Card (what useMenuNavigation expects).
  // scrollRef → the inner scrolling region (used for auto-scroll math).
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const { selectedIndex } = useMenuNavigation({
    editor: props.editor,
    items: selectableItems,
    containerRef,
    orientation: "vertical",
    autoSelectFirstItem: true,
    // Enter runs the item like a click. ("Page" used to also create a
    // second page here, insert a second link and open it: its own command
    // in slash-commands.ts already creates the page and inserts the link.)
    onSelect: (item) => {
      onClickItem?.(item);
    },
    onClose() {
      onClose?.();
    },
  });

  const selectedItem = useMemo(
    () => selectableItems[selectedIndex ?? 0],
    [selectableItems, selectedIndex],
  );

  const selectedFullIndex = useMemo(
    () => items.findIndex((item) => item.id === selectedItem?.id),
    [items, selectedItem],
  );

  const [menuVisible, setMenuVisible] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setMenuVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const el = itemRefs.current[selectedFullIndex ?? 0];
    if (!el) return;
    el.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
  }, [selectedFullIndex]);

  useEffect(() => {
    const el = itemRefs.current[selectedFullIndex];
    const container = scrollRef.current;
    if (!el || !container) return;

    const elTop = el.offsetTop;
    const elBottom = elTop + el.offsetHeight;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;

    if (elTop < viewTop) {
      container.scrollTo({ top: elTop, behavior: "smooth" });
    } else if (elBottom > viewBottom) {
      container.scrollTo({
        top: elBottom - container.clientHeight,
        behavior: "smooth",
      });
    }
  }, [selectedIndex, selectedFullIndex]);

  // ── Preview card ────────────────────────────────────────────────────────
  // For the row under the pointer, else the one chosen with the keyboard.
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [scrollTick, setScrollTick] = useState(0);
  const targetId = hoveredId ?? selectedItem?.id ?? null;

  // The keyboard takes over from the pointer.
  const [prevSelected, setPrevSelected] = useState(selectedFullIndex);
  if (prevSelected !== selectedFullIndex) {
    setPrevSelected(selectedFullIndex);
    setHoveredId(null);
  }

  useEffect(() => {
    const id = window.setTimeout(() => setPreviewId(targetId), PREVIEW_DELAY);
    return () => window.clearTimeout(id);
  }, [targetId]);

  const previewIndex = items.findIndex((i) => i.id === previewId);
  const previewItem = previewIndex >= 0 ? items[previewIndex] : null;
  const previewArt = previewItem ? slashPreviewFor(previewItem.id, t) : null;

  if (items.length === 0) return null;

  return (
    <Card
      ref={containerRef}
      tabIndex={0}
      className="slash-menu"
      role="listbox"
      aria-label={t("slash.commandsAria")}
      data-slash-menu-open={menuVisible}
    >
      <div
        className="slash-menu__scroll"
        ref={scrollRef}
        onScroll={() => setScrollTick((n) => n + 1)}
        onMouseLeave={() => setHoveredId(null)}
      >
        {items.map((item, i) => {
          const selectable = isSelectable(item);
          const isActive = selectedFullIndex === i;
          const Icon = item.icon;
          const isColor = !!(item.highlightColor || item.textColor);
          const highlighted =
            item.isActive?.(props.editor) || selectedFullIndex === i;

          return (
            <ButtonGroup
              style={{ minWidth: "200px", width: "100%" }}
              orientation="vertical"
              key={item.id}
              ref={(node) => {
                if (selectable) itemRefs.current[i] = node;
              }}
              role={selectable ? "option" : undefined}
              aria-selected={selectable ? isActive : undefined}
              onMouseEnter={() => {
                if (selectable) setHoveredId(item.id);
              }}
              onMouseDown={(e) => {
                if (!selectable) return;
                e.preventDefault();
                onClickItem?.(item);
              }}
            >
              {item.type === "title" && (
                <CardGroupLabel className="slash-title">
                  {item.title}
                </CardGroupLabel>
              )}

              {item.type === "separator" && (
                <Separator orientation="horizontal" />
              )}

              {item.type === "command" && (
                <Button
                  role="menuitem"
                  variant="ghost"
                  // data-highlighted={highlighted}
                  data-active-state={highlighted ? "on" : "off"}
                  className="slash-item"
                >
                  <span
                    className={`slash-item__icon${
                      isColor ? " slash-item__icon--bare" : ""
                    }`}
                  >
                    {item.highlightColor ? (
                      <span
                        className="slash-color-swatch"
                        style={{ backgroundColor: item.highlightColor }}
                      />
                    ) : item.textColor ? (
                      <span
                        className="slash-text-swatch"
                        style={{ color: item.textColor }}
                      >
                        A
                      </span>
                    ) : (
                      Icon && <Icon className="tiptap-button-icon" />
                    )}
                  </span>

                  <span className="slash-item__text">
                    <span className="slash-item__title">{item.title}</span>
                    {item.description && (
                      <span className="slash-item__desc">
                        {item.description}
                      </span>
                    )}
                  </span>
                  {MARKDOWN_HINTS[item.id] && (
                    <span className="slash-item__hint">
                      {MARKDOWN_HINTS[item.id]}
                    </span>
                  )}
                </Button>
              )}
            </ButtonGroup>
          );
        })}
      </div>
      {previewItem && (previewArt || previewItem.description) && (
        <SlashPreviewCard
          getAnchor={() => itemRefs.current[previewIndex]}
          getMenu={() => containerRef.current}
          art={previewArt}
          description={previewItem.description}
          tick={scrollTick}
        />
      )}
    </Card>
  );
}
