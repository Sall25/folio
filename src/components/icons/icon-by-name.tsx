import { forwardRef, lazy, Suspense } from "react";
import { icons, type LucideProps } from "lucide-react";
import { ICON_FALLBACK, iconKey } from "./icon-lookup";
import { splitIconName } from "./icon-style";

// An icon drawn from a name that was stored rather than written.
// icon-lookup.ts resolves the name; an unknown one falls back rather than
// leaving a hole in the row.
//
// A name with a look ("file-text;look:duotone") is a Phosphor icon, drawn in
// that look; one without is a Lucide icon, as every name saved before
// Phosphor. Phosphor's catalog is a chunk of its own, loaded the first time
// a name asks for it; Lucide's icon of the same name stands in meanwhile.
const PhosphorByName = lazy(() => import("./phosphor-by-name"));

/** A stored name drawn by Lucide (the look it may carry is ignored). */
export const IconByLucide = forwardRef<
  SVGSVGElement,
  LucideProps & { name: string | null | undefined }
>(function IconByLucide({ name, ...props }, ref) {
  // Read from Lucide's own map, not made here: the same name is the same
  // component every render, so nothing remounts.
  const Icon = icons[iconKey(name) ?? ICON_FALLBACK];
  return <Icon {...props} ref={ref} />;
});

export const IconByName = forwardRef<
  SVGSVGElement,
  LucideProps & { name: string | null | undefined }
>(function IconByName({ name, ...props }, ref) {
  const { look } = name ? splitIconName(name).override : { look: undefined };
  const lucide = <IconByLucide name={name} {...props} ref={ref} />;
  if (!look || !name) return lucide;
  return (
    <Suspense fallback={lucide}>
      <PhosphorByName name={name} look={look} {...props} ref={ref} />
    </Suspense>
  );
});
