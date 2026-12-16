import { appUrl } from "src/lib/app-url";
import type { ID } from "src/types";

/** The source and view of a form's address (https://app/form/<source>/<view>),
 *  or null for any other link. Only this app's own address counts. */
export function parseFormUrl(raw: string): { sourceId: ID; viewId: ID } | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const hosts = new Set([window.location.host, new URL(appUrl("/")).host]);
  if (!hosts.has(url.host)) return null;
  const m = url.pathname.match(/^\/form\/([^/]+)\/([^/]+)\/?$/);
  if (!m) return null;
  try {
    return {
      sourceId: decodeURIComponent(m[1]),
      viewId: decodeURIComponent(m[2]),
    };
  } catch {
    return null;
  }
}
