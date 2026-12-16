// The database NodeView. Responsibilities kept here are orchestration only:
//   - load the DataSource + view state
//   - call the focused hooks (records, view-switch, title, column layout,
//     bridge publish, node sync, chip visibility)
//   - assemble the chrome (cover, toolbar, title bar, filter/sort chips)
//   - branch to the six view renderers (table is node-rendered; the other five
//     are still imperative)

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Editor, NodeViewProps } from "@tiptap/core";
import { NodeViewWrapper } from "@tiptap/react";
import { CardItemGroup } from "src/components/tiptap-ui-primitive/card";
import { usePage } from "src/hooks/use-pages";
import { useDataSource } from "../../hooks/use-data-source";
import { useDatabase } from "../../hooks/use-database";
import { DatabaseProvider } from "../../context/database-provider";
import { DatabaseToolbar } from "../../components/database-toolbar";
import { DatabaseTitleBar } from "../../components/database-title-bar";
import { DataSourcePicker } from "../../components/data-source-picker/data-source-picker";
import { requestTitleFocus } from "../../hooks/title-focus";
import { NewDatabaseMenu } from "../../components/data-source-picker/new-database-menu";
import { useCreateDataSource } from "src/hooks/use-create-data-source";
import { makeDataSource } from "src/utils/make-data-source";
import { makeDefaultView } from "src/utils/make-default-view";
import { newId } from "src/lib/id";
import {
  draftSourceOf,
  ensureSourcePersisted,
  forgetDraftSource,
  isDraftSource,
  registerDraftSource,
  setSampleCards,
  takeDraftSamples,
  updateDraftSource,
} from "src/lib/draft-sources";
import { queryKeys } from "src/lib/queryKeys";
import { DatabaseBoardNodeView } from "../database-board-node-view";
import { SAMPLE_CARDS } from "../database-timeline-node-view/timeline-sample-bars";
import { getColumnDefs } from "../database-board-node-view/utils/get-column-defs";
import { DatabaseGalleryNodeView } from "../database-gallery-node-view/database-gallery-node-view";
import { DatabaseListNodeView } from "../database-list-node-view/database-list-node-view";
import { DatabaseCalendarNodeView } from "../database-calendar-node-view";
import { DatabaseTimelineNodeView } from "../database-timeline-node-view/database-timeline-node-view";
import { DatabaseGraphNodeView } from "../database-graph-node-view";
import { DatabaseTableBody } from "../database-table-node";
import { useDatabaseColumnLayout } from "../../hooks/use-database-column-layout";
import { useDbVisibleWidth } from "../../hooks/use-db-visible-width";
import { useDatabaseBridgePublish } from "../../hooks/use-database-bridge-publish";
import {
  useDatabaseSeed,
  useDatabaseCellSync,
  removeRecordNode,
  insertRecordNode,
} from "../../hooks/use-database-seed";
import { useTableRecords } from "../../hooks/use-table-records";
import { useViewSwitch } from "../../hooks/use-view-switch";

import {
  DEFAULT_CONFIGS,
  type DataSource,
  type DatabaseAttrs,
  type ID,
  type DatabaseProperty,
  type ListView,
  type TableView,
  type Page,
  type DatabaseView,
  type SavedView,
} from "src/types";
import { useTranslation } from "react-i18next";
import { DEFAULT_LOAD_LIMIT } from "../../utils/load-limit";
import { placementSeed } from "../../utils/view-placement";
import "./database-node.scss";
import { SelectionToolbar } from "../../components/selection-toolbar";
import {
  NewRowEditActionsProvider,
  NewRowEditStateProvider,
} from "../../context/new-row-edit-provider";
import { useActivePageState } from "src/features/pages/context/active-page-context";
import {
  useActiveViewFromHash,
  useBoardLayout,
  useDatabaseAlign,
  useListLayout,
  useMeasureViewDims,
  useSyncViews,
} from "../../hooks";
import { ChipsRow } from "../../components/chips-row";
import { PersonFilterBar } from "../../components/person-filter-bar";
import { DatabaseFormNodeView } from "../database-form-node-view";
import { Spacer } from "src/components/tiptap-ui-primitive/spacer";
import { usePageViewState } from "src/features/pages/context/page-view-context";
import { setColumnHint } from "../../utils/skeleton-hints";
import { DatabaseLoadingSkeletonWithDims } from "../../components/database-loading-skeleton-with-dims/database-loading-skeleton-with-dims";
import { useTableLayout } from "../../hooks/use-table-layout";
import { useGalleryLayout } from "../../hooks/use-gallery-layout";
import { useDatabaseContext } from "../../context/database-context";
import { FormulaTriggers } from "../../components/formula-editor/formula-trigger-runner";
import { useNewRowEditState } from "../../context/new-row-edit-context";
import { useCalendarLayout } from "../../hooks/use-calendar-layout";
import { useCalendarViewState } from "../../context/calendar-view-context";
import { useTimelineViewState } from "../../context";
import { useTimelineLayout } from "../../hooks/use-timeline-layout";
import { recordOpenerBlock } from "../../utils/record-opener";

// An attribute change; a database's ids may be cleared with null.
type AttrsPatch = { [K in keyof DatabaseAttrs]?: DatabaseAttrs[K] | null };

const EMPTY_SOURCE = { properties: [] };
// Views that show as the real view, empty, while the block has no data source.
const DRAFT_VIEW_TYPES: ReadonlySet<DatabaseView["type"]> = new Set([
  "table",
  "gallery",
  "board",
  "list",
  "calendar",
  "timeline",
  "form",
  "graph",
]);
const EMPTY_PROPERTIES: DatabaseProperty[] = [];

function DatabaseNodeViewBody({
  locked,
  editor,
  attrs,
}: {
  locked: boolean;
  editor: Editor;
  attrs: DatabaseAttrs;
}) {
  const { t } = useTranslation();
  const {
    db,
    source,
    sortedRecords,
    subItems,
    parentPropertyId,
    reorderRecord,
  } = useDatabaseContext();
  const activeView = db.activeView;
  const tableRef = useRef<HTMLDivElement>(null);
  const {
    updatePropertiesAsync,
    resolvedRecords,
    isLoading,
    setCellValue,
    addRecordAsync,
  } = useDataSource(source?.id);

  // Sub-items: a new row under `parentId`, which opens to show it.
  const setRowOpen = db.setRowOpen;
  const addSubItem = useCallback(
    (parentId: string) => {
      if (!parentPropertyId) return;
      setRowOpen(parentId, true);
      const seed = placementSeed(
        activeView,
        source?.properties ?? [],
        new Date(),
      );
      void addRecordAsync({
        title: "",
        // Relations are stored as bare row ids.
        values: { [parentPropertyId]: [parentId] } as unknown as Page["values"],
        ...(seed ? { defaults: seed } : {}),
      });
    },
    [parentPropertyId, setRowOpen, addRecordAsync, activeView, source],
  );

  const { data: templatePage } = usePage(attrs.templateId ?? null);

  const {
    widthFor,
    draftWidths,
    gridTemplateColumns,
    bodyGridTemplateColumns,
    commitColumnWidth,
  } = useDatabaseColumnLayout({
    properties: source?.properties ?? EMPTY_PROPERTIES,
    activeView,
    locked,
    tableRef,
    updatePropertiesAsync,
  });

  const { editingRecordId } = useNewRowEditState();

  // ── Filtered → searched → sorted → grouped records + row layout ───────────
  const { collapsedKeys } = useTableRecords({
    resolvedRecords,
    source: source ?? undefined,
    db,
    editingRecordId,
  });

  // Both run (Rules of Hooks); the inactive one returns a flat/empty layout
  // cheaply since its view-type guard fails.
  const { tableLayout } = useTableLayout(sortedRecords, source ?? null, db);
  const { listLayout } = useListLayout(sortedRecords, source ?? null, db);
  const { boardLayout } = useBoardLayout(sortedRecords, source ?? null, db);
  const { galleryLayout } = useGalleryLayout(sortedRecords, db);
  const { year, month } = useCalendarViewState();
  const { calendarLayout } = useCalendarLayout(
    sortedRecords,
    source ?? null,
    db,
    year,
    month,
  );

  const { year: tlYear, month: tlMonth, day: tlDay } = useTimelineViewState();
  // This is the layout the bars are placed from, published to them over the
  // bridge, and the grid draws a second instance of it. Neither is told how
  // much context to build, so the two cannot be given different columns —
  // which, when they were, put every bar at an offset the grid had left
  // behind (padFor).
  const { timelineLayout } = useTimelineLayout(
    sortedRecords,
    source ?? null,
    db,
    tlYear,
    tlMonth,
    tlDay,
  );

  const allRowSlots =
    activeView?.type === "list"
      ? listLayout.rowSlots
      : activeView?.type === "timeline"
        ? sortedRecords.map((r) => r.id)
        : tableLayout.rowSlots;

  // ── Load limit (table and list, ungrouped): the first N rows, then
  //    "Load more". Rows past it aren't placed, so they don't render. ──
  const limitable =
    (activeView?.type === "table" && tableLayout.headers.length === 0) ||
    (activeView?.type === "list" && listLayout.headers.length === 0);
  const loadLimit =
    (activeView as TableView | ListView | undefined)?.loadLimit ??
    DEFAULT_LOAD_LIMIT;
  // Extra rows loaded with "Load more", for this view only.
  const [loaded, setLoaded] = useState({ viewId: "", extra: 0 });
  const extra = loaded.viewId === activeView?.id ? loaded.extra : 0;
  const shownRows = loadLimit > 0 ? loadLimit + extra : Infinity;
  // Memoised: the bridge republishes when this array changes.
  const activeRowSlots = useMemo(() => {
    if (!limitable || allRowSlots.length <= shownRows) return allRowSlots;
    const shown = allRowSlots.slice(0, shownRows);
    // A row being added (or edited) stays in view past the limit.
    return editingRecordId && !shown.includes(editingRecordId)
      ? [...shown, editingRecordId]
      : shown;
  }, [limitable, allRowSlots, shownRows, editingRecordId]);
  const hiddenRows = allRowSlots.length - activeRowSlots.length;
  const loadMore = hiddenRows > 0 && (
    <button
      type="button"
      className="db-load-more"
      contentEditable={false}
      onClick={() =>
        setLoaded({
          viewId: activeView?.id ?? "",
          extra: extra + (loadLimit || DEFAULT_LOAD_LIMIT),
        })
      }
    >
      {t("database.loadMore")}
      <span className="db-load-more__count">{hiddenRows}</span>
    </button>
  );

  useDatabaseBridgePublish({
    editor,
    attrs,
    properties: source?.properties ?? EMPTY_PROPERTIES,
    activeView,
    locked,
    resolvedRecords,
    sortedRecords,
    draftWidths,
    rowSlots: activeRowSlots,
    hasSource: !!source,
    setCellValue,
    updateProperty: db.updateProperty,
    templateCover: templatePage?.cover ?? null,
    boardLayout,
    galleryLayout,
    calendarLayout,
    timelineLayout,
    subItems,
    setRowOpen,
    addSubItem,
    reorderRecord,
  });

  // Seed record/cell nodes once at creation; keep cells matching properties.
  useDatabaseSeed({
    editor,
    databaseId: attrs.id ?? null,
    sourceId: attrs.sourceId ?? null,
    records: resolvedRecords,
    properties: source?.properties ?? [],
    ready: !isLoading && !!source,
  });

  useDatabaseCellSync({
    editor,
    databaseId: attrs.id ?? null,
    properties: source?.properties ?? [],
    ready: !isLoading && !!source,
  });

  useMeasureViewDims(
    attrs.id,
    activeView?.type ?? "table",
    !isLoading && !!source,
    activeView?.id,
    sortedRecords.length,
  );

  // ── View branches ─────────────────────────────────────────────────────────
  if (activeView?.type === "board") return <DatabaseBoardNodeView />;
  if (activeView?.type === "gallery") return <DatabaseGalleryNodeView />;
  if (activeView?.type === "list")
    return (
      <>
        <DatabaseListNodeView />
        {loadMore}
      </>
    );
  if (activeView?.type === "calendar") return <DatabaseCalendarNodeView />;
  if (activeView?.type === "timeline") return <DatabaseTimelineNodeView />;
  if (activeView?.type === "graph") return <DatabaseGraphNodeView />;
  if (activeView?.type === "form") return <DatabaseFormNodeView />;

  // ── Table view (node-rendered) ────────────────────────────────────────────
  return (
    <>
      <DatabaseTableBody
        tableRef={tableRef}
        gridTemplateColumns={gridTemplateColumns}
        bodyGridTemplateColumns={bodyGridTemplateColumns}
        widthFor={widthFor}
        onCommitColumnWidth={commitColumnWidth}
        collapsedKeys={collapsedKeys}
      />
      {loadMore}
    </>
  );
}

export function DatabaseNodeView({
  node,
  editor,
  getPos,
  updateAttributes: updateNodeAttributes,
}: NodeViewProps) {
  const nodeAttrs = node.attrs as DatabaseAttrs;
  const locked = !!nodeAttrs.locked;

  // ── A database block with no data source yet ──────────────────────────────
  // A table, gallery or board shows as the real view, empty, over a draft
  // source that lives on this device only. The first thing that needs the
  // source on the server (a title, a row, a property) makes it
  // (lib/draft-sources), with this same view still mounted: nothing swaps
  // when the page is created.
  const { activePageId: hostPageId } = useActivePageState();
  const { mutateAsync: createSourceAsync, isPending: creatingSource } =
    useCreateDataSource();
  const [draftSource] = useState(() => {
    const viewType = nodeAttrs.views[0]?.type ?? "table";
    if (nodeAttrs.sourceId || !DRAFT_VIEW_TYPES.has(viewType)) return null;
    const draft = makeDataSource({
      name: "",
      pageId: null,
      hostPageId: hostPageId ?? null,
      sourceId: newId(),
      viewType,
    });
    registerDraftSource(draft, async () => {});
    return draft;
  });

  // What the rest of the block sees while it's a draft: the draft's id as its
  // source (so a row, a property or the toolbar find it like any other), and
  // — for a board, inserted before its source exists — a view that groups by
  // the draft's Status. updateAttributes below keeps the draft's id out of
  // the document until the source is made.
  const attrs = useMemo(() => {
    if (!draftSource) return nodeAttrs;
    let next = nodeAttrs.sourceId
      ? nodeAttrs
      : { ...nodeAttrs, sourceId: draftSource.id };
    const view = next.views[0];
    if (view?.type === "board" && !view.groupByPropertyId) {
      const grouped = makeDefaultView(
        "board",
        view.name,
        draftSource.properties,
      );
      if (grouped.type === "board" && grouped.groupByPropertyId) {
        next = {
          ...next,
          views: [
            { ...view, groupByPropertyId: grouped.groupByPropertyId },
            ...next.views.slice(1),
          ],
        };
      }
    }
    if (
      (view?.type === "calendar" && !view.datePropertyId) ||
      (view?.type === "timeline" && !view.startDatePropertyId)
    ) {
      const dateProp = draftSource.properties.find(
        (p) => p.config.type === "date",
      );
      if (dateProp) {
        const key =
          view.type === "calendar" ? "datePropertyId" : "startDatePropertyId";
        next = {
          ...next,
          views: [{ ...view, [key]: dateProp.id }, ...next.views.slice(1)],
        };
      }
    }
    if (view?.type === "form" && view.questions.length === 0) {
      // A form inserted before its source exists: it asks what the draft
      // starts with — the title, required, and its choice.
      const title = draftSource.properties.find(
        (p) => p.config.type === "title",
      );
      const choice = draftSource.properties.find(
        (p) => p.config.type === "select",
      );
      const questions = [
        ...(title ? [{ propertyId: title.id, required: true }] : []),
        ...(choice ? [{ propertyId: choice.id }] : []),
      ];
      if (questions.length > 0) {
        next = {
          ...next,
          views: [{ ...view, questions }, ...next.views.slice(1)],
        };
      }
    }
    return next;
  }, [nodeAttrs, draftSource]);

  const updateAttributes = useCallback(
    (patch: AttrsPatch) =>
      updateNodeAttributes(
        isDraftSource(patch.sourceId) ? { ...patch, sourceId: null } : patch,
      ),
    [updateNodeAttributes],
  );

  // ── DataSource + view state ───────────────────────────────────────────────
  const {
    source,
    isLoading,
    setCellValue,
    updatePropertiesAsync,
    updateSourceMetaAsync,
    registerViewsAsync,
    unregisterViewsAsync,
    resolvedRecords,
    addRecordAsync,
    removeRecordAsync,
  } = useDataSource(attrs.sourceId);

  const [editingRecordId, setEditingRecordId] = useState<ID | null>(null);

  const cancelEmptyRecord = useCallback(
    (recordId: ID) => {
      // Remove the record node from the editor, then delete the page.
      if (editor && attrs.id) removeRecordNode(editor, attrs.id, recordId);
      removeRecordAsync(recordId);
      setEditingRecordId(null);
    },
    [editor, attrs.id, removeRecordAsync],
  );

  const attrsRef = useRef(attrs);
  const nodeAttrsRef = useRef(nodeAttrs);
  useEffect(() => {
    attrsRef.current = attrs;
    nodeAttrsRef.current = nodeAttrs;
  }, [attrs, nodeAttrs]);

  // The three example cards of a new timeline, made real with the database:
  // each a page dated around today, with its node in the block. Through a ref
  // because the draft's persist function is registered once, and these
  // read what is current when it runs.
  const { t } = useTranslation();
  const makeSampleCardsRef = useRef<(made: DataSource) => Promise<void>>(
    async () => {},
  );
  useEffect(() => {
    makeSampleCardsRef.current = async (made) => {
      const startId = attrsRef.current.views.find(
        (v) => v.type === "timeline",
      )?.startDatePropertyId;
      if (!startId || !editor || !attrsRef.current.id) return;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const dayFrom = (offset: number) => {
        const d = new Date(today);
        d.setDate(d.getDate() + offset);
        return d.toISOString();
      };
      const ids: ID[] = [];
      try {
        for (const [i, card] of SAMPLE_CARDS.entries()) {
          const page = await addRecordAsync({
            title: t("database.timeline.sampleCard", { n: i + 1 }),
            values: {
              [startId]: {
                start: dayFrom(card.from),
                end: dayFrom(card.from + card.days - 1),
              },
            },
          });
          ids.push(page.id);
          insertRecordNode(
            editor,
            attrsRef.current.id,
            made.id,
            page,
            made.properties,
          );
        }
      } catch (error) {
        console.error("Failed to create the example cards", error);
      }
      setSampleCards(made.id, ids);
    };
  }, [editor, addRecordAsync, t]);

  // Makes the draft real: created on the server, then the block points at it.
  useEffect(() => {
    if (!draftSource || nodeAttrs.sourceId) return;
    registerDraftSource(draftSource, async () => {
      const made = draftSourceOf(draftSource.id) ?? draftSource;
      await createSourceAsync(made);
      forgetDraftSource(draftSource.id);
      if (!nodeAttrsRef.current.sourceId) {
        updateNodeAttributes({
          ...attrsRef.current,
          sourceId: draftSource.id,
        });
      }
      if (takeDraftSamples(draftSource.id)) {
        await makeSampleCardsRef.current(made);
      }
    });
    return () => {
      // Gone before it was made: nothing was saved, nothing to clean up.
      forgetDraftSource(draftSource.id);
    };
  }, [
    draftSource,
    nodeAttrs.sourceId,
    createSourceAsync,
    updateNodeAttributes,
  ]);

  // A board view added to a draft (switching a new table to Board) has nothing
  // to group by yet — the draft only has Name. Give the draft a
  // Status and group by it, so the real board shows at once, not a starter.
  const queryClient = useQueryClient();
  useLayoutEffect(() => {
    if (!draftSource || nodeAttrs.sourceId) return;
    const current = draftSourceOf(draftSource.id);
    if (!current) return;
    const groupOf = (view: DatabaseView) =>
      current.properties.find(
        (p) =>
          p.id === (view as { groupByPropertyId?: string }).groupByPropertyId,
      );
    // A board with no columns to show: no group, a group with no options, or
    // empty groups hidden (a draft has no cards, so it would show nothing).
    const bare = (view: DatabaseView) =>
      view.type === "board" &&
      (getColumnDefs(groupOf(view)).length === 0 || !view.showEmptyGroups);
    const needing = new Set(attrs.views.filter(bare).map((v) => v.id));
    if (needing.size === 0) return;
    const needsStatus = (view: DatabaseView) =>
      getColumnDefs(groupOf(view)).length === 0;
    const missing = attrs.views.some(
      (v) => needing.has(v.id) && needsStatus(v),
    );
    let status = current.properties.find((p) => p.config.type === "status");
    if (!status && missing) {
      const added: DatabaseProperty = {
        id: crypto.randomUUID(),
        name: "Status",
        config: structuredClone(DEFAULT_CONFIGS.status),
        width: 160,
      };
      status = added;
      const next = updateDraftSource(draftSource.id, (s) => ({
        ...s,
        properties: [...s.properties, added],
      }));
      if (next) {
        queryClient.setQueryData<DataSource>(
          queryKeys.dataSources.detail(draftSource.id),
          next,
        );
      }
    }
    const statusId = status?.id;
    const fixed = new Set(
      attrs.views
        .filter((v) => needing.has(v.id) && needsStatus(v))
        .map((v) => v.id),
    );
    updateNodeAttributes({
      ...nodeAttrs,
      views: nodeAttrs.views.map((v) =>
        needing.has(v.id) && v.type === "board"
          ? {
              ...v,
              groupByPropertyId:
                fixed.has(v.id) && statusId ? statusId : v.groupByPropertyId,
              showEmptyGroups: true,
            }
          : v,
      ),
    });
  }, [draftSource, nodeAttrs, attrs.views, queryClient, updateNodeAttributes]);

  // Same for a calendar or timeline added to a draft: it needs a date to place pages on,
  // so the draft gets a Date property and the calendar uses it.
  useLayoutEffect(() => {
    if (!draftSource || nodeAttrs.sourceId) return;
    const current = draftSourceOf(draftSource.id);
    if (!current) return;
    // A calendar's date, a timeline's start date.
    const dateOf = (view: DatabaseView) =>
      view.type === "calendar"
        ? view.datePropertyId
        : view.type === "timeline"
          ? view.startDatePropertyId
          : null;
    const dated = (view: DatabaseView) =>
      current.properties.some(
        (p) => p.id === dateOf(view) && p.config.type === "date",
      );
    const needing = new Set(
      attrs.views
        .filter(
          (v) => (v.type === "calendar" || v.type === "timeline") && !dated(v),
        )
        .map((v) => v.id),
    );
    if (needing.size === 0) return;
    let date = current.properties.find((p) => p.config.type === "date");
    if (!date) {
      const added: DatabaseProperty = {
        id: crypto.randomUUID(),
        name: "Date",
        config: structuredClone(DEFAULT_CONFIGS.date),
        width: 160,
      };
      date = added;
      const next = updateDraftSource(draftSource.id, (s) => ({
        ...s,
        properties: [...s.properties, added],
      }));
      if (next) {
        queryClient.setQueryData<DataSource>(
          queryKeys.dataSources.detail(draftSource.id),
          next,
        );
      }
    }
    const dateId = date.id;
    updateNodeAttributes({
      ...nodeAttrs,
      views: nodeAttrs.views.map((v) =>
        !needing.has(v.id)
          ? v
          : v.type === "calendar"
            ? { ...v, datePropertyId: dateId }
            : v.type === "timeline"
              ? { ...v, startDatePropertyId: dateId }
              : v,
      ),
    });
  }, [draftSource, nodeAttrs, attrs.views, queryClient, updateNodeAttributes]);

  // A form comes as a pair: the builder, and the answers as a table. A form
  // inserted as a draft has only the builder, so the pair is made here — the
  // same two views the picker made for it.
  useLayoutEffect(() => {
    if (!draftSource || nodeAttrs.sourceId) return;
    const [first] = nodeAttrs.views;
    if (nodeAttrs.views.length !== 1 || first?.type !== "form") return;
    const current = draftSourceOf(draftSource.id) ?? draftSource;
    const builder = { ...first, name: t("database.form.builderView") };
    updateNodeAttributes({
      ...nodeAttrs,
      views: [
        builder,
        makeDefaultView(
          "table",
          t("database.form.responsesView"),
          current.properties,
        ),
      ],
      activeViewId: builder.id,
    });
  }, [draftSource, nodeAttrs, t, updateNodeAttributes]);

  const handleTitleUpdate = useCallback(
    (title: string) => updateAttributes({ ...attrsRef.current, title }),
    [updateAttributes],
  );

  const db = useDatabase(
    attrs,
    updateAttributes,
    source ?? EMPTY_SOURCE,
    updatePropertiesAsync,
    handleTitleUpdate,
  );
  const dbRef = useRef(db);
  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const activeView = db.activeView;

  const dbPageId = source?.pageId ?? attrs.pageId ?? null;

  const tableRef = useRef<HTMLDivElement>(null);

  // ── Record open in peek/center view decoration
  // Marked only in the block it was opened from (utils/record-opener.ts);
  // opened from elsewhere (sidebar, a relation), in every block.
  const { target } = usePageViewState();
  const getPosRef = useRef(getPos);
  useEffect(() => {
    getPosRef.current = getPos;
  }, [getPos]);
  useEffect(() => {
    if (!editor) return;
    const openId = target?.pageId ?? null;
    const opener = openId ? recordOpenerBlock(openId) : null;
    const pos = getPosRef.current();
    const mine =
      opener != null &&
      typeof pos === "number" &&
      editor.view.nodeDOM(pos) === opener;
    // Opened from another block: that one marks it.
    if (opener && !mine) return;
    editor.commands.setOpenRecord(openId, mine ? pos : null);
    // A record is open → the active-cell ring is redundant/noisy; clear it.
    // (It returns on the next cell click, or you could re-set it on close.)
    if (openId) editor.commands.clearActiveCell();
  }, [editor, target?.pageId]);

  // ── Database alignment
  useDatabaseAlign();

  // ── View switching (skeleton while a new view type mounts) ────────────────
  const { switchingTo, dbWithSwitch } = useViewSwitch(db, attrs.activeViewId);
  // Keeps the toolbar as wide as the visible area.
  const visibleWidthRef = useDbVisibleWidth();

  // ── View lifecycle  ────────────────────────────────────────────────
  useSyncViews({
    views: attrs.views,
    source: isDraftSource(source?.id) ? undefined : source,
    registerViewsAsync,
    unregisterViewsAsync,
  });

  // Activate a view from the URL hash (#view=…) once, on first load.
  useActiveViewFromHash({
    views: db.views,
    activeViewId: attrs.activeViewId,
    setActiveViewId: db.setActiveView,
  });

  const { visibleProperties } = useDatabaseColumnLayout({
    properties: source?.properties ?? EMPTY_PROPERTIES,
    activeView,
    locked,
    tableRef,
    updatePropertiesAsync,
  });

  // Record the real count as we render it
  if (source && visibleProperties.length) {
    setColumnHint(source.id, visibleProperties.length);
  }

  const { activePageId } = useActivePageState();
  const isOwnPage = activePageId != null && activePageId === dbPageId;

  const actions = useMemo(() => ({ cancelEmptyRecord }), [cancelEmptyRecord]);
  const state = useMemo(() => ({ editingRecordId }), [editingRecordId]);

  // ── No source yet → picker ────────────────────────────────────────────────
  // Choosing a data source for the block: a new one (the picker) or an
  // existing one to link.
  const selectSource = (
    sourceId: ID,
    pageId?: ID,
    isLinked?: boolean,
    savedView?: SavedView,
    moreViews?: SavedView[],
    typedTitle?: string,
  ) => {
    if (typedTitle) requestTitleFocus(attrs.id);
    updateAttributes({
      ...attrs,
      sourceId,
      pageId: pageId ?? attrs.pageId ?? null,
      isLinked: !!isLinked,
      title: typedTitle ?? "",
      ...(savedView
        ? {
            views: [savedView, ...(moreViews ?? [])],
            activeViewId: savedView.id,
          }
        : {}),
    });
  };

  if (!attrs.sourceId && !draftSource) {
    return (
      <NodeViewWrapper as="div" data-type="database" contentEditable={false}>
        {/* The picker isn't a .db-node (which positions itself), so it takes
            the text column like any other block: .top-level-block. */}
        <div className="top-level-block">
          <DataSourcePicker
            viewType={attrs.views[0]?.type ?? "table"}
            onSelect={selectSource}
          />
        </div>
      </NodeViewWrapper>
    );
  }

  // Skeleton shape, derived from what's available on the NODE (instant) plus the
  // cached column hint — no dependency on `source` having loaded.
  //   type    ← attrs.views (view definitions live on the node)
  //   columns ← last-known count for this source (falls back to the skeleton's
  //             own default when we've never successfully loaded it before)
  const skeletonView = attrs.views.find((v) => v.id === attrs.activeViewId);
  const skeletonType = skeletonView?.type ?? activeView?.type ?? "table";

  if (isLoading || !source) {
    return (
      <DatabaseLoadingSkeletonWithDims
        databaseId={attrs.id}
        type={skeletonType}
        views={attrs.views}
        activeViewId={skeletonView?.id ?? attrs.activeViewId}
      />
    );
  }

  // ── Chrome wrapper shared by every view ───────────────────────────────────
  const chrome = (body: React.ReactNode) => (
    <NewRowEditActionsProvider value={actions}>
      <NewRowEditStateProvider value={state}>
        <NodeViewWrapper
          className="db-node"
          as="div"
          data-type="database"
          data-database-id={attrs.id}
          contentEditable={false}
        >
          <DatabaseProvider
            resolvedRecords={resolvedRecords}
            updateSourceMetaAsync={updateSourceMetaAsync}
            attrs={attrs}
            // Switch-aware db so view tabs anywhere downstream trigger the skeleton.
            db={dbWithSwitch}
            source={source}
            editor={editor}
            updateAttributes={updateAttributes}
            addRecordAsync={addRecordAsync}
            setCellValue={setCellValue}
            setEditingRecordId={setEditingRecordId}
            visibleProperties={visibleProperties}
          >
            <FormulaTriggers source={source} />
            <CardItemGroup>
              <CardItemGroup className="db-container">
                {/* Stays in place while the table scrolls sideways. */}
                <div
                  ref={visibleWidthRef}
                  className="db-sticky-left"
                  style={{ paddingRight: 20 }}
                >
                  {/* The title, above the view tabs and on their left edge —
                      except on the database's own page, whose page title
                      already names it. */}
                  {!isOwnPage && <DatabaseTitleBar />}
                  <DatabaseToolbar />
                  <ChipsRow />
                  <PersonFilterBar />

                  {attrs.id && <SelectionToolbar />}

                  {/* A database not made yet: the table is already here;
                      this is how to make it empty or link one. Typing a
                      title makes it too, and the menu goes. */}
                  {draftSource && !nodeAttrs.sourceId && !attrs.title && (
                    <div className="db-draft-menu">
                      <NewDatabaseMenu
                        creating={creatingSource}
                        onNew={() =>
                          void ensureSourcePersisted(draftSource.id).catch(
                            console.error,
                          )
                        }
                        onLink={(sourceId, pageId, savedView) =>
                          selectSource(sourceId, pageId, true, savedView)
                        }
                      />
                    </div>
                  )}
                </div>
                <Spacer orientation="vertical" size={5} />

                {body}
              </CardItemGroup>
            </CardItemGroup>
          </DatabaseProvider>
        </NodeViewWrapper>
      </NewRowEditStateProvider>
    </NewRowEditActionsProvider>
  );

  // ── Switching views → skeleton in the body slot ───────────────────────────
  // Chrome stays mounted so the toolbar and tabs don't flash. The skeleton uses
  // the TARGET view's shape, so it already looks like where you're going. Source
  // is loaded here, so the real column count is known — use it.
  if (switchingTo) {
    const target = attrs.views.find((v) => v.id === switchingTo);
    return chrome(
      <DatabaseLoadingSkeletonWithDims
        databaseId={attrs.id}
        type={target?.type ?? "table"}
        views={attrs.views}
        activeViewId={switchingTo}
        switching={true}
      />,
    );
  }

  // ── View branches ─────────────────────────────────────────────────────────
  return chrome(
    <DatabaseNodeViewBody editor={editor} locked={locked} attrs={attrs} />,
  );
}
