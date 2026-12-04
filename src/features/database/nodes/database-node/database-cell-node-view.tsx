import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/core";
import { useDatabaseBridgeData } from "../../hooks/use-database-bridge-data";
import { Cell } from "../../components/cells/cell";
import type { CellValue, DatabaseProperty, ID } from "src/types";
import { CellOverlay } from "../../components/cell-overlay";
import { CellComments } from "../../components/cell-comments";
import { ChevronRight } from "src/components/icons";
import "./sub-items.scss";
import { isCopiableType } from "../database-board-node-view/utils";
import { useOpenRecord } from "../../hooks/use-open-record";
import {
  showsRecordsAsRows,
  useRecordNearScreen,
} from "../../utils/record-visibility";
import { formatUniqueId } from "src/lib/unique-id";
import {
  cellKey,
  cellText,
  parseCellText,
  registerCellClipboard,
} from "../../utils/cell-clipboard";
import { useWorkspacePeople } from "../../hooks/use-workspace-people";

const EMPTY_PROPERTIES: DatabaseProperty[] = [];
const EMPTY_COLUMN_VALUES: CellValue[] = [];

export default function DatabaseCellNodeView({ node, editor }: NodeViewProps) {
  const recordId = node.attrs.recordId as ID | null;
  const propertyId = node.attrs.propertyId as ID | null;
  const databaseId = node.attrs.databaseId as string | null;

  const data = useDatabaseBridgeData(editor, databaseId);
  const nearScreen = useRecordNearScreen(databaseId, recordId);

  const properties = data?.properties ?? EMPTY_PROPERTIES;
  const property = useMemo(
    () => properties?.find((p) => p.id === propertyId) ?? null,
    [properties, propertyId],
  );

  const isHidden = !!(
    propertyId && data?.view?.hiddenProperties?.includes(propertyId)
  );
  const sticky = propertyId ? data?.stickyByProp?.[propertyId] : undefined;

  // Where the cell goes when a phone shows the table's rows as a list: the
  // title, then the first three other visible properties under it.
  const phoneSlot = useMemo(() => {
    if (!property || data?.view?.type !== "table") return undefined;
    if (property.config.type === "title") return "title";
    const hidden = data.view.hiddenProperties ?? [];
    const meta = properties
      .filter((p) => p.config.type !== "title" && !hidden.includes(p.id))
      .slice(0, 3);
    return meta.some((p) => p.id === property.id) ? "meta" : undefined;
  }, [property, properties, data?.view]);

  const viewStyle = useMemo(() => {
    const style: React.CSSProperties = {};
    if (isHidden) style.display = "none";
    if (sticky) {
      style.position = "sticky";
      style.left = sticky.left;
      style.zIndex = 4;
      style.background = "var(--tt-bg-color)";
      if (sticky.isBoundary) {
        style.borderRight = "2px solid var(--tt-border-color)";
      }
    }
    return style;
  }, [isHidden, sticky]);

  const unwrapped = !!(
    propertyId &&
    data?.view?.type === "table" &&
    data?.view?.unwrappedProperties?.includes(propertyId)
  );

  const setCellValue = data?.setCellValue;
  const isTitle = property?.config.type === "title";

  const handleChange = useCallback(
    (v: CellValue | null) => {
      if (!recordId || !propertyId) return;
      setCellValue?.(recordId, propertyId, v);
    },
    [setCellValue, recordId, propertyId],
  );

  // ── List-view title: inline editing + open/edit overlay toggle ─────────────
  const isListView = data?.view?.type === "list";
  const isListTitle = isTitle && isListView;

  // `editing`: the title has focus (the button shows Open).
  // `editRequested`: the Edit button was pressed — the title focuses itself,
  // caret at the end (TitleCellDisplay's autoEdit). Not set when the title is
  // clicked directly, so a click keeps its caret where it landed.
  const [editing, setEditing] = useState(false);
  const [editRequested, setEditRequested] = useState(false);
  const onTitleEditingChange = useCallback((next: boolean) => {
    setEditing(next);
    if (!next) setEditRequested(false);
  }, []);

  const view = data?.view;
  const openRecord = useOpenRecord(view);

  const handleOpen = () => {
    if (!recordId || !view) return;
    openRecord(recordId);
  };

  // A table, a list, or the table beside a timeline's grid. Board, gallery
  // and calendar records draw their own content (BoardCardBody, the bars)
  // and never mount the cells' DOM, so rendering a Cell there is pure waste.
  // A timeline's rows ARE table rows — same cells, same columns — and its
  // bars are drawn from the row, not instead of it.
  const shownAsCells = showsRecordsAsRows(data?.view?.type);

  const people = useWorkspacePeople();
  const clipboardValue =
    (recordId && propertyId
      ? data?.recordsById.get(recordId)?.values?.[propertyId]
      : null) ?? null;
  // The cell's comments popover (the overlay's Comment button, or its count).
  const [commentsOpen, setCommentsOpen] = useState(false);

  const clipboardRef = useRef({
    property,
    value: clipboardValue,
    handleChange,
    people,
  });
  useEffect(() => {
    clipboardRef.current = {
      property,
      value: clipboardValue,
      handleChange,
      people,
    };
  });

  useEffect(() => {
    if (!recordId || !propertyId) return;
    return registerCellClipboard(cellKey(recordId, propertyId), {
      copyText: () => {
        const { property, value } = clipboardRef.current;
        return property ? cellText(property, value) : "";
      },
      paste: (text) => {
        const { property, handleChange, people } = clipboardRef.current;
        const parsed = property ? parseCellText(property, text, people) : null;
        if (!parsed) return false;
        handleChange(parsed.value);
        return true;
      },
    });
  }, [recordId, propertyId]);

  // An empty, row-height cell: no data yet, a view that doesn't show cells,
  // or a row that hasn't come near the screen (utils/record-visibility.ts).
  if (
    !data ||
    !property ||
    !recordId ||
    !propertyId ||
    !shownAsCells ||
    !nearScreen
  ) {
    return (
      <NodeViewWrapper
        as="div"
        data-type="database-cell"
        data-slot={phoneSlot}
        className={`db-node-cell${data && property ? " db-node-cell--pending" : ""}`}
        style={viewStyle}
        contentEditable={false}
      />
    );
  }

  const record = data.recordsById.get(recordId) ?? null;
  const value = record?.values?.[propertyId] ?? null;

  // Sub-items: the title cell of a nested view indents by depth and shows
  // the row's open / close toggle (utils/sub-items.ts).
  const nested =
    isTitle &&
    !!data.subItems &&
    (data.view?.subItems?.display ?? "nested") === "nested";
  const sub = nested ? data.subItems?.[recordId] : undefined;
  const subStyle = sub
    ? ({ "--db-sub-indent": `${22 + sub.depth * 18}px` } as React.CSSProperties)
    : undefined;
  // Conditional color on this cell alone (a table's "cell only" rule).
  const cellColor = data.recordColors?.[recordId]?.cells?.[propertyId];

  return (
    <NodeViewWrapper
      as="div"
      data-type="database-cell"
      data-cell-kind="atom"
      data-cc={cellColor}
      data-slot={phoneSlot}
      className="db-node-cell db-node-cell--atom"
      contentEditable={false}
      data-sub={sub ? "" : undefined}
      style={{
        ...viewStyle,
        ...(cellColor
          ? { "--cc-accent": `var(--tt-color-accent-${cellColor})` }
          : {}),
        ...subStyle,
      }}
    >
      {sub && (
        <span
          className="db-sub-toggle"
          style={{ left: 4 + sub.depth * 18 }}
          contentEditable={false}
        >
          <button
            type="button"
            className="db-sub-toggle__btn"
            data-leaf={sub.childCount === 0 ? "" : undefined}
            aria-expanded={sub.childCount > 0 ? sub.open : undefined}
            aria-label={
              sub.childCount === 0
                ? "Add a sub-item"
                : sub.open
                  ? "Hide sub-items"
                  : "Show sub-items"
            }
            title={sub.childCount > 0 ? `${sub.childCount}` : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              // A row with nothing under it has nothing to open: the chevron
              // starts its first sub-item (which opens it).
              if (sub.childCount === 0) data.addSubItem?.(recordId);
              else data.setRowOpen?.(recordId, !sub.open);
            }}
          >
            <ChevronRight size={14} aria-hidden />
          </button>
        </span>
      )}
      {record && (
        <Cell
          property={property}
          properties={properties}
          value={value}
          record={record}
          view={data.view}
          columnValues={
            data.columnValuesByProp[propertyId] ?? EMPTY_COLUMN_VALUES
          }
          templateCover={data.templateCover ?? null}
          readonly={data.locked}
          onChange={handleChange}
          unwrapped={unwrapped}
          {...(isListTitle
            ? {
                autoEdit: editRequested,
                onEditingChange: onTitleEditingChange,
              }
            : {})}
        />
      )}

      {!data.locked && (
        <CellOverlay
          viewType={data.view?.type}
          copiable={!isTitle && isCopiableType(property.config.type)}
          getCopyText={() =>
            property.config.type === "unique_id"
              ? formatUniqueId(value, property.config)
              : value == null
                ? ""
                : String(value)
          }
          onOpen={isTitle ? handleOpen : undefined}
          onComment={() => setCommentsOpen(true)}
          editing={isListTitle ? editing : undefined}
          onEdit={
            isListTitle
              ? () => {
                  setEditing(true); // Open shows at once, focus or not
                  setEditRequested(true); // the title focuses, caret at the end
                }
              : undefined
          }
        />
      )}

      {record && !isTitle && data.view?.type === "table" && (
        <CellComments
          recordId={recordId}
          propertyId={propertyId}
          open={commentsOpen}
          onOpenChange={setCommentsOpen}
        />
      )}
    </NodeViewWrapper>
  );
}
