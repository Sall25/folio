import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlignLeft,
  ArrowLeftRight,
  ArrowUpDown,
  Asterisk,
  ChevronLeft,
  Database,
  Eye,
  ListChecks,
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
import type {
  DatabaseProperty,
  DataSource,
  FormQuestion,
  PropertyConfig,
  PropertyType,
} from "src/types";
import { useDataSources } from "src/hooks/use-data-sources";
import { RelationEditDisplay } from "../../components/relation-edit-display";
import { MenuRow } from "../../components/menu-row";
import {
  ANSWERABLE_TYPES,
  formTypeKey,
  triggerChoices,
} from "../../forms/form-logic";
import "./form-question-options.scss";

type Panel =
  | "main"
  | "type"
  | "property"
  | "move"
  | "limit"
  | "showIf"
  | "relation";

const CHANGEABLE = ANSWERABLE_TYPES.filter(
  (t) => t !== "title" && t !== "relation",
);

/** The ••• of a question card and its "Question options" panel: what the
 *  form asks (required, description, long answer), how it is tied to its
 *  property (type, name), and where it sits. */
export function FormQuestionOptions({
  open,
  onOpenChange,
  question,
  property,
  source,
  triggers,
  canMoveUp,
  canMoveDown,
  onUpdate,
  onSyncChange,
  onChangeType,
  onRename,
  onRelationChange,
  onMove,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  question: FormQuestion;
  property: DatabaseProperty;
  /** The earlier questions this one's "show only if" can follow. */
  triggers: DatabaseProperty[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onUpdate: (next: Partial<FormQuestion>) => void;
  /** On: the question is titled with the property's name. */
  onSyncChange: (on: boolean) => void;
  onChangeType: (type: PropertyType) => void;
  onRename: (name: string) => void;
  /** The database this form belongs to (a relation question points away
   *  from it). */
  source?: DataSource;
  /** A relation question's related database (and the two-way link). */
  onRelationChange: (config: PropertyConfig, name?: string) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const type = property.config.type;
  // A relation question starts by asking which database it points at.
  const needsTarget =
    property.config.type === "relation" && !property.config.targetSourceId;
  const [panel, setPanel] = useState<Panel>(needsTarget ? "relation" : "main");
  const { data: sources } = useDataSources();
  const targetName =
    property.config.type === "relation"
      ? (((sources as DataSource[] | undefined) ?? []).find(
          (s) => s.id === (property.config as { targetSourceId: string }).targetSourceId,
        )?.name?.trim() ?? "")
      : "";
  const synced = question.label === undefined;
  const trigger = question.showIf
    ? triggers.find((p) => p.id === question.showIf!.propertyId)
    : undefined;
  const hasDescription = !!question.showDescription || !!question.description;

  const close = () => onOpenChange(false);
  const title: Record<Panel, string> = {
    main: t("database.form.opts.title"),
    type: t("database.form.opts.type"),
    property: t("database.form.opts.property"),
    move: t("database.form.opts.move"),
    limit: t("database.form.opts.limit"),
    showIf: t("database.form.showIf"),
    relation: t("database.form.opts.relation"),
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) setPanel(needsTarget ? "relation" : "main");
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
                {type === "relation" && (
                  <MenuRow
                    Icon={Database}
                    label={t("database.form.opts.relation")}
                    sub={targetName || t("database.form.relation.choose")}
                    navigable
                    onClick={() => setPanel("relation")}
                  />
                )}
                {(type === "multi_select" || type === "relation") && (
                  <MenuRow
                    Icon={ListChecks}
                    label={t("database.form.opts.limit")}
                    sub={
                      question.maxChoices
                        ? String(question.maxChoices)
                        : t("database.form.noLimit")
                    }
                    navigable
                    onClick={() => setPanel("limit")}
                  />
                )}
                {triggers.length > 0 && (
                  <MenuRow
                    Icon={Eye}
                    label={t("database.form.showIf")}
                    sub={trigger ? trigger.name : t("database.form.always")}
                    navigable
                    onClick={() => setPanel("showIf")}
                  />
                )}
                <Separator orientation="horizontal" />
                <MenuRow
                  Icon={LayoutGrid}
                  label={t("database.form.opts.type")}
                  sub={
                    type === "title"
                      ? t("database.form.types.title")
                      : t(formTypeKey(type))
                  }
                  navigable={type !== "title" && type !== "relation"}
                  disabled={type === "title" || type === "relation"}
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

            {panel === "relation" && property.config.type === "relation" && (
              <RelationEditDisplay
                prop={property}
                source={source}
                onChange={onRelationChange}
              />
            )}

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

            {panel === "limit" && (
              <div className="db-form-opts__property">
                <label className="db-form-opts__field">
                  <span>{t("database.form.limit")}</span>
                  <input
                    className="db-form-opts__input"
                    type="number"
                    min={1}
                    step={1}
                    defaultValue={question.maxChoices ?? ""}
                    placeholder={t("database.form.noLimit")}
                    onKeyDownCapture={(e) => e.stopPropagation()}
                    onBlur={(e) => {
                      const n = Math.floor(Number(e.target.value));
                      const next = e.target.value !== "" && n > 0 ? n : null;
                      if (next !== (question.maxChoices ?? null))
                        onUpdate({ maxChoices: next });
                      if (next == null) e.target.value = "";
                    }}
                  />
                </label>
                <MenuRow
                  label={t("database.form.noLimit")}
                  selected={!question.maxChoices}
                  onClick={() => {
                    onUpdate({ maxChoices: null });
                    setPanel("main");
                  }}
                />
              </div>
            )}

            {panel === "showIf" && (
              <>
                <MenuRow
                  label={t("database.form.always")}
                  selected={!question.showIf}
                  onClick={() => onUpdate({ showIf: null })}
                />
                {triggers.map((p) => (
                  <MenuRow
                    key={p.id}
                    label={p.name}
                    selected={question.showIf?.propertyId === p.id}
                    onClick={() =>
                      question.showIf?.propertyId === p.id
                        ? undefined
                        : onUpdate({
                            showIf: { propertyId: p.id, values: [] },
                          })
                    }
                  />
                ))}
                {question.showIf && trigger && (
                  <>
                    <Separator orientation="horizontal" />
                    <span className="db-form-opts__label">
                      {t("database.form.isOneOf")}
                    </span>
                    {triggerChoices(trigger, t).map((c) => {
                      const on = question.showIf!.values.includes(c.value);
                      return (
                        <MenuRow
                          key={c.value}
                          label={c.label}
                          selected={on}
                          onClick={() =>
                            onUpdate({
                              showIf: {
                                propertyId: question.showIf!.propertyId,
                                values: on
                                  ? question.showIf!.values.filter(
                                      (v) => v !== c.value,
                                    )
                                  : [...question.showIf!.values, c.value],
                              },
                            })
                          }
                        />
                      );
                    })}
                  </>
                )}
              </>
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
