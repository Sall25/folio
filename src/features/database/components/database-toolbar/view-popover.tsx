import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import type { DatabaseAttrs, DatabaseView } from "src/types";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card } from "src/components/tiptap-ui-primitive/card";
import {
  Edit,
  Eye,
  Link,
  Maximize2,
  Pin,
  PinOff,
  SlidersHorizontal,
  Trash2,
} from "src/components/icons";

// import "./view-name-popover.scss";
import { Separator } from "src/components/tiptap-ui-primitive/separator";
import { DuplicateIcon } from "src/components/tiptap-icons/duplicate-icon";
import { ViewIcon } from "./view-icon";
import { MenuRow } from "../menu-row";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "src/features/shell/confirm-dialog";

interface ViewNamePopoverProps {
  view: DatabaseView;
  onRename?: (v: boolean) => void;
  onEdit?: () => void;
  onCopyLink?: () => void;
  onOpenAsFullPage?: () => void;
  onShowDatabaseTitle?: () => void;
  onDuplicate?: () => void;
  /** Pin this view to Home (or take it off): shown when given. */
  onTogglePin?: () => void;
  pinned?: boolean;
  onDelete?: () => void;
  canDelete?: boolean;
  active?: boolean;
  attrs: DatabaseAttrs;
}

export function ViewPopover({
  view,
  onRename,
  onEdit,
  onCopyLink,
  onOpenAsFullPage,
  onShowDatabaseTitle,
  onDuplicate,
  onTogglePin,
  pinned = false,
  onDelete,
  canDelete = true,
  active = false,
  attrs,
}: ViewNamePopoverProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            className="db-view-tab"
            data-active-state={active ? "on" : "off"}
            variant="ghost"
          >
            <ViewIcon view={view} />
            <span className="tiptap-button-text">{view.name}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent>
          <Card
            style={{
              padding: "5px 10px",
              boxShadow: "var(--tt-shadow-elevated-md)",
              border: "1px solid var(--tt-border-color)",
              borderRadius: "var(--tt-radius-sm)",
              minWidth: 220,
            }}
          >
            <MenuRow
              Icon={Edit}
              label={t("database.views.rename")}
              onClick={() => {
                onRename?.(true);
                close();
              }}
            />
            <MenuRow
              Icon={SlidersHorizontal}
              label={t("database.views.editView")}
              onClick={() => {
                onEdit?.();
                close();
              }}
            />

            <Separator
              orientation="horizontal"
              className="sep"
              style={{ height: 0.5 }}
            />

            <MenuRow
              Icon={Link}
              label={t("database.views.copyLink")}
              onClick={() => {
                onCopyLink?.();
                close();
              }}
            />
            <MenuRow
              Icon={Maximize2}
              label={t("database.views.openAsFullPage")}
              onClick={() => {
                onOpenAsFullPage?.();
                close();
              }}
            />
            {attrs.hideTitle && (
              <MenuRow
                Icon={Eye}
                label={t("database.views.showDatabaseTitle")}
                onClick={() => {
                  onShowDatabaseTitle?.();
                  close();
                }}
              />
            )}

            <Separator orientation="horizontal" className="sep" />

            {onTogglePin && (
              <MenuRow
                Icon={pinned ? PinOff : Pin}
                label={
                  pinned
                    ? t("database.views.unpinFromHome", "Unpin from Home")
                    : t("database.views.pinToHome", "Pin to Home")
                }
                onClick={() => {
                  onTogglePin();
                  close();
                }}
              />
            )}
            <MenuRow
              Icon={DuplicateIcon}
              label={t("database.views.duplicate")}
              onClick={() => {
                onDuplicate?.();
                close();
              }}
            />
            {canDelete && (
              <MenuRow
                Icon={Trash2}
                label={t("database.views.deleteView")}
                danger
                onClick={() => {
                  setConfirmOpen(true);
                  close();
                }}
              />
            )}
          </Card>
        </PopoverContent>
      </Popover>

      <ConfirmDialog
        open={confirmOpen}
        message={<>{t("database.views.deleteConfirm")}</>}
        confirmLabel={t("database.views.deleteView")}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onDelete?.();
        }}
      />
    </>
  );
}
