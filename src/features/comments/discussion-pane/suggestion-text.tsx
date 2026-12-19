import type { SuggestionSummary } from "src/components/tiptap-extension/suggest-changes/suggest-changes";
import { clipText } from "./use-suggestions";

/** What a suggestion changes: the deleted text struck through, the added
 *  text underlined, as in the page. */
export function SuggestionText({
  suggestion,
  max,
}: {
  suggestion: SuggestionSummary;
  max?: number;
}) {
  const { deleted, inserted } = suggestion;
  return (
    <span className="suggestion-text">
      {deleted && (
        <del className="suggestion-deletion">{clipText(deleted, max)}</del>
      )}
      {deleted && inserted && " "}
      {inserted && (
        <ins className="suggestion-insertion">{clipText(inserted, max)}</ins>
      )}
    </span>
  );
}
