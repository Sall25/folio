import { forwardRef } from "react";
import { icons, type LucideProps } from "lucide-react";
import { ICON_FALLBACK, iconKey } from "./icon-lookup";

// An icon drawn from a name that was stored rather than written.
// icon-lookup.ts resolves the name; an unknown one falls back rather than
// leaving a hole in the row.
export const IconByName = forwardRef<
  SVGSVGElement,
  LucideProps & { name: string | null | undefined }
>(function IconByName({ name, ...props }, ref) {
  // Read from Lucide's own map, not made here: the same name is the same
  // component every render, so nothing remounts.
  const Icon = icons[iconKey(name) ?? ICON_FALLBACK];
  return <Icon {...props} ref={ref} />;
});
