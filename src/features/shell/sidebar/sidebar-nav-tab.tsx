import type { ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "src/components/tiptap-ui-primitive/tooltip";
import { Button } from "src/components/tiptap-ui-primitive/button";

// One tab in the sidebar's navigation (sidebar-nav).
//
// Open, it is a pill that says its name; closed, it is its icon alone,
// with the name in a tooltip. Four names would not fit a sidebar anyone
// can drag narrower, and the rows they replaced pushed the page tree a
// long way down the column.
//
// A count shows as a dot while the tab is closed — enough to say there is
// something, without taking the room a number needs — and as the number
// itself once the tab is open and has the width for it.
export function SidebarNavTab({
  icon,
  label,
  active = false,
  count = 0,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
  count?: number;
  onClick: () => void;
}) {
  const tab = (
    <Button
      type="button"
      role="tab"
      data-active-state={active ? "on" : "off"}
      aria-selected={active}
      aria-label={count > 0 ? `${label} (${count})` : label}
      variant="ghost"
      className={`sb-tab`}
      onClick={onClick}
    >
      <span className="tiptap-button-icon" aria-hidden>
        {icon}
        {count > 0 && !active && <span className="sb-tab__dot" />}
      </span>
      {active && (
        <>
          <span className="tiptap-button-text">{label}</span>
          {count > 0 && (
            <span className="sb-tab__count">{count > 99 ? "99+" : count}</span>
          )}
        </>
      )}
    </Button>
  );

  // The open tab says its own name; the others need somewhere to say it.
  if (active) return tab;
  return (
    <Tooltip delay={300}>
      <TooltipTrigger asChild>{tab}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
