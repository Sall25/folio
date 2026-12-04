import { memo, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-location";
import type { DataSource, ID, Page } from "src/types";
import { ArrowRight, Plus, PinOff, Table2 } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card } from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { useDataSources } from "src/hooks/use-data-sources";
import { useRecentPages } from "src/hooks/use-pages";
import { useSession } from "src/hooks/use-session";
import { spacePagePath } from "src/hooks/use-current-space";
import { useDataSource } from "src/features/database/hooks/use-data-source";
import { usePageTitles } from "src/features/database/hooks/use-page-titles";
import { recordMatchesFilters } from "src/features/database/utils/apply-filters";
import { sortRecords } from "src/features/database/utils/apply-sorts";
import { rowIdText, rowSummary } from "src/features/database/utils/row-summary";
import { ViewIcon } from "src/features/database/components/database-toolbar/view-icon";
import { useHomeViews, type HomeViewPin } from "./use-home-views";
import "../home-recent-row.scss";
import "./home-views-section.scss";

const ROWS_SHOWN = 6;

// Home views: database views you pinned from their view tab ("Pin to Home"),
// each as a card with the view's first rows — its filters and sorts applied —
// and a way into the full view. With none pinned, a card that says how.
export const HomeViewsSection = memo(function HomeViewsSection() {
  const { t } = useTranslation();
  const { pins, toggle } = useHomeViews();

  return (
    <section className="home-recent" aria-labelledby="home-views-title">
      <div className="home-views__head">
        <h2 id="home-views-title" className="home-recent__title">
          <Table2 size={15} aria-hidden />
          {t("home.views.title", "Home views")}
        </h2>
        {pins.length > 0 && (
          <ViewPicker pins={pins} onToggle={toggle}>
            <Button type="button" variant="ghost" className="home-views__add">
              <Plus size={14} aria-hidden />
              {t("home.views.add", "Add view")}
            </Button>
          </ViewPicker>
        )}
      </div>

      {pins.length === 0 ? (
        <EmptyCard pins={pins} onToggle={toggle} />
      ) : (
        <div className="home-views">
          {pins.map((pin) => (
            <HomeViewCard
              key={`${pin.sourceId}:${pin.viewId}`}
              pin={pin}
              onUnpin={() => toggle(pin.sourceId, pin.viewId)}
            />
          ))}
        </div>
      )}
    </section>
  );
});

function EmptyCard({
  pins,
  onToggle,
}: {
  pins: HomeViewPin[];
  onToggle: (sourceId: ID, viewId: ID) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="home-view home-view--empty">
      <Table2 size={40} strokeWidth={1.4} aria-hidden />
      <p>
        {t(
          "home.views.empty",
          "Pin a database view to quickly access it from Home.",
        )}
      </p>
      <ViewPicker pins={pins} onToggle={onToggle}>
        <button type="button" className="home-view__link">
          {t("home.views.select", "Select database")}
        </button>
      </ViewPicker>
    </div>
  );
}

// Every view of every database, to pin one from Home.
function ViewPicker({
  pins,
  onToggle,
  children,
}: {
  pins: HomeViewPin[];
  onToggle: (sourceId: ID, viewId: ID) => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data: sources = [] } = useDataSources();
  const rows = (sources as DataSource[]).flatMap((s) =>
    (s.views ?? []).map((v) => ({ source: s, view: v })),
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" sideOffset={6}>
        <Card className="home-views__picker">
          {rows.length === 0 ? (
            <p className="home-views__picker-none">
              {t("home.views.noDatabases", "No databases yet.")}
            </p>
          ) : (
            rows.map(({ source, view }) => {
              const pinned = pins.some(
                (p) => p.sourceId === source.id && p.viewId === view.id,
              );
              return (
                <Button
                  key={`${source.id}:${view.id}`}
                  type="button"
                  variant="ghost"
                  className="home-views__picker-row"
                  disabled={pinned}
                  onClick={() => {
                    onToggle(source.id, view.id);
                    setOpen(false);
                  }}
                >
                  <ViewIcon view={view} />
                  <span className="tiptap-button-text">
                    {(source.name || t("page.untitled")) + " · " + view.name}
                  </span>
                </Button>
              );
            })
          )}
        </Card>
      </PopoverContent>
    </Popover>
  );
}

function HomeViewCard({
  pin,
  onUnpin,
}: {
  pin: HomeViewPin;
  onUnpin: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { source, resolvedRecords } = useDataSource(pin.sourceId);
  const { data: allPages } = useRecentPages();
  const meId = useSession().session?.user.id ?? null;
  const titleOf = usePageTitles();

  const view = source?.views?.find((v) => v.id === pin.viewId);

  const rows = useMemo<Page[]>(() => {
    if (!source || !view) return [];
    const matching = resolvedRecords.filter(
      (r) =>
        r.deletedAt == null &&
        recordMatchesFilters(r, view.filters, source.properties, {
          meId,
          titleOf,
        }),
    );
    return sortRecords(matching, view.sorts, source.properties, { titleOf });
  }, [source, view, resolvedRecords, meId, titleOf]);

  if (!source || !view) {
    return (
      <div className="home-view home-view--missing">
        <span>
          {t("home.views.missing", "This view isn't available any more.")}
        </span>
        <button type="button" className="home-view__link" onClick={onUnpin}>
          {t("home.views.remove", "Remove")}
        </button>
      </div>
    );
  }

  const pageId = source.pageId ?? source.hostPageId ?? null;
  const page = pageId ? allPages?.find((p) => p.id === pageId) : undefined;
  const open = () => {
    if (!pageId) return;
    navigate({
      to: spacePagePath(page?.teamspaceId ?? null, pageId),
      hash: `view=${view.id}`,
    });
  };

  const shown = rows.slice(0, ROWS_SHOWN);

  return (
    <article className="home-view">
      <header className="home-view__head">
        <button type="button" className="home-view__title" onClick={open}>
          <ViewIcon view={view} />
          <span>
            {(source.name || t("page.untitled")) + " · " + view.name}
          </span>
        </button>
        <Button
          type="button"
          variant="ghost"
          className="home-view__unpin"
          tooltip={t("home.views.unpin", "Unpin from Home")}
          aria-label={t("home.views.unpin", "Unpin from Home")}
          onClick={onUnpin}
        >
          <PinOff size={14} className="tiptap-button-icon" />
        </Button>
      </header>

      {shown.length === 0 ? (
        <p className="home-view__none">
          {t("home.views.noRows", "No rows in this view.")}
        </p>
      ) : (
        <ul className="home-view__rows">
          {shown.map((row) => {
            const idText = rowIdText(row, source);
            const tags = rowSummary(row, source, 2);
            return (
              <li key={row.id}>
                <button
                  type="button"
                  className="home-view__row"
                  onClick={open}
                >
                  {idText && (
                    <span className="home-view__id">{idText}</span>
                  )}
                  <span className="home-view__row-title">
                    {row.title || t("page.untitled")}
                  </span>
                  <span className="home-view__tags">
                    {tags.map((tag) => (
                      <span key={tag.name} className="home-view__tag">
                        {tag.text}
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <footer className="home-view__foot">
        <span>
          {t("home.views.count", {
            count: rows.length,
            defaultValue_one: "{{count}} row",
            defaultValue_other: "{{count}} rows",
          })}
        </span>
        <button type="button" className="home-view__link" onClick={open}>
          {t("home.views.open", "Open view")}
          <ArrowRight size={14} aria-hidden />
        </button>
      </footer>
    </article>
  );
}
