// What is left of an icon's "style".
//
// Material Symbols had a variant, a weight and a fill axis, and a stored
// name could carry its own ("description;style:rounded;fill:0"). Lucide
// draws one stroke, so none of that applies — but those names are still
// in the database, and this is what takes the suffix back off them.

/** How a Phosphor icon is drawn: its weight, or its fill. */
export const ICON_LOOKS = [
  "thin",
  "light",
  "regular",
  "bold",
  "fill",
  "duotone",
] as const;
export type IconLook = (typeof ICON_LOOKS)[number];

export const isIconLook = (value: unknown): value is IconLook =>
  ICON_LOOKS.includes(value as IconLook);

export interface IconOverride {
  variant?: string;
  filled?: boolean;
  weight?: number;
  /** "file-text;look:duotone": drawn by Phosphor, in this look. A name with
   *  no look is a Lucide icon, as every name saved before Phosphor. */
  look?: IconLook;
}

/** A stored name, split from the look it may still carry. */
export function splitIconName(name: string): {
  glyph: string;
  override: IconOverride;
} {
  const [glyph = "", ...rest] = name.split(";");
  const override: IconOverride = {};
  for (const part of rest) {
    const [key, value] = part.split(":");
    if (key === "style") override.variant = value;
    else if (key === "fill") override.filled = value === "1";
    else if (key === "weight") override.weight = Number(value);
    else if (key === "look" && isIconLook(value)) override.look = value;
  }
  return { glyph: glyph.trim(), override };
}

/** A name with a look: "file-text" + "bold" → "file-text;look:bold". */
export function withLook(name: string, look: IconLook): string {
  return `${splitIconName(name).glyph};look:${look}`;
}
