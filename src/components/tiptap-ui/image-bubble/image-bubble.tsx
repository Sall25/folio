import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { autoUpdate } from "@floating-ui/dom";
import { useEditorState } from "@tiptap/react";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { useTranslation } from "react-i18next";

import { Card, CardItemGroup } from "src/components/tiptap-ui-primitive/card";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Separator } from "src/components/tiptap-ui-primitive/separator";
import { Input, InputGroup } from "src/components/tiptap-ui-primitive/input";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "src/components/tiptap-ui-primitive/dropdown-menu";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "src/components/tiptap-ui-primitive/popover";
import { CornerDownLeftIcon } from "src/components/tiptap-icons/corner-down-left-icon";
import { Maximize2, MoreHorizontal } from "src/components/icons";
import {
  AlignImgCenterIcon,
  AlignImgLeftIcon,
  AlignImgRightIcon,
} from "src/components/tiptap-icons";
import { ImageAlignButton } from "src/components/tiptap-ui/image-align-button/image-align-button";
import CaptionButton from "src/components/tiptap-ui/caption-button";
import { ImageDownloadButton } from "src/components/tiptap-ui/image-download-button";
import { CommentButton } from "src/features/comments/comment-button";
import { LinkPicker } from "src/components/tiptap-ui/link-picker/link-picker";
import { ColorDropdownProvider } from "src/components/tiptap-ui/color-dropdown-menu/color-dropdown-provider";
import { NodeIconPickerHost } from "src/components/tiptap-ui/node-icon-actions";
import { DragHandleMenu } from "src/components/tiptap-ui/drag-handle/drag-handle-menu/drag-handle-menu";
import { openSelectedImage } from "src/components/tiptap-ui/image-menu";
import {
  OPEN_IMAGE_PANEL_EVENT,
  type ImagePanel,
} from "src/components/tiptap-node/image-node/image-panels";
import { useOptionalActivePage } from "src/features/pages/context/active-page-context";
import "./image-bubble.scss";

// What an image shows when it is selected: a small toolbar over its top right
// corner (comment, alignment, caption, full size, download, and a "…" that
// opens the image's menu), and, under the image, the panels the menu opens —
// where it links to, and its alt text.
//
// Not a BubbleMenu: that hides when the editor loses focus, and the menu and
// the panels (which are popovers) take focus. This follows the selection
// instead, and sits on the image's own box.

// Alt text, edited in a panel under the image.
function AltTextPanel({
  editor,
  onDone,
}: {
  editor: Editor;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState<string>(
    () => editor.getAttributes("image").alt ?? "",
  );

  const save = () => {
    editor
      .chain()
      .updateAttributes("image", { alt: value.trim() || null })
      .focus()
      .run();
    onDone();
  };

  return (
    <CardItemGroup orientation="horizontal">
      <InputGroup>
        <Input
          type="text"
          placeholder={t(
            "imageMenu.altPlaceholder",
            "Describe the image for screen readers…",
          )}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            }
          }}
          autoFocus
          autoComplete="off"
          style={{ minWidth: 280 }}
        />
      </InputGroup>
      <Button
        type="button"
        variant="ghost"
        tooltip={t("imageMenu.save", "Save")}
        showTooltip
        onClick={save}
      >
        <CornerDownLeftIcon className="tiptap-button-icon" />
      </Button>
    </CardItemGroup>
  );
}

export function ImageBubble({ editor }: { editor: Editor | null }) {
  const { t } = useTranslation();
  const { activePageId } = useOptionalActivePage();
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const [panel, setPanel] = useState<ImagePanel | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [alignOpen, setAlignOpen] = useState(false);

  // The selected image, if one is: where it is, and what the panels edit.
  const image = useEditorState({
    editor,
    selector: ({ editor }) => {
      if (!editor?.isEditable) return null;
      const { selection } = editor.state;
      if (
        !(selection instanceof NodeSelection) ||
        selection.node.type.name !== "image"
      )
        return null;
      return {
        pos: selection.from,
        link: (selection.node.attrs.link as string | null) ?? null,
        align: (selection.node.attrs.align as string | null) ?? "left",
      };
    },
  });
  const selectedPos = image?.pos ?? null;

  // The image the pointer is over also shows the toolbar, so it is there
  // before a click. It lingers a moment so the pointer can cross to it.
  const [hoverPos, setHoverPos] = useState<number | null>(null);
  const toolbarHovered = useRef(false);
  useEffect(() => {
    if (!editor?.isEditable) return;
    const dom = editor.view.dom;
    let timer: number | undefined;
    const over = (e: MouseEvent) => {
      const wrapper = (e.target as HTMLElement).closest?.(
        "[data-image-wrapper]",
      );
      window.clearTimeout(timer);
      if (wrapper) {
        // Which image node owns this wrapper.
        let found: number | null = null;
        editor.state.doc.descendants((n, p) => {
          if (found !== null || n.type.name !== "image") return;
          const nodeDom = editor.view.nodeDOM(p) as HTMLElement | null;
          if (nodeDom && (nodeDom === wrapper || nodeDom.contains(wrapper)))
            found = p;
        });
        setHoverPos(found);
      } else {
        timer = window.setTimeout(() => {
          if (!toolbarHovered.current) setHoverPos(null);
        }, 250);
      }
    };
    const leave = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!toolbarHovered.current) setHoverPos(null);
      }, 250);
    };
    dom.addEventListener("mouseover", over);
    dom.addEventListener("mouseleave", leave);
    return () => {
      window.clearTimeout(timer);
      dom.removeEventListener("mouseover", over);
      dom.removeEventListener("mouseleave", leave);
    };
  }, [editor]);

  const pos = selectedPos ?? hoverPos;

  // The image's box: the toolbar sits on it and the panels hang under it.
  const wrapperRef = useRef<HTMLElement | null>(null);
  const anchorRef = useMemo(
    () => ({
      current: {
        getBoundingClientRect: () =>
          wrapperRef.current?.getBoundingClientRect() ?? new DOMRect(),
      },
    }),
    [],
  );

  useEffect(() => {
    if (!editor || pos === null || !toolbar) return;
    const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
    const wrapper = dom?.matches("[data-image-wrapper]")
      ? dom
      : (dom?.querySelector<HTMLElement>("[data-image-wrapper]") ?? null);
    wrapperRef.current = wrapper;
    if (!wrapper) return;

    const place = () => {
      const box = wrapper.getBoundingClientRect();
      const w = toolbar.offsetWidth;
      const h = toolbar.offsetHeight;
      // On the image's top right corner, kept in view while the image
      // scrolls under the top of the screen.
      const top = Math.min(
        Math.max(box.top + 8, 8),
        Math.max(box.bottom - h - 8, 8),
      );
      toolbar.style.setProperty("top", `${top}px`);
      toolbar.style.setProperty(
        "left",
        `${Math.max(box.right - w - 8, box.left + 8)}px`,
      );
      toolbar.style.setProperty(
        "visibility",
        box.bottom < 0 || box.top > window.innerHeight ? "hidden" : "visible",
      );
    };
    place();
    return autoUpdate(wrapper, toolbar, place);
  }, [editor, pos, toolbar]);

  // The panels are asked for from the menu and from Ctrl+K (image-panels.ts).
  const selected = selectedPos !== null;
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  useEffect(() => {
    const open = (e: Event) => {
      if (!selectedRef.current) return;
      setPanel((e as CustomEvent<ImagePanel>).detail);
    };
    window.addEventListener(OPEN_IMAGE_PANEL_EVENT, open);
    return () => window.removeEventListener(OPEN_IMAGE_PANEL_EVENT, open);
  }, []);

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  if (!editor || pos === null) return null;

  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.type.name !== "image") return null;
  const imageAttrs = {
    link: (node.attrs.link as string | null) ?? null,
    align: (node.attrs.align as string | null) ?? "left",
  };

  const AlignIcon =
    imageAttrs.align === "center"
      ? AlignImgCenterIcon
      : imageAttrs.align === "right"
        ? AlignImgRightIcon
        : AlignImgLeftIcon;

  return (
    <>
      {createPortal(
        <Card
          ref={setToolbar}
          className="image-toolbar"
          onMouseEnter={() => (toolbarHovered.current = true)}
          onMouseLeave={() => {
            toolbarHovered.current = false;
            if (selectedPos === null) setHoverPos(null);
          }}
          // The buttons act on the selected image: select this one first.
          onMouseDownCapture={() => {
            if (selectedPos !== pos) editor.commands.setNodeSelection(pos);
          }}
        >
          <CardItemGroup orientation="horizontal">
            {activePageId && (
              <>
                <CommentButton
                  editor={editor}
                  tooltip={t("imageMenu.comment", "Comment")}
                  showTooltip
                />
                <Separator orientation="vertical" />
              </>
            )}

            <Popover open={alignOpen} onOpenChange={setAlignOpen}>
              <PopoverAnchor asChild>
                <Button
                  type="button"
                  variant="ghost"
                  tooltip={t("alignment.label", "Alignment")}
                  showTooltip
                  onClick={() => setAlignOpen((v) => !v)}
                >
                  <AlignIcon className="tiptap-button-icon" />
                </Button>
              </PopoverAnchor>
              <PopoverContent
                side="bottom"
                align="center"
                sideOffset={6}
                onCloseAutoFocus={(e) => {
                  e.preventDefault();
                  editor.view.focus();
                }}
              >
                <Card className="image-toolbar__align">
                  <CardItemGroup orientation="horizontal">
                    {(["left", "center", "right"] as const).map((align) => (
                      <ImageAlignButton
                        key={align}
                        hideWhenUnavailable
                        editor={editor}
                        align={align}
                        tooltip={t(`alignment.${align}`)}
                        showTooltip
                        onAligned={() => setAlignOpen(false)}
                      />
                    ))}
                  </CardItemGroup>
                </Card>
              </PopoverContent>
            </Popover>

            <CaptionButton
              hideWhenUnavailable
              editor={editor}
              showTooltip
              tooltip={t("imageMenu.caption", "Caption")}
            />

            <Button
              type="button"
              variant="ghost"
              tooltip={t("imageMenu.viewFullSize", "View full size")}
              showTooltip
              onClick={() => openSelectedImage(editor)}
            >
              <Maximize2 className="tiptap-button-icon" />
            </Button>

            <ImageDownloadButton
              hideWhenUnavailable
              editor={editor}
              showTooltip
              tooltip={t("imageMenu.download", "Download")}
            />

            <Separator orientation="vertical" />

            {/* Not modal, like the block menu: its rows with a submenu open
                a flyout of their own, which a modal menu keeps focus from. */}
            <DropdownMenu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              modal={false}
            >
              <ColorDropdownProvider>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    tooltip={t("imageMenu.more", "More")}
                    showTooltip
                    data-active-state={menuOpen ? "on" : "off"}
                  >
                    <MoreHorizontal className="tiptap-button-icon" />
                  </Button>
                </DropdownMenuTrigger>
                {menuOpen &&
                  createPortal(
                    <DragHandleMenu
                      editor={editor}
                      target="Image"
                      onAction={closeMenu}
                      side="bottom"
                      align="end"
                      sideOffset={6}
                    />,
                    document.body,
                  )}
                <NodeIconPickerHost editor={editor} />
              </ColorDropdownProvider>
            </DropdownMenu>
          </CardItemGroup>
        </Card>,
        document.body,
      )}

      <Popover
        open={panel !== null}
        onOpenChange={(next) => !next && setPanel(null)}
      >
        <PopoverAnchor virtualRef={anchorRef} />
        <PopoverContent
          side="bottom"
          align="center"
          // The link list rests over the image's lower edge, centered on it;
          // the alt text field hangs just under.
          sideOffset={panel === "link" ? -104 : 8}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            editor.view.focus();
          }}
        >
          {panel === "link" && (
            <Card className="image-toolbar__panel">
              <LinkPicker
                href={imageAttrs.link}
                onChange={(link) =>
                  editor.chain().updateAttributes("image", { link }).run()
                }
                onClose={() => setPanel(null)}
              />
            </Card>
          )}
          {panel === "alt" && (
            <Card className="image-toolbar__panel">
              <AltTextPanel editor={editor} onDone={() => setPanel(null)} />
            </Card>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}
