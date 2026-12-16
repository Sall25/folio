import { createElement, forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { PhosphorGlyph } from "./phosphor-glyph";

// Phosphor's glyphs in the shape of a Lucide icon (size, color, a className,
// a ref). Kept apart from phosphor.tsx, which exports only components.
// strokeWidth and absoluteStrokeWidth mean nothing to Phosphor, whose look is
// a word chosen in My settings (phosphor-glyph.tsx).

export function fromPhosphor(Glyph: PhosphorIcon): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, Omit<LucideProps, "ref">>(
    function PhosphorIconOf(props, ref) {
      return createElement(PhosphorGlyph, { ...props, glyph: Glyph, ref });
    },
  );
  Icon.displayName = Glyph.displayName ?? "PhosphorIcon";
  return Icon as LucideIcon;
}
