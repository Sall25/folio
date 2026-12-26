import { useEffect } from "react";
import { CallFrame } from "./call-frame";
import { leaveCall, resetCalls, useCallState } from "./call-store";

/** Mounted once for the whole signed-in app. */
export function CallDock() {
  const { url } = useCallState();
  // Signing out takes the app down: don't bring the call back afterwards.
  useEffect(() => resetCalls, []);
  return url ? <CallFrame key={url} url={url} onLeave={leaveCall} /> : null;
}
