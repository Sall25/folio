import { Node, mergeAttributes } from "@tiptap/core";
import {
  ReactNodeViewRenderer,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import {
  useRef,
  useState,
  useContext,
  type CSSProperties,
  type Ref,
} from "react";
import { useTranslation } from "react-i18next";
import { Settings2 } from "src/components/icons";
import {
  Popover,
  PopoverContent,
  PopoverPortal,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card } from "src/components/tiptap-ui-primitive/card";
import { Input } from "src/components/tiptap-ui-primitive/input";
import { useToast } from "src/features/shell/toast";
import { ConfirmDialog } from "src/features/shell/confirm-dialog/confirm-dialog";
import { usePageViewActions } from "src/features/pages/context/page-view-context";
import { insertBlocks, insertionPoint } from "./automation/insert-blocks";
import { QueryClientContext } from "@tanstack/react-query";
import {
  AutomationDbBridge,
  type DatabaseRunEnv,
} from "./automation/automation-db";
import { runSteps, type RunEnv } from "./automation/run-steps";
import { resolveBlocks, type DynamicKind } from "./automation/tokens";
import { formatDateHint } from "src/components/tiptap-ui/mention-menu/date-suggestions";
import { StepEditor } from "./automation/step-editor";
import {
  isRunnable,
  isUrl,
  newStep,
  stepsOf,
  type ButtonStep,
} from "./automation/steps";
import { useEditorEditable } from "./use-editor-editable";
import { useOptionalActivePage } from "src/features/pages/context/active-page-context";
import { ResizableNodeProvider } from "src/components/tiptap-node/resizable-node";
import { ResizableNodeContext } from "src/components/tiptap-node/resizable-node";
import "./button-node.scss";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    ctaButton: {
      insertButton: () => ReturnType;
    };
  }
}

const gearStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 26,
  height: 26,
  border: "1px solid var(--tt-border-color)",
  borderRadius: 6,
  background: "transparent",
  color: "var(--tt-text-secondary)",
  cursor: "pointer",
  flexShrink: 0,
};

// The button itself. Reads the resize context (present only in edit mode, where
// it's wrapped in ResizableNodeProvider) for the live nodeRef + drag starter.
function ButtonBody({
  className,
  label,
  width,
  editable,
  onActivate,
  backgroundColor = "var(--tt-color-highlight-gray)",
  justifyContent = "center",
  color = "var(--tt-text-primary)",
}: {
  className: string;
  label: string;
  width: number | null;
  editable: boolean;
  onActivate: () => void;
  backgroundColor?: string;
  justifyContent?: string;
  color?: string;
}) {
  const resize = useContext(ResizableNodeContext);
  const nodeRef = resize?.nodeRef;
  const startResize = resize?.handleResizeStart;

  return (
    <span
      ref={nodeRef as Ref<HTMLSpanElement> | undefined}
      className={className}
      role="button"
      tabIndex={0}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onActivate();
        }
      }}
      style={{
        position: "relative",
        cursor: "pointer",
        width: width ? `${width}px` : undefined,
        maxWidth: "100%",
        backgroundColor: backgroundColor,
        justifyContent,
        color,
      }}
    >
      {label || "Button"}

      {editable && startResize && (
        <span
          className="folio-button__resize"
          contentEditable={false}
          onMouseDown={(e) => startResize(e, "right")}
          onTouchStart={(e) => startResize(e, "right")}
          onClick={(e) => e.stopPropagation()}
          aria-hidden="true"
        >
          <span className="folio-button__resize-grip" />
        </span>
      )}
    </span>
  );
}

function ButtonView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  const { href, label, width } = node.attrs as {
    href: string | null;
    label: string;
    width: number | null;
  };
  const steps = stepsOf(node.attrs.steps);
  const editable = useEditorEditable(editor);
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  const { show } = useToast();
  const { setTarget } = usePageViewActions();
  // Optional: the node also renders on the landing, outside the app's providers.
  const { setActivePageId } = useOptionalActivePage();
  const [asking, setAsking] = useState<{
    message: string;
    answer: (yes: boolean) => void;
  } | null>(null);
  const running = useRef(false);
  // The database steps' hooks live in a bridge that's only mounted where the
  // app's data is (not on the landing page).
  const hasData = !!useContext(QueryClientContext);
  const dbEnv = useRef<DatabaseRunEnv | null>(null);

  const openTarget: RunEnv["open"] = (target, mode) => {
    if (isUrl(target)) {
      window.open(target, "_blank", "noopener,noreferrer");
    } else if (mode === "page") {
      setTarget(undefined);
      setActivePageId(target);
    } else {
      setTarget({
        pageId: target,
        view: mode === "center" ? "Center" : "Peek",
      });
    }
  };

  const run = async () => {
    if (running.current) return;
    running.current = true;
    try {
      const pos = getPos();
      const result = await runSteps(steps, {
        editable: editor.isEditable && pos != null,
        confirm: (message) =>
          new Promise<boolean>((resolve) =>
            setAsking({
              message: message.trim() || t("automation.confirmDefault"),
              answer: resolve,
            }),
          ),
        // The button may have moved while a confirmation was open.
        insert: (position, blocks) => {
          const at = getPos();
          return insertBlocks(
            editor,
            at == null
              ? editor.state.doc.content.size
              : insertionPoint(editor, at, node.nodeSize, position),
            // "Today", "Person who clicked"… as of this click.
            resolveBlocks(
              blocks,
              { now: new Date(), person: dbEnv.current?.person ?? null },
              (kind: DynamicKind) => t(`mention.dates.${kind}`),
              editor.schema.nodes.mention ? undefined : formatDateHint,
            ),
          );
        },
        open: openTarget,
        addPage: dbEnv.current?.addPage,
        editPages: dbEnv.current?.editPages,
      });
      if (result.error) {
        console.error("Button automation failed", result.error);
        show(
          t("automation.failed"),
          "error",
          result.undo
            ? { label: t("trash.undo"), onClick: result.undo }
            : undefined,
        );
      } else if (result.completed)
        show(
          t("automation.ran"),
          "success",
          result.undo
            ? { label: t("trash.undo"), onClick: result.undo }
            : undefined,
        );
    } finally {
      running.current = false;
    }
  };

  const navigate = () => {
    if (!href) return;
    openTarget(href, "page");
  };

  // The configuration: its steps. A button that only had a link gets it
  // as an "Open page" step, so there's one thing to edit.
  const setOpenConfig = (next: boolean) => {
    if (next && steps.length === 0 && href) {
      updateAttributes({
        steps: [{ ...newStep("open"), target: href }],
        href: null,
      });
    }
    setOpen(next);
  };

  // A configured button runs its steps (or follows its link); an
  // unconfigured one opens its settings.
  const handleClick = () => {
    if (steps.some(isRunnable)) {
      void run();
      return;
    }
    if (editable && !href) {
      setOpenConfig(true);
      return;
    }
    navigate();
  };

  const className = "folio-button";

  if (!editable) {
    return (
      <NodeViewWrapper
        as="div"
        className="folio-button-wrap"
        data-type="button"
        contentEditable={false}
      >
        <ButtonBody
          className={className}
          label={label}
          width={width}
          editable={false}
          onActivate={handleClick}
          backgroundColor={node.attrs.backgroundColor ?? undefined}
          justifyContent={node.attrs.nodeAlign ?? undefined}
          color={node.attrs.color ?? undefined}
        />
        {hasData && <AutomationDbBridge envRef={dbEnv} />}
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
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as="div"
      className="folio-button-wrap"
      data-type="button"
      contentEditable={false}
      style={{
        position: "relative",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 6,
        width: "100%",
      }}
    >
      <ResizableNodeProvider
        min={{ width: 80 }}
        onResizeEnd={({ width: w }) =>
          updateAttributes({ width: Math.round(w) })
        }
      >
        <ButtonBody
          className={className}
          label={label}
          width={width}
          editable
          onActivate={handleClick}
          backgroundColor={node.attrs.backgroundColor ?? undefined}
          justifyContent={node.attrs.nodeAlign ?? undefined}
          color={node.attrs.color ?? undefined}
        />
      </ResizableNodeProvider>

      <Popover open={open} onOpenChange={setOpenConfig}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Button settings"
            className="folio-button__settings"
            data-open={open}
            style={gearStyle}
          >
            <Settings2 size={14} />
          </button>
        </PopoverTrigger>
        <PopoverPortal container={document.getElementById("root")}>
          <PopoverContent
            className="folio-button__pop"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <Card className="folio-button__config">
              <div className="folio-button__config-name">
                <Input
                  placeholder={t("automation.namePlaceholder")}
                  value={label}
                  autoFocus
                  onChange={(e) => updateAttributes({ label: e.target.value })}
                />
                <Button variant="primary" onClick={() => setOpen(false)}>
                  <span className="tiptap-button-text">
                    {t("automation.done")}
                  </span>
                </Button>
              </div>
              <StepEditor
                steps={steps}
                onChange={(next: ButtonStep[]) =>
                  updateAttributes({ steps: next.length ? next : null })
                }
              />
            </Card>
          </PopoverContent>
        </PopoverPortal>
      </Popover>
      {hasData && <AutomationDbBridge envRef={dbEnv} />}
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
    </NodeViewWrapper>
  );
}

export const ButtonNode = Node.create({
  name: "ctaButton",
  group: "block",
  content: "block*",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      label: { default: "Button" },
      href: { default: null },
      width: { default: null },
      // What the button does when clicked (automation/steps.ts), as JSON.
      steps: {
        default: null,
        parseHTML: (el) => {
          try {
            const raw = el.getAttribute("data-steps");
            return raw ? JSON.parse(raw) : null;
          } catch {
            return null;
          }
        },
        renderHTML: (attrs) =>
          attrs.steps ? { "data-steps": JSON.stringify(attrs.steps) } : {},
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="button"]',
        getAttrs: (el) => ({
          label: (el as HTMLElement).textContent || "Button",
        }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "button" }),
      node.attrs.label ?? "",
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ButtonView);
  },

  addCommands() {
    return {
      insertButton:
        () =>
        ({ chain }) =>
          chain()
            .insertContent({
              type: "ctaButton",
              attrs: { label: "Button" },
            })
            .run(),
    };
  },
});
