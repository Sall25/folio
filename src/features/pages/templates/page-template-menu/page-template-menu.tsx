import { useTranslation } from "react-i18next";
import { Button, ButtonGroup } from "src/components/tiptap-ui-primitive/button";
import { LayoutTemplate, FileText } from "src/components/icons";
import { useActivePageState } from "src/features/pages/context/active-page-context";
import { usePatchPage } from "src/hooks/use-patch-page";
import { patchPage } from "src/api/pages";
import { useTemplates } from "../templates-context";

// A page turned into a template remembers its category (in its settings) and
// goes back to it; one made as a template, or from before this, goes Private.
const DEFAULT_PAGE_CATEGORY = "Private";

export function PageTemplateMenu() {
  const { t } = useTranslation();
  const { onSaveOpenChange } = useTemplates();
  const { activePage } = useActivePageState();
  const { mutateAsync } = usePatchPage(({ id, patch }) => patchPage(id, patch));

  if (!activePage) return null;

  const isTemplate = activePage.category === "Template";

  const toggle = async () => {
    // Into a template: ask for a name and a line first (SaveTemplateDialog).
    if (!isTemplate) {
      onSaveOpenChange?.(true);
      return;
    }
    const { templateFromCategory, ...settings } = activePage.settings;
    await mutateAsync({
      id: activePage.id,
      patch: {
        category: templateFromCategory ?? DEFAULT_PAGE_CATEGORY,
        settings,
      },
    });
  };

  return (
    <ButtonGroup style={{ minWidth: 180 }} orientation="vertical">
      <Button
        variant="ghost"
        style={{ width: "100%", justifyContent: "flex-start", gap: 10 }}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
      >
        {isTemplate ? (
          <FileText className="tiptap-button-icon" />
        ) : (
          <LayoutTemplate className="tiptap-button-icon" />
        )}
        <span>
          {isTemplate
            ? t("templates.turnIntoPage")
            : t("templates.turnIntoTemplate")}
        </span>
      </Button>
    </ButtonGroup>
  );
}
