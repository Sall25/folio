import type { Page } from "src/types";
import { fetchPageContents } from "src/api/pages";

// A template's body, read from the server at the moment it is used.
//
// The page list in the cache carries each page's `content` as it was when
// the list was loaded. Pages are edited through the live document, which
// never writes back into that cache, so a page that was written and then
// turned into a template in the same session still shows its empty first
// version there (just the title). The collaboration server keeps the
// pages.content column current, so that is read instead; the cached copy
// is only the fallback (offline, or the read failed).
export async function freshTemplateContent(
  template: Page,
): Promise<Page["content"]> {
  try {
    const [row] = await fetchPageContents([template.id]);
    if (row?.content) return row.content;
  } catch {
    // offline or failed: use what the list has
  }
  return template.content;
}
