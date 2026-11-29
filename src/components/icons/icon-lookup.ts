import { icons } from "lucide-react";
import { splitIconName } from "./icon-style";

// Finding an icon from a name that was stored rather than written: a
// page's icon, a property type's, a pinned block's.
//
// The name may be:
//   • a Lucide name, in either spelling — "FileText" or "file-text";
//   • a name saved while Folio drew Material Symbols ("description"),
//     which features/pages/cover/icon-name.ts maps back first;
//   • anything at all, including a name from a set we no longer draw.
//
// The look suffix a Material name could carry ("description;fill:0") is
// dropped here: Lucide has one weight and one fill.

export const ICON_FALLBACK = "FileText" as const;

// "file-text", "FileText" and "filetext" are the same icon. Lucide's own
// spellings are not quite mechanical ("arrow-down-az" is ArrowDownAZ), so
// the index is built from its names rather than guessed from the string.
const flatten = (name: string) => name.replace(/[-_]/g, "").toLowerCase();

const BY_KEY = new Map<string, keyof typeof icons>();
for (const key of Object.keys(icons) as (keyof typeof icons)[])
  BY_KEY.set(flatten(key), key);

/** Lucide's own name for a stored one, or null if it names nothing. */
export function iconKey(
  name: string | null | undefined,
): keyof typeof icons | null {
  if (!name) return null;
  return BY_KEY.get(flatten(splitIconName(name).glyph)) ?? null;
}

/** The component for a stored name, or null when it names nothing of ours. */
export function lookupIcon(name: string | null | undefined) {
  const key = iconKey(name);
  return key ? icons[key] : null;
}
