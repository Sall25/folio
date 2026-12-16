import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { CellValue, DatabaseProperty, Page } from "src/types";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { useWorkspacePeople } from "../../hooks/use-workspace-people";
import { FormulaCell } from "../cells/formula-cell/formula-cell";
import { tryEvaluateFormulaTyped } from "./formula-evaluator";

interface FormulaPreviewProps {
  formula: string;
  properties: DatabaseProperty[];
  pages: Page[];
}

/** The formula's result for one row of the database, with arrows to try
 *  others. Only shown for a formula that evaluates without errors. */
export default function FormulaPreview({
  formula,
  properties,
  pages,
}: FormulaPreviewProps) {
  const { t } = useTranslation();
  const people = useWorkspacePeople();
  const [index, setIndex] = useState(0);

  if (pages.length === 0 || !formula.trim()) return null;
  const at = Math.min(index, pages.length - 1);
  const page = pages[at];

  const outcome = tryEvaluateFormulaTyped(formula, {
    properties,
    cellValues: page.values as Record<string, CellValue>,
    page,
    personName: (id) => people.find((p) => p.id === id)?.name,
  });

  return (
    <div className="formula-preview">
      <span>{t("database.formulaPreview.label")}</span>
      <span className="formula-preview__row" title={page.title}>
        {page.title || t("database.formulaPreview.untitled")}
      </span>
      <div className="formula-preview__result">
        {"result" in outcome ? (
          <FormulaCell result={outcome.result} people={people} />
        ) : (
          <span className="formula-preview__error">{outcome.error}</span>
        )}
      </div>
      {pages.length > 1 && (
        <div className="formula-preview__nav">
          <Button
            variant="ghost"
            aria-label={t("database.formulaPreview.previous")}
            onClick={() => setIndex((at - 1 + pages.length) % pages.length)}
          >
            <DynamicIcon name="chevron_left" size={16} />
          </Button>
          <Button
            variant="ghost"
            aria-label={t("database.formulaPreview.next")}
            onClick={() => setIndex((at + 1) % pages.length)}
          >
            <DynamicIcon name="chevron_right" size={16} />
          </Button>
        </div>
      )}
    </div>
  );
}
