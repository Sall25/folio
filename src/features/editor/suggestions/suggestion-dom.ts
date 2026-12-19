// Finding a suggestion's text on screen, to scroll to it.

/** The id a suggestion mark's element carries (written as JSON). */
function idOf(el: Element): unknown {
  const raw = el.getAttribute("data-id");
  try {
    return JSON.parse(raw ?? "");
  } catch {
    return raw;
  }
}

/** The first visible element of a suggestion inside `root`. */
export function findSuggestionElement(
  root: Element | null | undefined,
  id: string | number,
): HTMLElement | null {
  if (!root) return null;
  for (const el of root.querySelectorAll<HTMLElement>(
    "ins[data-id], del[data-id], span[data-modification][data-id]",
  )) {
    if (idOf(el) === id && el.getClientRects().length > 0) return el;
  }
  return null;
}

/** Scrolls a suggestion into the middle of its scrolling area. True when
 *  it was found. */
export function scrollToSuggestion(
  root: Element | null | undefined,
  id: string | number,
): boolean {
  const el = findSuggestionElement(root, id);
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
  return !!el;
}
