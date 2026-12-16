import type { Page } from "src/types";
import { colorForPersonId } from "./person-color";

/** A teamspace's colour: its icon's colour when it has one, otherwise a
 *  stable colour from its id. Used by its sidebar tile and its space. */
export function teamspaceTint(page: Page, chosen?: string | null): string {
  if (chosen) return chosen;
  const c = page.cover.color;
  // A theme variable ("Default" icon colour, the text colour…) is not a
  // colour of its own: on <html> it resolves to nothing and blanks every
  // brand token mixed from it. Only a real colour becomes the accent.
  if (page.cover.target === "Icons" && c && !c.startsWith("var(")) return c;
  return colorForPersonId(page.id);
}
