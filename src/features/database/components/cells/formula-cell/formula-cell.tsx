import { useMemo } from "react";
import type { PersonValue, SelectOption } from "src/types";
import type { FormulaResult } from "../../formula-editor/formula-evaluator";
import { CheckboxCellDisplay } from "../../../primitives/checkbox-cell-display";
import { DateCellDisplay } from "../../../primitives/date-cell-display";
import { MultiSelectCellDisplay } from "../../../primitives/multi-select-cell-display";
import { NumberCellDisplay } from "../../../primitives/number-cell-display";
import { PersonCellDisplay } from "../../../primitives/person-cell-display";

const NO_OPTIONS: SelectOption[] = [];
const NOOP = () => {};

/**
 * A formula's result, drawn the way a property of that type is drawn: a
 * checkbox, a number, a date, pills, people. The cell is still the formula's:
 * read-only, and worked out again whenever the row changes.
 */
export function FormulaCell({
  result,
  people,
  unwrapped,
  align = "left",
}: {
  result: FormulaResult;
  /** The workspace's people, so a person shows their photo. */
  people: PersonValue[];
  unwrapped?: boolean;
  align?: "left" | "right";
}) {
  const items = useMemo(
    () =>
      result.kind === "list"
        ? result.items.map<SelectOption>((label, i) => ({
            // The position too: a list can repeat a value, and ids are keys.
            id: `${i}:${label}`,
            label,
            color: "gray",
          }))
        : NO_OPTIONS,
    [result],
  );

  let content;
  switch (result.kind) {
    case "empty":
      content = <span className="formula-cell__value" data-empty="true" />;
      break;
    case "boolean":
      content = <CheckboxCellDisplay value={result.value} readonly />;
      break;
    case "number":
      content = (
        <NumberCellDisplay
          value={result.value}
          onChange={NOOP}
          format="number"
          readonly
          align={align}
        />
      );
      break;
    case "date":
      content = (
        <DateCellDisplay
          value={result.value}
          includeTime={result.hasTime}
          readonly
        />
      );
      break;
    case "range":
      content = (
        <DateCellDisplay
          value={{ start: result.start, end: result.end ?? undefined }}
          includeTime={result.start.length > 10}
          readonly
        />
      );
      break;
    case "list":
      content = (
        <MultiSelectCellDisplay value={items} options={items} readonly />
      );
      break;
    case "people":
      content = (
        <PersonCellDisplay
          value={result.people}
          people={people}
          onChange={NOOP}
          readonly
        />
      );
      break;
    default:
      content = <span className="formula-cell__value">{result.value}</span>;
  }

  return (
    <div className="db-cell" data-wrap={unwrapped ? "false" : "true"}>
      {content}
    </div>
  );
}
