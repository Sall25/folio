import type { Editor } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import {
  DownloadIcon,
  Link2,
  Maximize2,
  TypeOutline,
} from "src/components/icons";
import { CaptionIcon, ReplaceIcon } from "src/components/tiptap-icons";
import { Badge } from "src/components/tiptap-ui-primitive/badge";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { DropdownMenuItem } from "src/components/tiptap-ui-primitive/dropdown-menu";
import { Spacer } from "src/components/tiptap-ui-primitive/spacer";
import {
  downloadSelectedImage,
  imageOf,
  openSelectedImage,
} from "./image-actions";
import { requestImagePanel } from "src/components/tiptap-node/image-node/image-panels";

// The image's own rows at the top of the block menu (menu.tsx), the way the
// menu of an image reads: replace it, download it, caption it, say where it
// links to, describe it, see it full size. Shown only when the block menu is
// open on one image.

// What follows the menu closing runs a beat later: closing hands focus back
// to the editor, and what opens next (the caption, a panel) would lose it.
const afterClose = (fn: () => void) => window.setTimeout(fn, 80);

function Row({
  icon: Icon,
  label,
  shortcut,
  disabled,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <DropdownMenuItem asChild>
      <Button
        type="button"
        role="menuitem"
        variant="ghost"
        className="menu-button"
        disabled={disabled}
        style={{ justifyContent: "flex-start", width: "100%" }}
        onClick={onClick}
      >
        <Icon className="tiptap-button-icon" />
        <span className="tiptap-button-text">{label}</span>
        {shortcut && (
          <>
            <Spacer orientation="horizontal" />
            <Badge>
              <span>{shortcut}</span>
            </Badge>
          </>
        )}
      </Button>
    </DropdownMenuItem>
  );
}

export function ImageMenuActions({
  editor,
  onAction,
}: {
  editor: Editor;
  onAction?: () => void;
}) {
  const { t } = useTranslation();
  const node = imageOf(editor)?.node;
  if (!node) return null;
  const hasLink = !!node.attrs.link;
  const hasAlt = !!node.attrs.alt;

  return (
    <>
      <Row
        icon={ReplaceIcon}
        label={t("imageMenu.replace", "Replace")}
        onClick={() => {
          editor.commands.replaceImage();
          onAction?.();
        }}
      />
      <Row
        icon={DownloadIcon}
        label={t("imageMenu.download", "Download")}
        disabled={!node.attrs.src}
        onClick={() => {
          downloadSelectedImage(editor);
          onAction?.();
        }}
      />
      <Row
        icon={CaptionIcon}
        label={t("imageMenu.caption", "Caption")}
        onClick={() => {
          onAction?.();
          afterClose(() => editor.commands.focusImageCaption());
        }}
      />
      <Row
        icon={Link2}
        label={
          hasLink
            ? t("imageMenu.editLink", "Edit link")
            : t("imageMenu.addLink", "Add link to image")
        }
        shortcut="Ctrl+K"
        onClick={() => {
          onAction?.();
          afterClose(() => requestImagePanel("link"));
        }}
      />
      <Row
        icon={TypeOutline}
        label={
          hasAlt
            ? t("imageMenu.editAlt", "Edit alt text")
            : t("imageMenu.addAlt", "Add alt text")
        }
        onClick={() => {
          onAction?.();
          afterClose(() => requestImagePanel("alt"));
        }}
      />
      <Row
        icon={Maximize2}
        label={t("imageMenu.viewFullSize", "View full size")}
        onClick={() => {
          onAction?.();
          afterClose(() => openSelectedImage(editor));
        }}
      />
    </>
  );
}
