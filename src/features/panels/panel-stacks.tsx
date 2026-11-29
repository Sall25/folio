import { useEffect, useState } from "react";
import { setStackHost } from "./panel-stack-host";

/** The columns a panel's tab portals into. Mounted once, beside the app's
 *  other overlays (panel-stack-host.ts says why there is one of each). */
export function PanelStacks() {
  const [left, setLeft] = useState<HTMLDivElement | null>(null);
  const [right, setRight] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    setStackHost("left", left);
    return () => setStackHost("left", null);
  }, [left]);

  useEffect(() => {
    setStackHost("right", right);
    return () => setStackHost("right", null);
  }, [right]);

  return (
    <>
      <div className="folio-panel-stack" data-edge="left" ref={setLeft} />
      <div className="folio-panel-stack" data-edge="right" ref={setRight} />
    </>
  );
}
