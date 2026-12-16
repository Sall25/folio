import { createElement, forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";
import type { Icon as PhosphorIcon, IconWeight } from "@phosphor-icons/react";

// Phosphor's glyphs in the shape of a Lucide icon (size, color, a className,
// a ref). Kept apart from phosphor.tsx, which exports only components.

/** regular, light, bold, fill, duotone, thin. */
export const PHOSPHOR_WEIGHT: IconWeight = "regular";

export function fromPhosphor(Glyph: PhosphorIcon): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, Omit<LucideProps, "ref">>(
    function PhosphorGlyph(props, ref) {
      const {
        size = 24,
        color,
        strokeWidth,
        absoluteStrokeWidth,
        ...rest
      } = props;
      // Lucide's own props, which Phosphor has no use for.
      void strokeWidth;
      void absoluteStrokeWidth;
      return createElement(Glyph, {
        ref,
        size,
        color,
        weight: PHOSPHOR_WEIGHT,
        ...rest,
      });
    },
  );
  Icon.displayName = Glyph.displayName ?? "PhosphorIcon";
  return Icon as LucideIcon;
}
