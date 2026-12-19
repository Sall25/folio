import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { HocuspocusProvider } from "@hocuspocus/provider";
import type { ID } from "src/types";
import { copyDocName } from "src/api/page-copies";
import { useSession } from "src/hooks/use-session";
import { collabToken } from "src/lib/collab-token";

const HOCUSPOCUS_URL = import.meta.env.VITE_HOCUSPOCUS_URL;

/**
 * Someone's copy of a page, read-only, for its review: the shared document
 * once the server has sent it, null until then. `failed` when the server
 * refused (the copy isn't sent any more, or you can't edit the page).
 */
export function useCopyDoc(pageId: ID | null, personId: ID | null) {
  const { session } = useSession();
  const token = session?.access_token ?? null;
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);
  const [state, setState] = useState<{
    key: string;
    doc: Y.Doc | null;
    failed: boolean;
  } | null>(null);
  const key = pageId && personId ? copyDocName(pageId, personId) : null;

  useEffect(() => {
    if (!key || !tokenRef.current) return;
    const doc = new Y.Doc();
    const provider = new HocuspocusProvider({
      url: HOCUSPOCUS_URL,
      name: key,
      document: doc,
      token: () => collabToken(tokenRef.current ?? ""),
    });
    const onSynced = () => setState({ key, doc, failed: false });
    const onFailed = () => {
      setState({ key, doc: null, failed: true });
      provider.disconnect();
    };
    provider.on("synced", onSynced);
    provider.on("authenticationFailed", onFailed);
    return () => {
      // Forget this connection's doc: opened again, the copy must come
      // fresh from the server, not from the doc closed here.
      setState(null);
      provider.off("synced", onSynced);
      provider.off("authenticationFailed", onFailed);
      provider.destroy();
      doc.destroy();
    };
  }, [key]);

  const mine = state?.key === key ? state : null;
  return { doc: mine?.doc ?? null, failed: mine?.failed ?? false };
}
