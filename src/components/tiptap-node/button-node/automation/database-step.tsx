import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AtSign, ChevronDown, Plus, X } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  Card,
  CardGroupLabel,
  CardItemGroup,
} from "src/components/tiptap-ui-primitive/card";
import { Input } from "src/components/tiptap-ui-primitive/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { Cell } from "src/features/database/components/cells/cell";
import { AdvancedFilterBuilder } from "src/features/database/components/filter-rule-chips/advanced-filter-builder";
import { makeFilterRule } from "src/features/database/components/filter-rule-chips/utils";
import { useDataSources } from "src/hooks/use-data-sources";
import { useRows } from "src/hooks/use-pages";
import { useCurrentPerson } from "src/hooks/use-session";
import { newId } from "src/lib/id";
import { makeRow } from "src/utils/make-row";
import { initialCellValue } from "src/utils/initial-cell-value";
import type { CellValue, DataSource, ID } from "src/types";
import type {
  FilterGroup,
  FilterGroupOperator,
  FilterRule,
} from "src/types/filter-types";
import { pagesToEdit, settableProperties } from "./database-steps";
import type { ButtonStep, StepValues } from "./steps";
import { dynamicKindsFor, isDynamic, type DynamicKind } from "./tokens";

type AddStep = Extract<ButtonStep, { type: "add" }>;
type EditStep = Extract<ButtonStep, { type: "edit" }>;

// The workspace's databases (the hook's data is typed loosely, so it's
// cast the way its other callers do).
function useSources(): DataSource[] {
  const { data } = useDataSources();
  return (data as DataSource[] | undefined) ?? [];
}

/** The database a step works on, picked from the workspace's databases. */
export function DatabaseChoice({
  sourceId,
  onChange,
}: {
  sourceId: ID | null;
  onChange: (sourceId: ID) => void;
}) {
  const { t } = useTranslation();
  const sources = useSources();
  const [open, setOpen] = useState(false);
  const current = sources.find((s) => s.id === sourceId);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="small" className="button-steps__choice">
          <span className="tiptap-button-text">
            {current
              ? current.name || t("automation.untitledDatabase")
              : t("automation.pickDatabase")}
          </span>
          <ChevronDown className="tiptap-button-icon-sub" size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="db-panel">
        <Card className="button-steps__menu">
          <CardItemGroup>
            {sources.length === 0 && (
              <CardGroupLabel>{t("automation.noDatabases")}</CardGroupLabel>
            )}
            {sources.map((s) => (
              <Button
                key={s.id}
                variant="ghost"
                data-active={s.id === sourceId || undefined}
                onClick={() => {
                  onChange(s.id);
                  setOpen(false);
                }}
              >
                <span className="tiptap-button-text">
                  {s.name || t("automation.untitledDatabase")}
                </span>
              </Button>
            ))}
          </CardItemGroup>
        </Card>
      </PopoverContent>
    </Popover>
  );
}

/** Instead of a fixed value: today's date, or whoever clicks, worked out
 *  when the button is clicked. */
function DynamicMenu({
  kinds,
  active,
  onPick,
  onFixed,
}: {
  kinds: DynamicKind[];
  active: boolean;
  onPick: (kind: DynamicKind) => void;
  onFixed: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="small"
          data-active={active || undefined}
          aria-label={t("automation.dynamicValue")}
        >
          <AtSign className="tiptap-button-icon" size={14} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="db-panel">
        <Card className="button-steps__menu">
          <CardItemGroup>
            {kinds.map((kind) => (
              <Button
                key={kind}
                variant="ghost"
                onClick={() => {
                  onPick(kind);
                  setOpen(false);
                }}
              >
                <span className="tiptap-button-text">
                  {t(`automation.dynamic.${kind}`)}
                </span>
              </Button>
            ))}
            {active && (
              <Button
                variant="ghost"
                onClick={() => {
                  onFixed();
                  setOpen(false);
                }}
              >
                <span className="tiptap-button-text">
                  {t("automation.fixedValue")}
                </span>
              </Button>
            )}
          </CardItemGroup>
        </Card>
      </PopoverContent>
    </Popover>
  );
}

/** The properties a step sets: the ones chosen, each with its own editor
 *  (the table's cell), and a list of the others to add. */
export function ValuesEditor({
  source,
  values,
  onChange,
  forNewPage = false,
}: {
  source: DataSource;
  values: StepValues;
  onChange: (values: StepValues) => void;
  /** The values of a page that doesn't exist yet. */
  forNewPage?: boolean;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const properties = settableProperties(source);
  const chosen = properties.filter((p) => p.id in values);
  const rest = properties.filter((p) => !(p.id in values));
  // The cell editors want a page to belong to; this one is never saved.
  const record = useMemo(
    () => makeRow(source, { ownerId: "", workspaceId: "" }),
    [source],
  );
  return (
    <div className="button-steps__values">
      <CardGroupLabel>{t("automation.setProperties")}</CardGroupLabel>
      {chosen.map((p) => (
        <div key={p.id} className="button-steps__value">
          <span className="button-steps__value-name">{p.name}</span>
          {isDynamic(values[p.id]) ? (
            <div className="button-steps__value-cell button-steps__value-cell--dynamic">
              <AtSign size={14} />
              {t(
                `automation.dynamic.${(values[p.id] as { dynamic: string }).dynamic}`,
              )}
            </div>
          ) : (
            <div className="button-steps__value-cell">
              <Cell
                property={p}
                properties={source.properties}
                record={record}
                value={(values[p.id] as CellValue | undefined) ?? null}
                onChange={(v) =>
                  onChange({ ...values, [p.id]: v ?? initialCellValue(p) })
                }
                readonly={false}
                unwrapped
              />
            </div>
          )}
          <div className="button-steps__value-actions">
            {dynamicKindsFor(p, forNewPage).length > 0 && (
              <DynamicMenu
                kinds={dynamicKindsFor(p, forNewPage)}
                active={isDynamic(values[p.id])}
                onPick={(dynamic) =>
                  onChange({ ...values, [p.id]: { dynamic } })
                }
                onFixed={() =>
                  onChange({ ...values, [p.id]: initialCellValue(p) })
                }
              />
            )}
            <Button
              variant="ghost"
              size="small"
              aria-label={t("automation.removeProperty")}
              onClick={() => {
                const next = { ...values };
                delete next[p.id];
                onChange(next);
              }}
            >
              <X className="tiptap-button-icon" size={14} />
            </Button>
          </div>
        </div>
      ))}
      {rest.length > 0 && (
        <Popover open={adding} onOpenChange={setAdding}>
          <PopoverTrigger asChild>
            <Button variant="ghost" className="button-steps__add">
              <Plus className="tiptap-button-icon" size={14} />
              <span className="tiptap-button-text">
                {t("automation.addProperty")}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="db-panel">
            <Card className="button-steps__menu">
              <CardItemGroup>
                {rest.map((p) => (
                  <Button
                    key={p.id}
                    variant="ghost"
                    onClick={() => {
                      onChange({ ...values, [p.id]: initialCellValue(p) });
                      setAdding(false);
                    }}
                  >
                    <span className="tiptap-button-text">{p.name}</span>
                  </Button>
                ))}
              </CardItemGroup>
            </Card>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

/** "Which pages": the filter, as in a database view, kept on the step. */
export function FilterEditor({
  source,
  filters,
  onChange,
}: {
  source: DataSource;
  filters: FilterGroup[];
  onChange: (filters: FilterGroup[]) => void;
}) {
  const { t } = useTranslation();
  const group = filters[0];
  const properties = source.properties;
  const rules = (group?.rules ?? []) as FilterRule[];
  const save = (g: FilterGroup) => onChange([g]);

  if (!group) {
    return (
      <Button
        variant="ghost"
        className="button-steps__add"
        disabled={!properties.length}
        onClick={() =>
          save({
            id: newId(),
            operator: "and",
            advanced: true,
            rules: [makeFilterRule(properties[0])],
          })
        }
      >
        <Plus className="tiptap-button-icon" size={14} />
        <span className="tiptap-button-text">{t("automation.addFilter")}</span>
      </Button>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="small" className="button-steps__choice">
          <span className="tiptap-button-text">
            {t("automation.filterCount", { count: rules.length })}
          </span>
          <ChevronDown className="tiptap-button-icon-sub" size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <AdvancedFilterBuilder
          group={group}
          rules={rules}
          properties={properties}
          addRule={() =>
            properties[0] &&
            save({ ...group, rules: [...rules, makeFilterRule(properties[0])] })
          }
          updateRule={(id, patch) =>
            save({
              ...group,
              rules: rules.map((r) =>
                r.id === id ? ({ ...r, ...patch } as FilterRule) : r,
              ),
            })
          }
          deleteRule={(id) =>
            rules.length > 1
              ? save({ ...group, rules: rules.filter((r) => r.id !== id) })
              : onChange([])
          }
          changeProperty={(id, propertyId) => {
            const next = properties.find((p) => p.id === propertyId);
            if (!next) return;
            save({
              ...group,
              rules: rules.map((r) => (r.id === id ? makeFilterRule(next) : r)),
            });
          }}
          setGroupOperator={(operator: FilterGroupOperator) =>
            save({ ...group, operator })
          }
          clearRules={() => onChange([])}
        />
      </PopoverContent>
    </Popover>
  );
}

/** How many pages the step's filter picks out right now. */
function MatchCount({ source, step }: { source: DataSource; step: EditStep }) {
  const { t } = useTranslation();
  const { data: rows = [] } = useRows(source.id);
  const { person } = useCurrentPerson();
  const count = pagesToEdit(rows, step, source, { meId: person?.id }).length;
  return (
    <span className="button-steps__hint">
      {t("automation.matching", { count })}
    </span>
  );
}

function useSource(sourceId: ID | null): DataSource | undefined {
  const sources = useSources();
  return sources.find((s) => s.id === sourceId);
}

export function AddPageBody({
  step,
  onChange,
}: {
  step: AddStep;
  onChange: (step: ButtonStep) => void;
}) {
  const { t } = useTranslation();
  const source = useSource(step.sourceId);
  if (!source)
    return (
      <p className="button-steps__hint">{t("automation.pickDatabaseHint")}</p>
    );
  return (
    <>
      <Input
        placeholder={t("automation.pageTitle")}
        value={step.title}
        onChange={(e) => onChange({ ...step, title: e.target.value })}
      />
      <ValuesEditor
        forNewPage
        source={source}
        values={step.values}
        onChange={(values) => onChange({ ...step, values })}
      />
    </>
  );
}

export function EditPagesBody({
  step,
  onChange,
}: {
  step: EditStep;
  onChange: (step: ButtonStep) => void;
}) {
  const { t } = useTranslation();
  const source = useSource(step.sourceId);
  if (!source)
    return (
      <p className="button-steps__hint">{t("automation.pickDatabaseHint")}</p>
    );
  return (
    <>
      <div className="button-steps__where">
        <CardGroupLabel>{t("automation.wherePages")}</CardGroupLabel>
        <FilterEditor
          source={source}
          filters={step.filters}
          onChange={(filters) => onChange({ ...step, filters })}
        />
        <MatchCount source={source} step={step} />
      </div>
      <ValuesEditor
        source={source}
        values={step.values}
        onChange={(values) => onChange({ ...step, values })}
      />
    </>
  );
}
