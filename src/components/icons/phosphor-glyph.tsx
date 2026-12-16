import { forwardRef } from "react";
import type { LucideProps } from "lucide-react";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { useIconWeight } from "./icon-weight";

// One Phosphor glyph, drawn in the weight the person chose (My settings ›
// Icon style). phosphor-adapter.ts wraps it in a Lucide-shaped icon.
export const PhosphorGlyph = forwardRef<
  SVGSVGElement,
  Omit<LucideProps, "ref"> & { glyph: PhosphorIcon }
>(function PhosphorGlyph(
  {
    glyph: Glyph,
    size = 24,
    color,
    className,
    // Lucide's own props, which Phosphor has no use for.
    strokeWidth: _strokeWidth,
    absoluteStrokeWidth: _absoluteStrokeWidth,
    ...rest
  },
  ref,
) {
  void _strokeWidth;
  void _absoluteStrokeWidth;
  const [weight] = useIconWeight();
  return (
    <Glyph
      ref={ref}
      size={size}
      color={color}
      weight={weight}
      className={["phosphor-icon", className].filter(Boolean).join(" ")}
      {...rest}
    />
  );
});
