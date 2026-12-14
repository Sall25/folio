import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlignLeft,
  ArrowLeftRight,
  ArrowUpDown,
  Asterisk,
  ChevronLeft,
  Database,
  LayoutGrid,
  MoreHorizontal,
  Trash2,
  Workflow,
  X,
} from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { Separator } from "src/components/tiptap-ui-primitive/separator";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { PROPERTY_TYPE_ICONS } from "src/types/property-type-meta";
import type { DatabaseProperty, FormQuestion, PropertyType } from "src/types";
import { MenuRow } from "../../components/menu-row";
import { ANSWERABLE_TYPES, formTypeKey } from "../../forms/form-logic";
import "./form-question-options.scss";

type Panel = "main" | "type" | "property" | "move";

const CHANGEABLE = ANSWERABLE_TYPES.filter((t) => t !== "title");

/** The ••• of a question card and its "Question options" panel: what the
 *  form asks (required, description, long answer), how it is tied to its
 *  property (type, name), and where it sits. */
export function FormQuestionOptions({
  open,
  onOpenChange,
  question,
  property,
  canMoveUp,
  canMoveDown,
  onUpdate,
  onSyncChange,
  onChangeType,
  onRename,
  onMove,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  question: FormQuestion;
  property: DatabaseProperty;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onUpdate: (next: Partial<FormQuestion>) => void;
  /** On: the question is titled with the property's name. */
  onSyncChange: (on: boolean) => void;
  onChangeType: (type: PropertyType) => void;
  onRename: (name: string) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const [panel, setPanel] = useState<Panel>("main");
  const type = property.config.type;
  const synced = question.label === undefined;
  const hasDescription = !!question.showDescription || !!question.description;

  const close = () => onOpenChange(false);
  const title: Record<Panel, string> = {
    main: t("database.form.opts.title"),
    type: t("database.form.opts.type"),
    property: t("database.form.opts.property"),
    move: t("database.form.opts.move"),
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) setPanel("main");
        onOpenChange(o);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="small"
          className="db-form__more"
          aria-label={t("database.form.questionMenu")}
          tooltip={t("database.form.questionMenu")}
        >
          <MoreHorizontal className="tiptap-button-icon" size={16} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={12}
        collisionPadding={8}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <Card className="db-form-opts">
          <CardBody>
            <div className="db-form-opts__head">
              {panel !== "main" && (
                <Button
                  variant="ghost"
                  size="small"
                  aria-label={t("database.form.back")}
                  onClick={() => setPanel("main")}
                >
                  <ChevronLeft className="tiptap-button-icon" size={16} />
                </Button>
              )}
              <span className="db-form-opts__title">{title[panel]}</span>
              <Button
                variant="ghost"
                size="small"
                className="db-form-opts__close"
                aria-label={t("database.form.opts.close")}
                onClick={close}
              >
                <X className="tiptap-button-icon" size={14} />
              </Button>
            </div>

            {panel === "main" && (
              <>
                <MenuRow
                  Icon={Asterisk}
                  label={t("database.form.required")}
                  toggle
                  checked={!!question.required}
                  onToggle={(on) => onUpdate({ required: !!on })}
                />
                <MenuRow
                  Icon={AlignLeft}
                  label={t("database.form.opts.description")}
                  toggle
                  checked={hasDescription}
                  onToggle={(on) =>
                    onUpdate(
                      on
                        ? { showDescription: true }
                        : { showDescription: false, description: undefined },
                    )
                  }
                />
                {type === "text" && (
                  <MenuRow
                    Icon={ArrowLeftRight}
                    label={t("database.form.opts.long")}
                    toggle
                    checked={!!question.long}
                    onToggle={(on) => onUpdate({ long: !!on })}
                  />
                )}
                <Separator orientation="horizontal" />
                <MenuRow
                  Icon={LayoutGrid}
                  label={t("database.form.opts.type")}
                  sub={type === "title" ? t("database.form.types.title") : t(formTypeKey(type))}
                  navigable={type !== "title"}
                  disabled={type === "title"}
                  onClick={() => setPanel("type")}
                />
                <MenuRow
                  Icon={Database}
                  label={t("database.form.opts.property")}
                  navigable
                  onClick={() => setPanel("property")}
                />
                <MenuRow
                  Icon={Workflow}
                  label={t("database.form.opts.sync")}
                  toggle
                  checked={synced}
                  onToggle={(on) => onSyncChange(!!on)}
                />
                <Separator orientation="horizontal" />
                {(canMoveUp || canMoveDown) && (
                  <MenuRow
                    Icon={ArrowUpDown}
                    label={t("database.form.opts.move")}
                    navigable
                    onClick={() => setPanel("move")}
                  />
                )}
                <MenuRow
                  Icon={Trash2}
                  label={t("database.form.opts.delete")}
                  danger
                  onClick={() => {
                    close();
                    onDelete();
                  }}
                />
              </>
            )}

            {panel === "type" &&
              CHANGEABLE.map((ty) => (
                <MenuRow
                  key={ty}
                  label={t(formTypeKey(ty))}
                  selected={ty === type}
                  onClick={() => {
                    if (ty !== type) onChangeType(ty);
                    setPanel("main");
                  }}
                  Icon={({ className, size }) => (
                    <DynamicIcon
                      name={PROPERTY_TYPE_ICONS[ty]}
                      className={className}
                      size={size ?? 16}
                    />
                  )}
                />
              ))}

            {panel === "property" && (
              <div className="db-form-opts__property">
                <label className="db-form-opts__field">
                  <span>{t("database.form.opts.propertyName")}</span>
                  <input
                    key={property.id + property.name}
                    className="db-form-opts__input"
                    defaultValue={property.name}
                    onKeyDownCapture={(e) => e.stopPropagation()}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== property.name) onRename(v);
                      else e.target.value = property.name;
                    }}
                  />
                </label>
                <p className="db-form-opts__note">
                  {t("database.form.opts.propertyNote")}
                </p>
              </div>
            )}

            {panel === "move" && (
              <>
                {canMoveUp && (
                  <MenuRow
                    label={t("database.form.moveUp")}
                    onClick={() => {
                      onMove(-1);
                      close();
                    }}
                  />
                )}
                {canMoveDown && (
                  <MenuRow
                    label={t("database.form.moveDown")}
                    onClick={() => {
                      onMove(1);
                      close();
                    }}
                  />
                )}
              </>
            )}
          </CardBody>
        </Card>
      </PopoverContent>
    </Popover>
  );
}
