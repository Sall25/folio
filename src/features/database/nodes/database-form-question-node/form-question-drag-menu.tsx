import { useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Copy, Trash2 } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card } from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverPortal,
} from "src/components/tiptap-ui-primitive/popover";
import { requestQuestionAction } from "./form-question-events";

/** The menu on a question's grip. The questions' own actions are in the
 *  form builder, which this menu (in a portal) reaches by events. */
export function FormQuestionDragMenu({
  read,
  anchorRef,
  onAction,
}: {
  /** Which question the grip is on, read when the menu opens. */
  read: () => { viewId: string | null; questionId: string | null } | null;
  /** The grip: the menu opens beside it. */
  anchorRef: RefObject<HTMLElement | null>;
  onAction: () => void;
}) {
  const { t } = useTranslation();
  const [target] = useState(read);
  const viewId = target?.viewId;
  const questionId = target?.questionId;
  if (!viewId || !questionId) return null;

  const run = (kind: "duplicate" | "delete") => {
    requestQuestionAction({ kind, viewId, questionId });
    onAction();
  };

  return (
    <Popover open onOpenChange={(o) => !o && onAction()}>
      <PopoverAnchor
        virtualRef={anchorRef as React.RefObject<{ getBoundingClientRect(): DOMRect }>}
      />
      <PopoverPortal container={document.getElementById("root")}>
        <PopoverContent
          side="right"
          align="start"
          sideOffset={6}
          onOpenAutoFocus={(e) => e.preventDefault()}
          style={{ zIndex: 999 }}
        >
          <Card style={{ padding: 6, minWidth: 200 }}>
            <Button
              variant="ghost"
              className="db-form__menu-item"
              onClick={() => run("duplicate")}
            >
              <Copy className="tiptap-button-icon" size={16} />
              <span className="tiptap-button-text">
                {t("database.form.duplicate")}
              </span>
            </Button>
            <Button
              variant="ghost"
              className="db-form__menu-item"
              onClick={() => run("delete")}
            >
              <Trash2 className="tiptap-button-icon" size={16} />
              <span className="tiptap-button-text">
                {t("database.form.removeQuestion")}
              </span>
            </Button>
          </Card>
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  );
}
