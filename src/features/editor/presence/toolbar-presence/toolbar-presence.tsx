import { useMemo } from "react";
import { useLocation } from "@tanstack/react-location";
import { useWorkspaceOnline } from "src/features/shell/presence/workspace-online";
import { colorForPersonId } from "src/lib/person-color";
import { useCollabProvider } from "../../context/collab-provider-context";
import { usePresence, type PresenceUser } from "../../hooks/use-presence";
import { PresenceStack } from "../presence-stack";

// Where someone is, as a key two addresses can share: a page opened from your
// workspace or from a teamspace is the same page.
const placeKey = (address: string) => {
  const path = address.split(/[?#]/)[0] ?? "";
  const page = path.match(/\/page\/([^/]+)/);
  return page ? `page:${page[1]}` : path.replace(/\/+$/, "") || "/";
};

// The faces in the toolbar: everyone on this page or room right now. On a
// page the live editing session names them first (with their caret colour);
// everywhere else (chat, library, any view without an editor) the
// workspace's presence does, by the address they're on.
function ToolbarPresenceImpl({ max = 2 }: { max?: number }) {
  const provider = useCollabProvider();
  const editing = usePresence(provider);
  const online = useWorkspaceOnline();
  const location = useLocation();
  const here = placeKey(location.current.pathname);

  const users = useMemo<PresenceUser[]>(() => {
    const seen = new Map<string, PresenceUser>();
    for (const u of editing) seen.set(u.id, u);
    for (const p of online) {
      if (seen.has(p.id) || placeKey(p.path) !== here) continue;
      seen.set(p.id, {
        id: p.id,
        name: p.name,
        color: colorForPersonId(p.id),
        avatarUrl: p.avatarUrl,
      });
    }
    return [...seen.values()];
  }, [editing, online, here]);

  return <PresenceStack users={users} max={max} />;
}

export const ToolbarPresence = ToolbarPresenceImpl;
