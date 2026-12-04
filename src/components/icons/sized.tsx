import { forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";
import { FOLIO_ICON_STROKE } from "./folio/create-folio-icon";

// An icon with a size of its own.
//
// Lucide draws at 24px unless told otherwise, and some of Folio's sets are
// 16px everywhere they are used (the sidebar's, the page starter's). This
// keeps that default where it was, so `<SbHomeIcon />` is still 16px and a
// call site that passes its own size still wins.
//
// It also sets the stroke, which is what lets a Folio icon sit beside a
// Lucide one without looking out of place: Lucide draws at 2 and Folio's set
// is a hairline, so a set holding both would otherwise be visibly two
// weights. A Folio icon already defaults to this; passing it here brings the
// Lucide ones down to meet it. Call sites still override either.
export function sized(Icon: LucideIcon, size: number) {
  const Sized = forwardRef<SVGSVGElement, LucideProps>((props, ref) => (
    <Icon size={size} strokeWidth={FOLIO_ICON_STROKE} {...props} ref={ref} />
  ));
  Sized.displayName = `Sized(${Icon.displayName ?? "Icon"})`;
  return Sized;
}
