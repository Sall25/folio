import { forwardRef } from "react";
import type { LucideProps } from "lucide-react";
import type { Icon } from "@phosphor-icons/react";
import { phosphorIcon } from "./phosphor-catalog";
import { splitIconName, type IconLook } from "./icon-style";
import { IconByLucide } from "./icon-by-name";

type Props = LucideProps & { name: string; look: IconLook };

// One Phosphor icon in a look. Lucide's own props mean nothing to it.
const Draw = forwardRef<
  SVGSVGElement,
  LucideProps & { Glyph: Icon; look: IconLook }
>(function Draw(
  {
    Glyph,
    look,
    strokeWidth,
    absoluteStrokeWidth,
    size = 24,
    className,
    ...props
  },
  ref,
) {
  void strokeWidth;
  void absoluteStrokeWidth;
  return (
    <Glyph
      ref={ref}
      size={size}
      weight={look}
      className={["phosphor-icon", className].filter(Boolean).join(" ")}
      {...props}
    />
  );
});

// A stored name drawn by Phosphor, in the look the name carries. A name
// Phosphor doesn't have is drawn by Lucide, as before. The catalog gives the
// same component for a name every time, so nothing remounts.
const PhosphorByName = forwardRef<SVGSVGElement, Props>(function PhosphorByName(
  { name, look, ...props },
  ref,
) {
  const Glyph = phosphorIcon(splitIconName(name).glyph);
  if (!Glyph) return <IconByLucide name={name} {...props} ref={ref} />;
  return <Draw Glyph={Glyph} look={look} {...props} ref={ref} />;
});

export default PhosphorByName;
