import { useTranslation } from "react-i18next";
import type { Page } from "src/types";
import type { Editor } from "@tiptap/react";
import { useTemplates } from "src/hooks/use-templates";
import { usePatchPage } from "src/hooks/use-patch-page";
import { patchPage as patchPageApi } from "src/api/pages";
import { useFillPageFromTemplate } from "../use-fill-page-from-template";
import { PageItemIcon } from "../../page-item/page-item-icon";
import { FileText } from "src/components/icons";
import "./template-choice-panel.scss";

// Shown on an empty page. Mirrors RecordPropertyPanel: takes `page`, self-contained
// hooks, patches via usePatchPage. Picking a template fills THIS page rather than
// creating a new one. The target editor is passed in explicitly, because callers
// like PageCenterView run their own useEditor instance (not the main one).
export function TemplateChoicePanel({
  page,
  editor,
  onDismiss,
}: {
  page: Page;
  editor: Editor | null;
  onDismiss?: () => void;
}) {
  const { t } = useTranslation();
  const { data: templates } = useTemplates();
  const patchPage = usePatchPage(({ id, patch }) => patchPageApi(id, patch));

  const fillPage = useFillPageFromTemplate();

  const applyTemplate = async (template: Page) => {
    // Sub-pages and databases are copied under this page; the body, cover and
    // settings come back to be put on it.
    const filled = await fillPage(template, page);
    if (!filled) return;
    const { content: body, cover, settings } = filled;

    if (editor) {
      // Content → live editor doc so the open page updates now; emitUpdate fires
      // your update handler so the debounced save persists it.
      editor.commands.setContent(structuredClone(body), {
        emitUpdate: true,
      });
      patchPage.mutate({ id: page.id, patch: { cover, settings } });
    } else {
      // Fallback when no editor is available.
      patchPage.mutate({
        id: page.id,
        patch: { content: structuredClone(body), cover, settings },
      });
    }
    onDismiss?.();
  };

  return (
    <div className="template-choice-panel" contentEditable={false}>
      <div className="template-choice-panel__label">
        {t("templates.startWith")}
      </div>

      <button
        type="button"
        className="template-choice-panel__row"
        onClick={() => onDismiss?.()}
      >
        <span className="template-choice-panel__icon">
          <FileText size={16} />
        </span>
        <span className="template-choice-panel__name">
          {t("templates.blankPage")}
        </span>
      </button>

      {(templates ?? []).map((template) => (
        <button
          key={template.id}
          type="button"
          className="template-choice-panel__row"
          onClick={() => void applyTemplate(template)}
        >
          <span className="template-choice-panel__icon">
            <PageItemIcon cover={template.cover} />
          </span>
          <span className="template-choice-panel__name">
            {template.title || t("page.untitled")}
          </span>
        </button>
      ))}
    </div>
  );
}
