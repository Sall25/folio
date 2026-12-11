import { useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Card } from "src/components/tiptap-ui-primitive/card";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
  X,
} from "src/components/icons";
import { setPanelPose, usePanelPose } from "./panel-pose";
import { claimDocked, claimTab, releaseDocked, releaseTab } from "./panel-room";
import { stackHost, subscribeStacks } from "./panel-stack-host";
import { usePanelGestures } from "./use-panel-gestures";
import "./panel.scss";

// A panel.
//
// Something kept beside the page while you work: the records you have
// picked, a discussion, a block you want in sight. It docks to a side or
// floats where it was left, it is carried by its grip, stretched by its
// edges, and put away as a tab on the side it was last at.
//
// Drawn on the body rather than where it is written. A panel is fixed to
// the window, and a fixed box is only fixed to the window while nothing
// above it has a transform, a filter or a contain — the editor has them,
// so a panel left in the page pins itself to the bottom of whatever node
// it was written in, which is the one place it must never be.
//
// What it holds is none of its business: a title, an icon and a body.

export interface PanelProps {
  /** Which panel this is — how its place is remembered. */
  id: string;
  title: string;
  /** Beside the title, fainter: a count, a room, where a block is from. */
  note?: string;
  icon?: ReactNode;
  /** Unpinning, when the panel is something that was pinned. */
  onClose?: () => void;
  /** Under the body, outside the scroll: a composer, a row of actions. */
  footer?: ReactNode;
  /** Shown on the tab in place of the title: a count, a room. */
  tabLabel?: string;
  /** Opening it from its tab. The default simply opens it; a stack of
   *  panels uses this to put away whatever was docked on that side. */
  onOpen?: () => void;
  children: ReactNode;
}

export function Panel({
  id,
  title,
  note,
  icon,
  onClose,
  footer,
  tabLabel,
  onOpen,
  children,
}: PanelProps) {
  const pose = usePanelPose(id);
  const gestures = usePanelGestures(id, pose);
  const edge = pose.edge ?? "right";
  // Every tab goes in the one column for its side, in the order the
  // panels were mounted. Drawn on their own they piled on top of each
  // other at whatever height each had been given.
  const stack = useSyncExternalStore(
    subscribeStacks,
    () => stackHost(edge),
    () => null,
  );

  // What it takes out of the page, while it is on screen: its width when it
  // is docked on the right, a place in the rail when it is put away there.
  // Carried, it is loose, and the page gets its room back.
  const docked = !pose.collapsed && pose.edge === "right" && !gestures.moving;
  const tabbed = pose.collapsed && edge === "right";
  const { width } = pose;
  // Before the first paint, so the page starts making room in the very
  // frame the panel appears, not one frame after it.
  useLayoutEffect(() => {
    if (docked) claimDocked(id, width);
    else releaseDocked(id);
    return () => releaseDocked(id);
  }, [docked, id, width]);
  useLayoutEffect(() => {
    if (tabbed) claimTab(id);
    else releaseTab(id);
    return () => releaseTab(id);
  }, [tabbed, id]);

  // Put away: a tab on the side it was left at, carrying its icon and its
  // title. It points the way it opens, so it reads as the panel put aside
  // rather than as some new control.
  if (pose.collapsed)
    return createPortal(
      <button
        type="button"
        className="folio-panel-tab"
        data-edge={edge}
        data-stacked={stack ? "" : undefined}
        style={stack || pose.edge ? undefined : { top: pose.y }}
        contentEditable={false}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() =>
          onOpen ? onOpen() : setPanelPose(id, { collapsed: false })
        }
        title={`${title} — open it again`}
      >
        {edge === "left" ? (
          <ChevronRight className="tiptap-button-icon" size={16} />
        ) : (
          <ChevronLeft className="tiptap-button-icon" size={16} />
        )}
        {icon}
        <span>{tabLabel || title}</span>
      </button>,
      // The column for this side, or the body for a session that has no
      // stack mounted (a page with no panels host).
      stack ?? document.body,
    );

  return createPortal(
    <>
      {/* Where it would land, while it is being carried. */}
      {gestures.landing && (
        <span className="folio-panel-dock" data-edge={gestures.landing} />
      )}
      <Card
        className="folio-panel"
        data-dock={pose.edge ?? undefined}
        data-moving={gestures.moving ? "" : undefined}
        style={{
          width: pose.width,
          height: pose.height,
          top: pose.y,
          ...(pose.edge ? null : { left: pose.x, right: "auto" }),
        }}
        contentEditable={false}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="folio-panel__grip" {...gestures.carry}>
          <GripVertical className="folio-panel__dots" size={14} />
          {icon}
          <span className="folio-panel__title">{title}</span>
          {note && <span className="folio-panel__note">{note}</span>}
          <Button
            variant="ghost"
            tooltip="Put it away"
            onClick={() => setPanelPose(id, { collapsed: true })}
          >
            {edge === "left" ? (
              <ChevronLeft className="tiptap-button-icon" size={16} />
            ) : (
              <ChevronRight className="tiptap-button-icon" size={16} />
            )}
          </Button>
          {onClose && (
            <Button variant="ghost" tooltip="Unpin" onClick={onClose}>
              <X className="tiptap-button-icon" size={16} />
            </Button>
          )}
        </div>

        <div className="folio-panel__body">{children}</div>
        {footer && <div className="folio-panel__footer">{footer}</div>}

        {/* Stretched by its inner edge, its bottom, or the corner between
            them. The edge it is docked to cannot move, so the handles sit
            on the other side of it. */}
        <span
          className="folio-panel__grab folio-panel__grab--w"
          data-side={edge === "right" ? "left" : "right"}
          {...gestures.stretch.width}
        />
        <span
          className="folio-panel__grab folio-panel__grab--h"
          {...gestures.stretch.height}
        />
        <span
          className="folio-panel__grab folio-panel__grab--c"
          data-side={edge === "right" ? "left" : "right"}
          {...gestures.stretch.both}
        />
      </Card>
    </>,
    document.body,
  );
}
