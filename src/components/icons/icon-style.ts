// What is left of an icon's "style".
//
// Material Symbols had a variant, a weight and a fill axis, and a stored
// name could carry its own ("description;style:rounded;fill:0"). Lucide
// draws one stroke, so none of that applies — but those names are still
// in the database, and this is what takes the suffix back off them.

export interface IconOverride {
  variant?: string;
  filled?: boolean;
  weight?: number;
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
  }
  return { glyph: glyph.trim(), override };
}
