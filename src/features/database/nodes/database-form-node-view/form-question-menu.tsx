import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  MoreHorizontal,
  Trash2,
} from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { MenuRow } from "../../components/menu-row";

// The ••• menu of a question card: the same rows as a record's menu.
export function FormQuestionMenu({
  canMoveUp,
  canMoveDown,
  canDuplicate,
  onMove,
  onDuplicate,
  onDelete,
}: {
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDuplicate: boolean;
  onMove: (by: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="small"
          aria-label={t("database.form.questionMenu")}
          tooltip={t("database.form.questionMenu")}
        >
          <MoreHorizontal className="tiptap-button-icon" size={16} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6}>
        <Card style={{ padding: 6, minWidth: 220 }}>
          <CardBody>
            {canMoveUp && (
              <MenuRow
                Icon={ArrowUp}
                label={t("database.form.moveUp")}
                onClick={run(() => onMove(-1))}
              />
            )}
            {canMoveDown && (
              <MenuRow
                Icon={ArrowDown}
                label={t("database.form.moveDown")}
                onClick={run(() => onMove(1))}
              />
            )}
            {canDuplicate && (
              <MenuRow
                Icon={Copy}
                label={t("database.form.duplicate")}
                onClick={run(onDuplicate)}
              />
            )}
            <MenuRow
              Icon={Trash2}
              label={t("database.form.removeQuestion")}
              danger
              onClick={run(onDelete)}
            />
          </CardBody>
        </Card>
      </PopoverContent>
    </Popover>
  );
}
