import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Settings2 } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardGroupLabel } from "src/components/tiptap-ui-primitive/card";
import { Input } from "src/components/tiptap-ui-primitive/input";
import {
  Popover,
  PopoverContent,
  PopoverPortal,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { FilterEditor } from "./database-step";
import { ConfirmDialog } from "src/features/shell/confirm-dialog/confirm-dialog";
import { useToast } from "src/features/shell/toast";
import { usePageViewActions } from "src/features/pages/context/page-view-context";
import { useOptionalActivePage } from "src/features/pages/context/active-page-context";
import { useCurrentPerson } from "src/hooks/use-session";
import type { DatabaseProperty, Page } from "src/types";
import type { FilterGroup } from "src/types/filter-types";
import { AutomationDbBridge, type DatabaseRunEnv } from "./automation-db";
import { runSteps } from "./run-steps";
import { isRunnable, isUrl, type ButtonStep } from "./steps";
import { labelFor, stepsOfConfig } from "./database-steps";
import { StepEditor } from "./step-editor";
import "../button-node.scss";

type ButtonConfig = Extract<DatabaseProperty["config"], { type: "button" }>;

/**
 * Runs a row button's steps once, then goes away. The hooks the steps write
 * with are only mounted for the click, not once per row of a big table.
 */
export function RowRun({
  rowId,
  steps,
  onDone,
}: {
  rowId: string;
  steps: ButtonStep[];
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { show } = useToast();
  const { setTarget } = usePageViewActions();
  const { setActivePageId } = useOptionalActivePage();
  const env = useRef<DatabaseRunEnv | null>(null);
  const started = useRef(false);
  const [asking, setAsking] = useState<{
    message: string;
    answer: (yes: boolean) => void;
  } | null>(null);

  // The bridge fills `env` in its own effect, so the run waits a tick.
  const bridge = (
    <AutomationDbBridge
      rowId={rowId}
      envRef={env}
      onReady={() => {
        if (started.current) return;
        started.current = true;
        void (async () => {
          const e = env.current;
          if (!e) return onDone();
          const result = await runSteps(steps, {
            editable: true,
            confirm: (message) =>
              new Promise<boolean>((resolve) =>
                setAsking({
                  message: message.trim() || t("automation.confirmDefault"),
                  answer: resolve,
                }),
              ),
            insert: () => () => {},
            open: (target, mode) => {
              if (isUrl(target))
                window.open(target, "_blank", "noopener,noreferrer");
              else if (mode === "page") {
                setTarget(undefined);
                setActivePageId(target);
              } else
                setTarget({
                  pageId: target,
                  view: mode === "center" ? "Center" : "Peek",
                });
            },
            addPage: e.addPage,
            editPages: e.editPages,
            matches: e.matches,
          });
          const undo = result.undo
            ? { label: t("trash.undo"), onClick: result.undo }
            : undefined;
          if (result.error) {
            console.error("Button automation failed", result.error);
            show(t("automation.failed"), "error", undo);
          } else if (result.completed)
            show(t("automation.ran"), "success", undo);
          onDone();
        })();
      }}
    />
  );

  return (
    <>
      {bridge}
      <ConfirmDialog
        open={!!asking}
        message={asking?.message ?? ""}
        confirmLabel={t("automation.continue")}
        cancelLabel={t("automation.cancel")}
        destructive={false}
        onCancel={() => {
          asking?.answer(false);
          setAsking(null);
        }}
        onConfirm={() => {
          asking?.answer(true);
          setAsking(null);
        }}
      />
    </>
  );
}

/** The cell of a button property: runs its steps on this page. */
export function RowButton({
  config,
  record,
  properties,
  className,
}: {
  config: ButtonConfig;
  record: Page;
  properties: DatabaseProperty[];
  className?: string;
}) {
  const { person } = useCurrentPerson();
  const [running, setRunning] = useState(false);
  const steps = stepsOfConfig(config);
  const label = labelFor(config, record, properties, person?.id ?? null);
  return (
    <div className={className}>
      <Button
        variant="ghost"
        size="small"
        disabled={running || !steps.some(isRunnable)}
        onClick={(e) => {
          e.stopPropagation();
          setRunning(true);
        }}
      >
        <span className="tiptap-button-text">{label || "Button"}</span>
      </Button>
      {running && (
        <RowRun
          rowId={record.id}
          steps={steps}
          onDone={() => setRunning(false)}
        />
      )}
    </div>
  );
}

/** Editing a button property: its name, its steps, and a label for when a
 *  rule holds (a "Claim" that reads "Release" once it's yours). */
export function RowButtonConfig({
  config,
  source,
  onChange,
}: {
  config: ButtonConfig;
  source: Parameters<typeof StepEditor>[0]["rowSource"];
  onChange: (config: ButtonConfig) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const steps = stepsOfConfig(config);
  const swap = config.labelWhen;
  const setSwap = (next: { when: FilterGroup[]; label: string } | undefined) =>
    onChange({ ...config, labelWhen: next });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="button-steps__add">
          <Settings2 className="tiptap-button-icon" size={14} />
          <span className="tiptap-button-text">
            {t("automation.editButton")}
          </span>
        </Button>
      </PopoverTrigger>
      {/* In #root so the dark theme reaches the card, and above the
          property menu it opens from (z-index 9999). */}
      <PopoverPortal container={document.getElementById("root")}>
        <PopoverContent
          className="folio-button__pop"
          style={{ zIndex: 99991 }}
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Card className="folio-button__config">
            <div className="folio-button__config-name">
              <Input
                placeholder={t("automation.namePlaceholder")}
                value={config.label ?? ""}
                onChange={(e) => onChange({ ...config, label: e.target.value })}
              />
              <Button variant="primary" onClick={() => setOpen(false)}>
                <span className="tiptap-button-text">
                  {t("automation.done")}
                </span>
              </Button>
            </div>
            <div className="button-steps__when">
              <CardGroupLabel>{t("automation.labelWhen")}</CardGroupLabel>
              {source && (
                <FilterEditor
                  source={source}
                  filters={swap?.when ?? []}
                  onChange={(when) =>
                    setSwap(
                      when.length
                        ? { when, label: swap?.label ?? "" }
                        : undefined,
                    )
                  }
                />
              )}
              {swap && (
                <Input
                  placeholder={t("automation.labelWhenPlaceholder")}
                  value={swap.label}
                  onChange={(e) => setSwap({ ...swap, label: e.target.value })}
                />
              )}
            </div>
            <StepEditor
              rowSource={source}
              steps={steps}
              onChange={(next) =>
                onChange({ ...config, steps: next.length ? next : undefined })
              }
            />
          </Card>
        </PopoverContent>
      </PopoverPortal>
    </Popover>
  );
}
