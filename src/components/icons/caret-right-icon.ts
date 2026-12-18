import { createLucideIcon } from "lucide-react";

// Folio's chevrons: solid, softly rounded triangles. Lucide's and Phosphor's
// chevrons are open strokes; these are filled, so a toggle, an appendix, a
// dropdown and a row that opens all point the same way in the same weight.
// The stroke, in the same colour and baked in here, rounds the corners, so it
// reads the same whatever stroke width a call site passes. A disclosure
// turns the right-pointing one 90° for its open state.
const caret = (name: string, d: string) =>
  createLucideIcon(name, [
    [
      "path",
      {
        d,
        fill: "currentColor",
        stroke: "currentColor",
        strokeWidth: "2",
        strokeLinejoin: "round",
        key: "caret",
      },
    ],
  ]);

export const CaretRight = caret("caret-right", "M9 6.5 16 12 9 17.5Z");
export const CaretDown = caret("caret-down", "M6.5 9 12 16 17.5 9Z");
export const CaretLeft = caret("caret-left", "M15 6.5 8 12 15 17.5Z");
export const CaretUp = caret("caret-up", "M6.5 15 12 8 17.5 15Z");
