import { useContext, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { JSONContent } from "@tiptap/core";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  Copy,
  Database,
  Info,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "src/components/icons";
import { QueryClientContext } from "@tanstack/react-query";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  Card,
  CardGroupLabel,
  CardItemGroup,
} from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import type { DataSource } from "src/types";
import { TextareaAutosize } from "src/components/tiptap-ui-primitive/textarea-auto-size";
import { LinkPicker } from "src/components/tiptap-ui/link-picker/link-picker";
import { BlocksEditor } from "./blocks-editor";
import {
  AddPageBody,
  DatabaseChoice,
  EditPagesBody,
  FilterEditor,
  ValuesEditor,
} from "./database-step";
import { switchDatabase } from "./database-steps";
import {
  DATABASE_STEPS,
  STEP_TYPES,
  duplicateStep,
  isUrl,
  moveStep,
  newStep,
  type ButtonStep,
  type InsertPosition,
  type OpenMode,
  type StepType,
} from "./steps";
import "./step-editor.scss";

const STEP_ICON: Record<StepType, typeof Layers> = {
  insert: Layers,
  confirm: Info,
  open: ArrowUpRight,
  add: Database,
  edit: Pencil,
};

const POSITIONS: InsertPosition[] = ["below", "above", "pageEnd"];
const MODES: OpenMode[] = ["page", "side", "center"];

/** A small choice list in a popover (where each step picks one of a few). */
function Choice<T extends string>({
  value,
  options,
  label,
  onChange,
}: {
  value: T;
  options: T[];
  label: (v: T) => string;
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="small" className="button-steps__choice">
          <span className="tiptap-button-text">{label(value)}</span>
          <ChevronDown className="tiptap-button-icon-sub" size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="db-panel">
        <Card className="button-steps__menu">
          <CardItemGroup>
            {options.map((o) => (
              <Button
                key={o}
                variant="ghost"
                data-active={o === value || undefined}
                onClick={() => {
                  onChange(o);
                  setOpen(false);
                }}
              >
                <span className="tiptap-button-text">{label(o)}</span>
              </Button>
            ))}
          </CardItemGroup>
        </Card>
      </PopoverContent>
    </Popover>
  );
}

function StepMenu({
  first,
  last,
  onMove,
  onDuplicate,
  onDelete,
}: {
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const run = (fn: () => void) => () => {
    fn();
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="small"
          aria-label={t("automation.stepOptions")}
        >
          <MoreHorizontal className="tiptap-button-icon" size={14} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="db-panel">
        <Card className="button-steps__menu">
          <CardItemGroup>
            <Button
              variant="ghost"
              disabled={first}
              onClick={run(() => onMove(-1))}
            >
              <ArrowUp className="tiptap-button-icon" size={14} />
              <span className="tiptap-button-text">
                {t("automation.moveUp")}
              </span>
            </Button>
            <Button
              variant="ghost"
              disabled={last}
              onClick={run(() => onMove(1))}
            >
              <ArrowDown className="tiptap-button-icon" size={14} />
              <span className="tiptap-button-text">
                {t("automation.moveDown")}
              </span>
            </Button>
            <Button variant="ghost" onClick={run(onDuplicate)}>
              <Copy className="tiptap-button-icon" size={14} />
              <span className="tiptap-button-text">
                {t("automation.duplicate")}
              </span>
            </Button>
            <Button
              variant="ghost"
              className="tiptap-button-delete"
              onClick={run(onDelete)}
            >
              <Trash2 className="tiptap-button-icon" size={14} />
              <span className="tiptap-button-text">
                {t("automation.deleteStep")}
              </span>
            </Button>
          </CardItemGroup>
        </Card>
      </PopoverContent>
    </Popover>
  );
}

/** The editor of one step: its title (with the choice it takes), then what
 *  it works on. */
function StepCard({
  step,
  index,
  count,
  rowSource,
  onChange,
  onList,
}: {
  step: ButtonStep;
  index: number;
  count: number;
  rowSource?: DataSource;
  onChange: (step: ButtonStep) => void;
  onList: (fn: (steps: ButtonStep[]) => ButtonStep[]) => void;
}) {
  const { t } = useTranslation();
  const Icon = STEP_ICON[step.type];

  let head: ReactNode = null;
  let body: ReactNode = null;

  if (step.type === "insert") {
    head = (
      <Choice
        value={step.position}
        options={POSITIONS}
        label={(p) => t(`automation.position.${p}`)}
        onChange={(position) => onChange({ ...step, position })}
      />
    );
    body = (
      <BlocksEditor
        value={step.content as JSONContent | null}
        onChange={(content) => onChange({ ...step, content })}
      />
    );
  } else if (step.type === "confirm") {
    body = (
      <TextareaAutosize
        value={step.message}
        placeholder={t("automation.confirmDefault")}
        onChange={(e) => onChange({ ...step, message: e.target.value })}
        autoFocusEnd={false}
        minRows={2}
      />
    );
  } else if (step.type === "edit" && rowSource && step.scope === "self") {
    // A database button's own page: its properties, no database to pick.
    head = (
      <Choice
        value="self"
        options={["self", "filter"] as const}
        label={(s) => t(`automation.scope.${s}`)}
        onChange={(scope) =>
          onChange({ ...step, scope, sourceId: null, values: {} })
        }
      />
    );
    body = (
      <ValuesEditor
        source={rowSource}
        values={step.values}
        onChange={(values) => onChange({ ...step, values })}
      />
    );
  } else if (step.type === "add" || step.type === "edit") {
    head = (
      <>
        {step.type === "edit" && rowSource && (
          <Choice
            value="filter"
            options={["self", "filter"] as const}
            label={(s) => t(`automation.scope.${s}`)}
            onChange={(scope) =>
              onChange({ ...step, scope, sourceId: rowSource.id, values: {} })
            }
          />
        )}
        <DatabaseChoice
          sourceId={step.sourceId}
          onChange={(id) => onChange(switchDatabase(step, id))}
        />
      </>
    );
    body =
      step.type === "add" ? (
        <AddPageBody step={step} onChange={onChange} />
      ) : (
        <EditPagesBody step={step} onChange={onChange} />
      );
  } else {
    head =
      !step.target || !isUrl(step.target) ? (
        <Choice
          value={step.mode}
          options={MODES}
          label={(m) => t(`automation.mode.${m}`)}
          onChange={(mode) => onChange({ ...step, mode })}
        />
      ) : null;
    body = (
      <LinkPicker
        href={step.target}
        onChange={(target) => onChange({ ...step, target })}
      />
    );
  }

  return (
    <Card className="button-steps__step">
      <div className="button-steps__step-head">
        <Icon className="button-steps__step-icon" size={16} />
        <span className="button-steps__step-title">
          {t(`automation.steps.${step.type}`)}
        </span>
        {head}
        <span className="button-steps__spacer" />
        <StepMenu
          first={index === 0}
          last={index === count - 1}
          onMove={(by) => onList((steps) => moveStep(steps, step.id, by))}
          onDuplicate={() =>
            onList((steps) => {
              const at = steps.findIndex((s) => s.id === step.id);
              return [
                ...steps.slice(0, at + 1),
                duplicateStep(step),
                ...steps.slice(at + 1),
              ];
            })
          }
          onDelete={() =>
            onList((steps) => steps.filter((s) => s.id !== step.id))
          }
        />
      </div>
      <div className="button-steps__step-body">{body}</div>
      {rowSource && (
        <div className="button-steps__when">
          <CardGroupLabel>{t("automation.onlyWhen")}</CardGroupLabel>
          <FilterEditor
            source={rowSource}
            filters={step.when ?? []}
            onChange={(when) =>
              onChange({ ...step, when: when.length ? when : undefined })
            }
          />
        </div>
      )}
    </Card>
  );
}

/** "When button is clicked": the button's steps, and adding another. */
export function StepEditor({
  steps,
  onChange,
  rowSource,
  label,
}: {
  steps: ButtonStep[];
  onChange: (steps: ButtonStep[]) => void;
  /** The heading over the steps (default: "When clicked"). */
  label?: string;
  /** A database button: the database its pages are in. Steps can then
   *  edit the page the button is on and run only when a rule holds. */
  rowSource?: DataSource;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  // The database steps read the app's data: not offered outside it (the
  // landing page's demo editor).
  const hasData = !!useContext(QueryClientContext);
  const change = (step: ButtonStep) =>
    onChange(steps.map((s) => (s.id === step.id ? step : s)));

  return (
    <div className="button-steps">
      <CardGroupLabel>{label ?? t("automation.whenClicked")}</CardGroupLabel>
      {steps.map((step, i) => (
        <StepCard
          key={step.id}
          step={step}
          index={i}
          count={steps.length}
          rowSource={rowSource}
          onChange={change}
          onList={(fn) => onChange(fn(steps))}
        />
      ))}
      <Popover open={adding} onOpenChange={setAdding}>
        <PopoverTrigger asChild>
          <Button variant="ghost" className="button-steps__add">
            <Plus className="tiptap-button-icon" size={14} />
            <span className="tiptap-button-text">
              {steps.length
                ? t("automation.addAnother")
                : t("automation.addStep")}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="db-panel">
          <Card className="button-steps__menu">
            <CardItemGroup>
              {STEP_TYPES.filter(
                (type) =>
                  (hasData || !DATABASE_STEPS.includes(type)) &&
                  // A row has no place in a page to insert blocks into.
                  !(rowSource && type === "insert"),
              ).map((type) => {
                const Icon = STEP_ICON[type];
                return (
                  <Button
                    key={type}
                    variant="ghost"
                    onClick={() => {
                      const added = newStep(type);
                      onChange([
                        ...steps,
                        rowSource && added.type === "edit"
                          ? { ...added, scope: "self" }
                          : added,
                      ]);
                      setAdding(false);
                    }}
                  >
                    <Icon className="tiptap-button-icon" size={14} />
                    <span className="tiptap-button-text">
                      {t(`automation.steps.${type}`)}
                    </span>
                  </Button>
                );
              })}
            </CardItemGroup>
          </Card>
        </PopoverContent>
      </Popover>
    </div>
  );
}
