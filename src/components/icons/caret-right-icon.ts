import { createLucideIcon } from "lucide-react";

// A solid, softly rounded triangle pointing right: the disclosure caret for
// rows that open (sub-items). Lucide's chevrons are open strokes; this one is
// filled. The stroke in the same colour rounds its corners. Rotate it 90° for
// the open state.
export const CaretRight = createLucideIcon("caret-right", [
  ["path", { d: "M9 6.5 16 12 9 17.5Z", fill: "currentColor", key: "caret" }],
]);
