import {
  ChevronDown,
  Maximize2,
  Plus,
  SlidersHorizontal,
  Ellipsis,
} from "src/components/icons";
import { useRef, useState } from "react";
import { useDebouncedCallback } from "use-debounce";
import { useTranslation } from "react-i18next";
import { useActivePageState } from "src/features/pages/context/active-page-context";
import type { DatabaseView, SavedView, ID } from "src/types";
import { useCreateDataSource } from "src/hooks/use-create-data-source";
import { makeDataSource } from "src/utils/make-data-source";
import { newId } from "src/lib/id";
import { ViewPlaceholder } from "./view-placeholder";
import { NewDatabaseMenu } from "./new-database-menu";
import { makeDefaultView } from "../../utils";
import "./data-source-picker.scss";
import { Card } from "src/components/tiptap-ui-primitive/card";
import { Button } from "src/components/tiptap-ui-primitive/button";
import "../database-title-bar/database-title-bar.scss";

/**
 * A database block that has no data source yet (just inserted from the slash
 * menu): the database as an empty table — a title to type into, the toolbar
 * and the view's empty body — with the "New database" menu beside it.
 * Typing a title, clicking the table or "New empty data source" creates it
 * (the block keeps its view, so a list stays a list); or link an existing one.
 */
export function DataSourcePicker({
  viewType,
  onSelect,
}: {
  /** The view the block was inserted as. */
  viewType: DatabaseView["type"];
  // savedView: when set, the caller should open a view of that layout on the
  // linked node (rather than the default).
  onSelect: (
    sourceId: ID,
    pageId?: ID,
    isLinked?: boolean,
    savedView?: SavedView,
    /** More views after savedView (a form's Responses table). */
    moreViews?: SavedView[],
    /** Typed in the empty table's title before the source existed. */
    title?: string,
  ) => void;
}) {
  const { t } = useTranslation();
  const createDataSource = useCreateDataSource();
  const { activePageId } = useActivePageState();

  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);

  // A new database is only a data source at first, held by this page: it
  // gets its own page when it's given a title (useDatabaseTitle).
  async function handleNew() {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    try {
      const source = makeDataSource({
        name: "",
        pageId: null,
        hostPageId: activePageId ?? null,
        sourceId: newId(),
        viewType,
      });
      await createDataSource.mutateAsync(source);
      // Whatever was typed meanwhile is the title.
      const typedTitle = titleRef.current?.value.trim() || undefined;

      // The view the block was inserted as, made with the new properties (a
      // board groups by its Status, a calendar uses its Date).
      // A form comes as a pair: the builder, and the answers as a table.
      const isForm = viewType === "form";
      onSelect(
        source.id,
        undefined,
        false,
        makeDefaultView(
          viewType,
          isForm
            ? t("database.form.builderView")
            : t(`database.views.${viewType}`),
          source.properties,
        ),
        isForm
          ? [
              makeDefaultView(
                "table",
                t("database.form.responsesView"),
                source.properties,
              ),
            ]
          : undefined,
        typedTitle,
      );
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  // Typing a title makes the database once the typing pauses (or at once on
  // leaving the field); the page follows from the title, as for any database.
  const createSoon = useDebouncedCallback(() => void handleNew(), 600);

  return (
    <Card
      className="db-setup"
      data-view-type={viewType}
      aria-label={t(`database.picker.selectFor.${viewType}`)}
    >
      {/* The database as it will be: an empty table to type a title into.
          Nothing exists until the title is typed or the table is used. */}
      <div className="db-setup__preview" aria-busy={creating || undefined}>
        <div className="db-setup__head">
          <div className="db-title-bar">
            <input
              ref={titleRef}
              className="db-title-bar__title"
              placeholder={t("database.picker.newDatabase")}
              aria-label={t("database.picker.newDatabase")}
              spellCheck={false}
              autoComplete="off"
              onInput={(e) => {
                if (e.currentTarget.value.trim()) createSoon();
              }}
              onBlur={(e) => {
                if (e.currentTarget.value.trim()) {
                  createSoon.cancel();
                  void handleNew();
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              // Inside a ProseMirror NodeView, as in the real title bar.
              onMouseDown={(e) => e.stopPropagation()}
              onKeyDownCapture={(e) => e.stopPropagation()}
            />
            <Button
              variant="ghost"
              className="db-title-bar__add-view"
              aria-label={t("database.picker.newEmpty")}
              onClick={() => void handleNew()}
            >
              <Plus size={14} className="tiptap-button-icon" />
            </Button>
            <Button
              variant="ghost"
              className="db-title-bar__options"
              aria-label={t("database.picker.newEmpty")}
              onClick={() => void handleNew()}
            >
              <Ellipsis size={14} className="tiptap-button-icon" />
            </Button>
          </div>
          <div
            className="db-setup__toolbar"
            aria-hidden="true"
            onClick={() => void handleNew()}
          >
            <Maximize2 size={14} />
            <SlidersHorizontal size={16} />
            <span className="db-setup__new">
              <span className="db-setup__new-label">
                {t("database.toolbar.new")}
              </span>
              <span className="db-setup__new-more">
                <ChevronDown size={14} />
              </span>
            </span>
          </div>
        </div>
        <div
          className="db-setup__body"
          role="button"
          tabIndex={0}
          aria-label={t("database.picker.newEmpty")}
          aria-disabled={creating || undefined}
          onClick={() => void handleNew()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              void handleNew();
            }
          }}
        >
          <ViewPlaceholder type={viewType} />
        </div>
      </div>

      <NewDatabaseMenu
        creating={creating}
        onNew={() => void handleNew()}
        onLink={(sourceId, pageId, savedView) =>
          onSelect(sourceId, pageId, true, savedView)
        }
      />
    </Card>
  );
}
