import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { Page } from "src/types";
import { usePagesBase } from "src/hooks/use-pages";
import { PageItemIcon } from "src/features/pages/page-item/page-item-icon";
import { useActivePageActions } from "src/features/pages/context/active-page-context";
import "src/features/database/components/row-mention/row-mention.scss";

/**
 * A mention of a page ("@" menu): an inline chip with the page's icon and
 * current title. Clicking it opens the page. (The block version is the
 * page link, from "/link".)
 */
export function PageMention({
  pageId,
  label,
}: {
  pageId: string;
  /** The title when the mention was made — shown if the page isn't loaded. */
  label?: string;
}) {
  const { t } = useTranslation();
  const { setActivePageId } = useActivePageActions();
  const selectPage = useCallback(
    (pages: Page[]) => pages.find((p) => p.id === pageId),
    [pageId],
  );
  const { data: page } = usePagesBase(selectPage);

  const gone = !page || page.deletedAt != null;
  const title = page?.title || label || t("page.newPage");

  return (
    <button
      type="button"
      className="row-mention page-mention"
      data-gone={gone || undefined}
      contentEditable={false}
      onClick={() => {
        if (!gone) setActivePageId(pageId);
      }}
    >
      {page && <PageItemIcon cover={page.cover} styles={{ fontSize: 12 }} />}
      <span className="row-mention__title">
        {gone ? t("rowMention.unavailable") : title}
      </span>
    </button>
  );
}
