import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ListChecks } from "src/components/icons";
import { Card } from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "src/components/tiptap-ui-primitive/popover";
import { useDataSources } from "src/hooks/use-data-sources";
import type { DataSource, FormView, ID } from "src/types";
import { MenuRow } from "../../components/menu-row";
import "src/components/tiptap-node/image-upload-node/image-upload-card.scss";
import "src/components/tiptap-node/image-upload-node/image-add.scss";
import "./form-embed-node-view.scss";

// The fill page is only loaded for pages that hold a form.
const FormPage = lazy(() =>
  import("../../forms/form-page").then((m) => ({ default: m.FormPage })),
);

type FormChoice = { sourceId: ID; viewId: ID; title: string };

/** Every form of the databases the person can see. */
function formsOf(sources: DataSource[], fallback: string): FormChoice[] {
  return sources.flatMap((source) =>
    source.savedViews
      .filter((v): v is FormView => v.type === "form")
      .map((v) => ({
        sourceId: source.id,
        viewId: v.id,
        title: v.formTitle?.trim() || source.name?.trim() || fallback,
      })),
  );
}

// ── Empty block: choose a form ──────────────────────────────────────────────

function FormEmbedEmpty({ onPick }: { onPick: (form: FormChoice) => void }) {
  const { t } = useTranslation();
  const { data: sources } = useDataSources();
  const [open, setOpen] = useState(true);
  const forms = formsOf(
    (sources as DataSource[] | undefined) ?? [],
    t("database.form.embed.untitled"),
  );

  return (
    <div className="image-add" data-open={open || undefined}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <button
            type="button"
            className="image-add__row"
            onClick={() => setOpen(true)}
          >
            <ListChecks size={20} className="image-add__row-icon" />
            <span className="image-add__row-text">
              {t("database.form.embed.add")}
            </span>
          </button>
        </PopoverAnchor>

        <PopoverContent
          align="center"
          sideOffset={6}
          className="image-add__pop"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Card
            className="image-upload-card image-add__card form-embed__pick"
            onKeyDown={(e) => e.stopPropagation()}
          >
            {forms.length === 0 ? (
              <p
                className="image-upload-card__hint"
                style={{ textAlign: "center" }}
              >
                {t("database.form.embed.empty")}
              </p>
            ) : (
              forms.map((form) => (
                <MenuRow
                  key={`${form.sourceId}/${form.viewId}`}
                  Icon={ListChecks}
                  label={form.title}
                  onClick={() => onPick(form)}
                />
              ))
            )}
          </Card>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function FormEmbedNodeView({ node, updateAttributes }: NodeViewProps) {
  const { sourceId, viewId } = node.attrs as {
    sourceId: string | null;
    viewId: string | null;
  };

  return (
    <NodeViewWrapper
      className={sourceId && viewId ? "form-embed" : undefined}
      contentEditable={false}
    >
      {sourceId && viewId ? (
        <Suspense fallback={null}>
          <FormPage sourceId={sourceId} viewId={viewId} inline />
        </Suspense>
      ) : (
        <FormEmbedEmpty
          onPick={(form) =>
            updateAttributes({ sourceId: form.sourceId, viewId: form.viewId })
          }
        />
      )}
    </NodeViewWrapper>
  );
}
