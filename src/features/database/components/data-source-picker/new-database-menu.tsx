import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Columns3,
  Database,
  GanttChart,
  LayoutGrid,
  List as ListIcon,
  ListChecks,
  Plus,
  Share2,
  Table,
  X,
  type LucideIcon,
} from "src/components/icons";
import type { DatabaseView, DataSource, ID, SavedView } from "src/types";
import { PageItemIcon } from "src/features/pages/page-item/page-item-icon";
import { useDataSources } from "src/hooks/use-data-sources";
import { usePages } from "src/hooks/use-pages";
import "./data-source-picker.scss";

const VIEW_ICON: Record<DatabaseView["type"], LucideIcon> = {
  table: Table,
  board: Columns3,
  gallery: LayoutGrid,
  list: ListIcon,
  calendar: Calendar,
  timeline: GanttChart,
  graph: Share2,
  form: ListChecks,
};

/**
 * The "New database" menu of a database block that has no data source yet:
 * make an empty one, or link an existing one. × hides it.
 */
export function NewDatabaseMenu({
  creating,
  onNew,
  onLink,
}: {
  creating: boolean;
  onNew: () => void;
  /** Link an existing data source (optionally opening one of its views). */
  onLink: (sourceId: ID, pageId?: ID, savedView?: SavedView) => void;
}) {
  const { t } = useTranslation();
  const { data: sources, isLoading } = useDataSources();
  const { data: pages } = usePages();

  // menu: the two choices; link: the list of data sources; closed: × hides.
  const [panel, setPanel] = useState<"menu" | "link" | "closed">("menu");
  const [query, setQuery] = useState("");

  // Only databases with a page of their own (a title): one made from a
  // block and never named is still just that block.
  const filtered = ((sources as DataSource[]) ?? []).filter(
    (s) =>
      s.pageId != null &&
      s.name?.toLowerCase().includes(query.trim().toLowerCase()),
  );

  if (panel === "closed") return null;
  return (
    <div
      className="db-setup__menu"
      role="dialog"
      aria-label={t("database.picker.newDatabase")}
    >
      {panel === "menu" ? (
        <>
          <div className="db-setup__menu-head">
            <span className="db-setup__menu-title">
              {t("database.picker.newDatabase")}
            </span>
            <button
              type="button"
              className="db-setup__close"
              aria-label={t("actions.close")}
              onClick={() => setPanel("closed")}
            >
              <X size={14} />
            </button>
          </div>

          <button
            type="button"
            className="db-setup__item"
            disabled={creating}
            onClick={onNew}
          >
            <span className="db-setup__item-tile" aria-hidden="true">
              <Plus size={18} />
            </span>
            {t("database.picker.newEmpty")}
          </button>

          <div className="db-setup__divider" />

          <button
            type="button"
            className="db-setup__item db-setup__item--link"
            onClick={() => setPanel("link")}
          >
            <span
              className="db-setup__item-icon db-setup__item-icon--tile"
              aria-hidden="true"
            >
              <ArrowUpRight size={18} />
            </span>
            {t("database.picker.linkExisting")}
          </button>
        </>
      ) : (
        <>
          <div className="db-setup__menu-head">
            <button
              type="button"
              className="db-setup__close"
              aria-label={t("database.picker.back")}
              onClick={() => {
                setPanel("menu");
                setQuery("");
              }}
            >
              <ArrowLeft size={14} />
            </button>
            <span className="db-setup__menu-title">
              {t("database.picker.linkExisting")}
            </span>
          </div>

          <input
            className="db-setup__search"
            placeholder={t("database.picker.searchSources")}
            aria-label={t("database.picker.searchSources")}
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
          />

          <div className="db-setup__sources">
            {isLoading ? (
              <span className="db-setup__hint">
                {t("database.picker.loading")}
              </span>
            ) : filtered.length === 0 ? (
              <span className="db-setup__hint">
                {t("database.picker.none")}
              </span>
            ) : (
              filtered.map((s) => {
                const sourcePage = pages?.find((p) => p.id === s.pageId);
                const saved = s.savedViews ?? [];
                return (
                  <div key={s.id}>
                    <button
                      type="button"
                      className="db-setup__item db-setup__item--source"
                      onClick={() => onLink(s.id, s.pageId ?? undefined)}
                    >
                      <span className="db-setup__item-icon" aria-hidden="true">
                        {sourcePage ? (
                          <PageItemIcon
                            cover={sourcePage.cover}
                            styles={{ width: 16, height: 16 }}
                          />
                        ) : (
                          <Database size={16} />
                        )}
                      </span>
                      <span className="db-setup__item-text">{s.name}</span>
                    </button>
                    {saved.map((v) => {
                      const Icon = VIEW_ICON[v.type] ?? Database;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          className="db-setup__item db-setup__item--view"
                          onClick={() => onLink(s.id, s.pageId ?? undefined, v)}
                        >
                          <span
                            className="db-setup__item-icon"
                            aria-hidden="true"
                          >
                            <Icon size={14} />
                          </span>
                          <span className="db-setup__item-text">{v.name}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
