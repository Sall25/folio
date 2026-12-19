import { useTranslation } from "react-i18next";
import { usePageCapabilities } from "src/hooks/use-page-role";
import type { ID } from "src/types";
import { SuggestedVersionsList } from "src/features/editor/suggestions/suggested-versions";
import { useSentCopies } from "src/features/editor/suggestions/use-sent-copies";

/**
 * Version history's "Suggested" group: the versions people sent of the
 * page, above its saved versions, for the people who can edit it. View
 * closes the history and opens the version's review.
 */
export function VersionHistorySuggested({
  pageId,
  onView,
}: {
  pageId: ID | null;
  onView: () => void;
}) {
  const { t } = useTranslation();
  const { canEditContent } = usePageCapabilities(pageId);
  const { data: copies = [] } = useSentCopies(pageId, canEditContent);
  if (!pageId || copies.length === 0) return null;
  return (
    <div className="vh-suggested">
      <div className="vh-group-label">
        {t("suggestions.versions.title", "Suggested versions")}
      </div>
      <SuggestedVersionsList pageId={pageId} copies={copies} onView={onView} />
    </div>
  );
}
