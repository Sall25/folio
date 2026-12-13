// ─── CardActionsValue ───────────────────────────────────────────────────────
// The shared type for the card/record action handlers. In its own file so the
// store, the context, and the provider can all import it without a cycle.
//
// Every handler is keyed by recordId (not bound to one record), so the SAME
// bundle serves any record — a board card, a gallery card, or a table/list
// drag-handle row. The menu supplies the id; the handler does the work.
import type { DatabaseProperty, ID, Page } from "src/types";
import type { OpenInMode } from "../components/open-in-flyout";

export interface CardActionsValue {
  // ── Data access ──────────────────────────────────────────────────────────
  getRecord: (recordId: ID) => Page | null;
  properties: DatabaseProperty[];
  /** Current favorite state (category === "Favorites") — drives the menu item's
   *  label ("Add" vs "Remove") and the filled/outline star. */
  isFavorite: (recordId: ID) => boolean;

  // ── Value + record mutations ──────────────────────────────────────────────
  setValue: (recordId: ID, propertyId: ID, value: unknown) => void;
  deleteRecord: (recordId: ID) => void;
  duplicateRecord: (recordId: ID) => void;

  // ── Page-level actions ────────────────────────────────────────────────────
  toggleFavorite: (recordId: ID) => void;
  /** Move the record's page under another page. It leaves the database: it
   *  becomes an ordinary page there and its row/card goes from the view. */
  /** `foreign`: the destination is a page of another workspace — the move
   *  goes through the server (move_page_under) and resolves when done. */
  moveRecord: (
    recordId: ID,
    newParentId: ID | null,
    category?: string,
    foreign?: boolean,
  ) => void | Promise<void>;
  setRecordIcon: (
    recordId: ID,
    iconName: string,
    color?: string | null,
    target?: string,
  ) => void;
  /** Save where a card's cover image sits (0 = top, 100 = bottom). */
  setRecordCoverPosition: (recordId: ID, positionY: number) => void;

  /** Table / list rows: Move up (-1) / Move down (+1) in the row menu. */
  moveRecordBy: (recordId: ID, delta: -1 | 1) => void;
  canMoveRecord: (recordId: ID, delta: -1 | 1) => boolean;

  // ── Panels (open the view-options popover at a panel) ─────────────────────
  openLayout: () => void;
  openPropertyVisibility: () => void;
  openEditProperty: (propertyId: ID) => void;

  openInRecord: (recordId: ID, mode: OpenInMode) => void;
  /** Copy the row's link: its database page, with the row open (use-row-links). */
  copyRecordLink: (recordId: ID) => void;
  /** Ask a workspace member to look at the row: an Inbox notification that
   *  opens it in its database. */
  askToLook: (recordId: ID, personId: ID) => void;
}
