import { useTranslation } from "react-i18next";
import { ArrowDownLeft } from "src/components/icons";
import {
  Card,
  CardBody,
  CardGroupLabel,
  CardHeader,
} from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { PageItemIcon } from "src/features/pages/page-item/page-item-icon";
import { useActivePageActions } from "src/features/pages/context/active-page-context";
import type { Page } from "src/types";
import "./page-backlinks.scss";
import { Button } from "src/components/tiptap-ui-primitive/button";

/**
 * "2 backlinks" under a page's title: the pages that link to it. Click for
 * the list; choosing one opens it. Nothing shows when no page links here.
 */
export function PageBacklinks({ pages }: { pages: Page[] }) {
  const { t } = useTranslation();
  const { setActivePageId } = useActivePageActions();
  if (pages.length === 0) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="page-backlinks">
          <ArrowDownLeft className="tiptap-button-icon" size={14} />
          <span className="tiptap-button-text">
            {t("backlinks.count", { count: pages.length })}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        className="page-backlinks-popover"
        style={{ zIndex: 99999 }}
      >
        {/* The popover has no surface of its own: the Card gives the
            background, border, radius and shadow, in every theme. */}
        <Card className="page-backlinks-card">
          <CardHeader>
            <CardGroupLabel>{t("backlinks.title")}</CardGroupLabel>
          </CardHeader>
          <CardBody>
            {pages.map((page) => (
              <Button
                key={page.id}
                type="button"
                role="listitem"
                variant="ghost"
                className="page-backlinks-card__item"
                onClick={() => setActivePageId(page.id)}
              >
                <PageItemIcon cover={page.cover} styles={{ fontSize: 15 }} />
                <span className="tiptap-button-text">
                  {page.title || t("page.newPage")}
                </span>
              </Button>
            ))}
          </CardBody>
        </Card>
      </PopoverContent>
    </Popover>
  );
}
