import { useState, useRef, useCallback, memo } from "react";
import { useActivePageState } from "src/features/pages/context/active-page-context";
import CoverControlsGroup from "./cover-controls";
import { useCoverControlsPosition } from "./use-cover-controls-position";
import type { Page } from "src/types";
import { useEditorLayout } from "src/features/shell/context/editor-layout-context";

export const GradientCover = memo(function GradientCover({
  gradient,
  onRemoveCoverAsync,
  page,
}: {
  page: Page;
  gradient: string;
  onRemoveCoverAsync: () => Promise<void>;
}) {
  const [hovering, setHovering] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const { collapsed } = useEditorLayout();

  const onPopoverOpenChange = useCallback(
    (open: boolean) => setPopoverOpen(open),
    [],
  );

  const { activePage } = useActivePageState();

  const showControls = hovering || popoverOpen;
  const btnPosition = useCoverControlsPosition(containerRef, showControls);

  if (!activePage) return null;

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        width: "100%",
        height: "30vh",
        maxHeight: 280,
      }}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div
        style={{ background: gradient }}
        className="gradient-cover"
        data-collapsed={collapsed ? "true" : undefined}
      >
        {showControls && (
          <CoverControlsGroup
            page={page}
            btnPosition={btnPosition}
            onRemoveCoverAsync={onRemoveCoverAsync}
            popoverOpen={popoverOpen}
            onPopoverOpenChange={onPopoverOpenChange}
          />
        )}
      </div>
    </div>
  );
});
