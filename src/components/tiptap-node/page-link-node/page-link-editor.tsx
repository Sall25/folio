import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import { Input } from "src/components/tiptap-ui-primitive/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverPortal,
} from "src/components/tiptap-ui-primitive/popover";
import { IconPickerPopover } from "src/features/pages/cover";
import { PageItemIcon } from "src/features/pages/page-item/page-item-icon";
import type { Page } from "src/types";
import type { Target } from "src/features/pages/cover/types";

/** A link's own icon, in place of its page's. */
export type AliasIcon = {
  iconName: string | null;
  color: string | null;
  target: Target | null;
};

export interface PageLinkAliasPatch {
  alias?: string | null;
  aliasIcon?: AliasIcon | null;
  showIcon?: boolean;
}

/**
 * The editor for a link's alias: a name and an icon that belong to this link
 * only, so a link can read "Start here" without the page being renamed.
 * Empty (or the page's own title) means no alias: the link follows the page.
 *
 * Wraps the link row (the popover anchors to it); `children` receives the
 * function that opens it.
 */
export function PageLinkEditor({
  pageTitle,
  alias,
  hasOwnIcon,
  iconCover,
  onChange,
  children,
}: {
  /** The page's own title: what the field shows when there is no alias. */
  pageTitle: string;
  alias: string | null;
  /** The link has an icon of its own, or hides the page's. */
  hasOwnIcon: boolean;
  /** The icon as it is shown now. */
  iconCover: Page["cover"];
  onChange: (patch: PageLinkAliasPatch) => void;
  children: (open: () => void) => ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");

  const begin = () => {
    setDraft(alias ?? "");
    setOpen(true);
  };

  // Closing by Enter or by clicking away keeps the field. Escape and Reset
  // close it directly (setOpen), which leaves it behind.
  const close = () => {
    const next = draft.trim();
    const value = next && next !== pageTitle ? next : null;
    if (value !== alias) onChange({ alias: value });
    setOpen(false);
  };

  const portalContainer =
    typeof document !== "undefined" ? document.getElementById("root") : null;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => (next ? setOpen(true) : close())}
    >
      <PopoverAnchor asChild>{children(begin)}</PopoverAnchor>
      <PopoverPortal container={portalContainer}>
        <PopoverContent
          side="bottom"
          align="start"
          sideOffset={6}
          className="page-link-editor"
          style={{ position: "fixed", zIndex: 999 }}
          onOpenAutoFocus={(e) => {
            // The field, not the first button, and its text selected.
            e.preventDefault();
            const input = (e.currentTarget as HTMLElement).querySelector(
              "input",
            );
            input?.focus();
            input?.select();
          }}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
        >
          <Card className="page-link-editor__card">
            <CardBody className="page-link-editor__body">
              <div className="page-link-editor__row">
                <IconPickerPopover
                  defaultTarget={iconCover.target ?? "Emoji"}
                  onSelect={(name, color, target) =>
                    onChange({
                      aliasIcon: {
                        iconName: name,
                        color: color ?? null,
                        target: target ?? "Emoji",
                      },
                      showIcon: true,
                    })
                  }
                  onRemove={() => onChange({ showIcon: false })}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    className="page-link-editor__icon"
                    tooltip={t("pageLink.editIcon", "Change this link's icon")}
                  >
                    <PageItemIcon cover={iconCover} />
                  </Button>
                </IconPickerPopover>

                <Input
                  className="page-link-editor__field"
                  value={draft}
                  placeholder={pageTitle}
                  aria-label={t("pageLink.rename", "Link name")}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      close();
                    }
                  }}
                />
              </div>

              {(alias || hasOwnIcon) && (
                <Button
                  type="button"
                  variant="ghost"
                  className="page-link-editor__reset"
                  onClick={() => {
                    onChange({ alias: null, aliasIcon: null, showIcon: true });
                    setOpen(false);
                  }}
                >
                  <RotateCcw className="tiptap-button-icon" size={14} />
                  <span className="tiptap-button-text">
                    {t("pageLink.resetLink", "Follow the page")}
                  </span>
                </Button>
              )}
            </CardBody>
          </Card>
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  );
}
