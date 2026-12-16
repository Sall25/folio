import * as Phosphor from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";

// Every Phosphor icon, by name. This is big (about 1,500 icons, each with
// all six looks), so nothing imports it at the top: icon-by-name.tsx and the
// icon picker load it with import() when a name needs it.

export interface PhosphorEntry {
  /** "arrows-down-up", the spelling a stored name uses. */
  name: string;
  Icon: Icon;
}

const toKebab = (key: string) =>
  key.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
const flatten = (name: string) => name.replace(/[-_]/g, "").toLowerCase();

// Phosphor exports each icon twice (Check and CheckIcon), plus a few
// helpers that are not icons.
const NOT_ICONS = new Set(["IconBase", "IconContext", "SSR"]);

export const PHOSPHOR_ICONS: PhosphorEntry[] = Object.entries(Phosphor)
  .filter(
    ([key]) =>
      /^[A-Z]/.test(key) && !key.endsWith("Icon") && !NOT_ICONS.has(key),
  )
  .map(([key, Icon]) => ({ name: toKebab(key), Icon: Icon as Icon }))
  .sort((a, b) => a.name.localeCompare(b.name));

const BY_NAME = new Map(PHOSPHOR_ICONS.map((e) => [flatten(e.name), e.Icon]));

/** The Phosphor icon a stored name means ("file-text", "FileText"), or null. */
export function phosphorIcon(glyph: string): Icon | null {
  return BY_NAME.get(flatten(glyph)) ?? null;
}
