import { useTranslation } from "react-i18next";
import { ArrowDownLeft } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { PageItemIcon } from "src/features/pages/page-item/page-item-icon";
import { useActivePageActions } from "src/features/pages/context/active-page-context";
import type { Page } from "src/types";
import "./page-backlinks.scss";

/**
 * "Linked to this page" under a page's title: one row per page that links
 * here, always visible. Choosing a row opens that page. Nothing shows when no
 * page links here.
 */
export function PageBacklinks({ pages }: { pages: Page[] }) {
  const { t } = useTranslation();
  const { setActivePageId } = useActivePageActions();
  if (pages.length === 0) return null;

  return (
    <section className="page-backlinks" aria-label={t("backlinks.title")}>
      <div className="page-backlinks__label">{t("backlinks.title")}</div>
      <div className="page-backlinks__list" role="list">
        {pages.map((page) => (
          <Button
            key={page.id}
            variant="ghost"
            role="listitem"
            className="page-backlinks__item"
            onClick={() => setActivePageId(page.id)}
          >
            <ArrowDownLeft size={14} className="page-backlinks__arrow" />
            <PageItemIcon cover={page.cover} styles={{ fontSize: 15 }} />
            <span className="page-backlinks__title">
              {page.title || t("page.newPage")}
            </span>
          </Button>
        ))}
      </div>
    </section>
  );
}
