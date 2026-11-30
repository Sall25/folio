import { forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";

// A Lucide icon with a size of its own.
//
// Lucide draws at 24px unless told otherwise, and some of Folio's sets are
// 16px everywhere they are used (the sidebar's, the page starter's). This
// keeps that default where it was, so `<SbHomeIcon />` is still 16px and a
// call site that passes its own size still wins.
export function sized(Icon: LucideIcon, size: number) {
  const Sized = forwardRef<SVGSVGElement, LucideProps>((props, ref) => (
    <Icon size={size} {...props} ref={ref} />
  ));
  Sized.displayName = `Sized(${Icon.displayName ?? "Icon"})`;
  return Sized;
}
