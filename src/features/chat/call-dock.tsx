import { useEffect } from "react";
import { CallFrame } from "./call-frame";
import { leaveCall, useActiveCallUrl } from "./call-store";

/** Mounted once for the whole signed-in app. */
export function CallDock() {
  const url = useActiveCallUrl();
  // Signing out takes the app down: don't bring the call back afterwards.
  useEffect(() => leaveCall, []);
  return url ? <CallFrame key={url} url={url} onLeave={leaveCall} /> : null;
}
