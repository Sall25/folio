import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Card } from "src/components/tiptap-ui-primitive/card";
import type { DatabaseProperty, ID } from "src/types";
import { recordSelection } from "../../utils/record-selection-store";
import "./selection-toolbar.scss";
import { useDatabaseContext } from "../../context/database-context";
import { useDataSource } from "../../hooks/use-data-source";
import { useDeleteRecords } from "../../hooks/use-delete-records";
import { removeRecordNodes } from "../../utils/remove-record-nodes";
import { SelectionCount } from "./selection-count";
import { PropertyControls } from "./property-controls";
import { DeleteButton } from "./delete-button";
import { ActionMenu } from "./action-menu";
import { ClearSelectionButton } from "./clear-selection-button";
import { Separator } from "src/components/tiptap-ui-primitive/separator";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
  ListFilter,
  PanelRight,
  Pin,
  Rows3,
} from "src/components/icons";
import { setWorkingSet, useWorkingSet } from "../../utils/working-set";
import {
  setSelectionBarPlace,
  setSelectionRailPose,
  useSelectionBarPlace,
  useSelectionRailPose,
} from "../../utils/selection-bar-place";
import { useRailDrag } from "./use-rail-drag";

/** Computed — never editable. */
const READONLY_TYPES = [
  "formula",
  "rollup",
  "created_time",
  "edited_time",
  "created_by",
  "edited_by",
  "unique_id",
];

const EMPTY_PROPERTIES: DatabaseProperty[] = [];

/**
 * Bulk-action bar shown while records are selected.
 *
 * Property chips edit INLINE: clicking one swaps it for an editor scoped to
 * that property, applied across the whole selection. The ellipsis menu keeps
 * the fuller action set (favorites, comment, move, trash).
 *
 * `recordIds` must be the VISIBLE selection (selection ∩ sortedRecordIds) —
 * selection survives filter changes, so a record can stay selected while
 * filtered out, and bulk edits must only touch what the user can see.
 */
export function SelectionToolbar({
  onDuplicate,
}: {
  /** The selected records, for reading current values. */
  onDuplicate?: () => void;
}) {
  const {
    attrs,
    visibleSelection: recordIds,
    source,
    selectedRecords: records,
    editor,
    db,
    onUpdateView,
  } = useDatabaseContext();
  const databaseId = attrs.id;
  const properties = source?.properties ?? EMPTY_PROPERTIES;

  const { setCellValue, removeRecordAsync } = useDataSource(source?.id);

  // ── Reading one of them ──────────────────────────────────────────────
  // The values the bar shows belong to the whole set, or to one record —
  // whichever the rail's list is on. That is also what an edit changes, so
  // the scope is never a guess: it is the row that is lit.
  const [focusId, setFocusId] = useState<ID | null>(null);
  // Worked out rather than kept in step: a record dropped from the
  // selection stops being the one being read by itself, with no effect
  // chasing the list to tidy up after it.
  const focus = focusId && recordIds.includes(focusId) ? focusId : null;
  const deleteRecords = useDeleteRecords(removeRecordAsync);

  const onSetValue = useCallback(
    (propertyId: ID, value: unknown) =>
      (focus ? [focus] : recordIds).forEach((id) =>
        setCellValue(id, propertyId, value as never),
      ),
    [focus, recordIds, setCellValue],
  );

  const onDelete = useCallback(() => {
    if (editor && attrs.id) {
      // Two operations, as the record-delete contract requires:
      // 1) the pages (data) — after the Undo toast's time (#170)
      // 2) the nodes (document) — now; Undo's rows get theirs back from
      //    the database's seed
      deleteRecords(recordIds);
      removeRecordNodes(editor, attrs.id, recordIds);
    }
  }, [recordIds, deleteRecords, editor, attrs.id]);

  const onDeleteSelection = useCallback(() => {
    onDelete();
    recordSelection.clear(databaseId);
  }, [onDelete, databaseId]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const editable = properties.filter(
    (p) => !READONLY_TYPES.includes(p.config.type),
  );

  const onClearSelection = useCallback(
    () => recordSelection.clear(databaseId),
    [databaseId],
  );

  // ── The working set ──────────────────────────────────────────────────
  // "Only these", read in every view of the database: a filter nobody had
  // to write. Session-long, until it is pinned — which is an edit to the
  // view, and the one thing here that outlives the tab.
  const set = useWorkingSet(databaseId);
  const pinned = db.activeView?.workingSet;
  const onlyThese = useCallback(
    () => setWorkingSet(databaseId, recordIds),
    [databaseId, recordIds],
  );
  const onDropSet = useCallback(() => {
    setWorkingSet(databaseId, null);
    if (pinned) onUpdateView({ workingSet: undefined });
  }, [databaseId, pinned, onUpdateView]);
  const onPin = useCallback(() => {
    const ids = set ?? recordIds;
    setWorkingSet(databaseId, ids);
    onUpdateView({ workingSet: pinned ? undefined : ids });
  }, [databaseId, set, recordIds, pinned, onUpdateView]);

  // Where this person likes the bar: under the view, or beside it, and
  // how the rail is sitting if that is the one.
  const place = useSelectionBarPlace();
  const pose = useSelectionRailPose();
  const drag = useRailDrag(pose);

  const focusRecords = focus ? records.filter((r) => r.id === focus) : records;

  // The record being read, brought into the view behind — but only when it
  // is out of sight. A view that jumps on every press is worse than one
  // that does not move.
  useEffect(() => {
    if (!focus) return;
    const el = document.querySelector<HTMLElement>(
      `[data-record-id="${CSS.escape(focus)}"]`,
    );
    if (!el) return;
    const box = el.getBoundingClientRect();
    if (box.height === 0) return;
    const above = box.top < 72;
    const below = box.bottom > window.innerHeight - 24;
    if (above || below)
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focus]);

  // A set with nothing selected still needs its own way out.
  if (recordIds?.length === 0 && !set) return null;

  const rail = place === "rail";
  const edge = pose.edge ?? "right";

  // Put away: a tab on the side it was left at, carrying the count. It
  // points the way it opens, so it reads as the panel put aside rather
  // than as some new control.
  if (rail && pose.collapsed)
    return createPortal(
      <button
        type="button"
        className="db-selection-tab"
        data-edge={edge}
        style={pose.edge ? undefined : { top: pose.y }}
        contentEditable={false}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setSelectionRailPose({ collapsed: false })}
        title={`${recordIds.length} selected — bring the panel back`}
      >
        {edge === "left" ? (
          <ChevronRight className="tiptap-button-icon" size={16} />
        ) : (
          <ChevronLeft className="tiptap-button-icon" size={16} />
        )}
        <span>{recordIds.length}</span>
      </button>,
      document.body,
    );

  // Drawn on the body, not inside the database.
  //
  // The bar is fixed to the window, and a fixed box is only fixed to the
  // window while nothing above it has a transform, a filter or a contain:
  // one of those makes it the thing the box is fixed to instead. The editor
  // has them, so a bar left in place pinned itself to the bottom of the
  // database node — below the records, to be scrolled down to, which is the
  // one place a bar for a selection must never be.
  return createPortal(
    <Card
      className="db-selection-toolbar"
      data-place={place}
      data-dock={rail ? (pose.edge ?? undefined) : undefined}
      data-moving={rail && drag.moving ? "" : undefined}
      ref={rail ? drag.ref : undefined}
      style={
        rail && !pose.edge
          ? { left: pose.x, top: pose.y, right: "auto", bottom: "auto" }
          : undefined
      }
      contentEditable={false}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Where it would land, while it is being carried. */}
      {rail && drag.landing && (
        <span className="db-selection-dock" data-edge={drag.landing} />
      )}
      <div className="db-selection-toolbar__row">
        {/* Picked up here, and put away here. */}
        {rail && (
          <div className="db-selection-toolbar__grip" {...drag.handlers}>
            <GripVertical className="tiptap-button-icon" size={15} />
            <SelectionCount count={recordIds.length} />
            <Button
              variant="ghost"
              tooltip="Put it away"
              onClick={() => setSelectionRailPose({ collapsed: true })}
            >
              {edge === "left" ? (
                <ChevronLeft className="tiptap-button-icon" size={16} />
              ) : (
                <ChevronRight className="tiptap-button-icon" size={16} />
              )}
            </Button>
          </div>
        )}
        {/* Fixed left — never scrolls */}
        <div className="db-selection-toolbar__lead">
          {!rail && <SelectionCount count={recordIds.length} />}
          {set && (
            <button
              type="button"
              className="db-selection-toolbar__set"
              onClick={onDropSet}
              title={
                pinned
                  ? "Pinned to this view — drop it and show every record"
                  : "Show every record again"
              }
            >
              <ListFilter className="tiptap-button-icon" size={14} />
              <span>
                {pinned ? "Pinned" : "Only these"} · {set.length}
              </span>
            </button>
          )}
        </div>
        <Separator orientation="vertical" />

        {/* Which ones are in hand. Only in the rail: a column is the one
            place with the room to name them, and picking eight records
            across four views is when you stop being sure. */}
        {rail && records.length > 0 && (
          <div className="db-selection-toolbar__list">
            <button
              type="button"
              className="db-selection-toolbar__pick db-selection-toolbar__pick--all"
              data-on={focus ? undefined : ""}
              onClick={() => setFocusId(null)}
            >
              <span>All {recordIds.length}</span>
              <span>{focus ? "" : "editing every one"}</span>
            </button>
            {records.map((record) => (
              <button
                key={record.id}
                type="button"
                className="db-selection-toolbar__pick"
                data-on={focus === record.id ? "" : undefined}
                title={record.title || "Untitled"}
                onClick={() =>
                  setFocusId(focus === record.id ? null : record.id)
                }
              >
                <span>{record.title || "Untitled"}</span>
              </button>
            ))}
          </div>
        )}

        {/* Scrollable middle — property chips grow here and scroll when they
            overflow, so they never collide with the trailing actions. */}
        <div className="db-selection-toolbar__scroll">
          <PropertyControls
            properties={editable}
            records={focusRecords}
            editingId={editingId}
            draft={draft}
            onDraftChange={setDraft}
            onEdit={setEditingId}
            onSetValue={onSetValue}
          />
        </div>

        {/* Fixed right — always visible */}
        <div className="db-selection-toolbar__actions">
          {recordIds.length > 0 && (
            <>
              <Button
                variant="ghost"
                tooltip={set ? "Show every record" : "Show only these"}
                onClick={set ? onDropSet : onlyThese}
                data-active-state={set ? "on" : "off"}
              >
                <ListFilter className="tiptap-button-icon" size={16} />
              </Button>
              <Button
                variant="ghost"
                tooltip={
                  pinned
                    ? "Unpin — the set goes when this tab does"
                    : "Pin to this view, so it is still here after a reload"
                }
                onClick={onPin}
                data-active-state={pinned ? "on" : "off"}
              >
                <Pin className="tiptap-button-icon" size={16} />
              </Button>
              <Separator orientation="vertical" />
            </>
          )}
          <Button
            variant="ghost"
            tooltip={place === "rail" ? "Put the bar below" : "Put it beside"}
            onClick={() =>
              setSelectionBarPlace(place === "rail" ? "float" : "rail")
            }
          >
            {place === "rail" ? (
              <Rows3 className="tiptap-button-icon" size={16} />
            ) : (
              <PanelRight className="tiptap-button-icon" size={16} />
            )}
          </Button>
          <Separator orientation="vertical" />
          <DeleteButton count={recordIds.length} onDelete={onDeleteSelection} />
          <Separator orientation="vertical" />
          <ActionMenu
            open={menuOpen}
            onOpenChange={setMenuOpen}
            recordIds={recordIds}
            properties={properties}
            onSetValue={onSetValue}
            onDelete={onDelete}
            onDuplicate={onDuplicate}
          />
          <Separator orientation="vertical" />
          <ClearSelectionButton onClick={onClearSelection} />
        </div>
      </div>
    </Card>,
    document.body,
  );
}
