import { createElement, forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";

// Folio's own icons.
//
// An icon here is the same shape of component as a Lucide one — it takes
// size, color, strokeWidth, absoluteStrokeWidth, a className and a ref, and
// ignores nothing — so a call site swaps one for the other by changing which
// module it imports from, and `sized()` wraps either.
//
// The drawing itself is data, not JSX: an array of [tag, attributes]. That is
// what scripts/build-icons.mjs writes out of an SVG, and it is why an icon
// file has no markup in it to get wrong.
//
// See docs/icons.md for the grid, the stroke and how to add one.

/** One icon's shapes: ["path", { d: "M3 11 12 4l9 7" }] and so on. */
export type IconNode = [tag: string, attrs: Record<string, string | number>][];

export interface FolioIconOptions {
  /**
   * A filled icon rather than a stroked one: the shapes are painted in the
   * current colour and nothing is stroked. Outline's set is drawn this way,
   * and a "line" in it is a filled bar with rounded ends.
   *
   * The build script sets this from the SVG, so an icon drawn filled in
   * Figma arrives filled here.
   */
  filled?: boolean;
  /**
   * The box the icon was drawn in, when it was not 24 × 24. SVG scales it
   * into whatever size the icon renders at, so the drawing needs no
   * rewriting — it only has to say what it was drawn in.
   */
  viewBox?: string;
  /**
   * How much that box is scaled by to reach 24, so the stroke can be
   * divided by it and land on the set's weight however the icon was drawn.
   */
  strokeScale?: number;
}

/**
 * The stroke every Folio icon draws at, on the 24-unit grid.
 *
 * 1.5 at 24 lands on 1px at the 16px the sidebar and the page starter use,
 * which is the hairline the set is built around. Lucide's own is 2.
 */
export const FOLIO_ICON_STROKE = 1.5;

const BASE = { xmlns: "http://www.w3.org/2000/svg" } as const;

/**
 * A Folio icon from its name and its shapes.
 *
 * Called once per icon, at module scope — never while rendering, or the
 * component identity changes every frame and the icon remounts.
 */
export function createFolioIcon(
  name: string,
  nodes: IconNode,
  {
    filled = false,
    viewBox = "0 0 24 24",
    strokeScale = 1,
  }: FolioIconOptions = {},
): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, Omit<LucideProps, "ref">>(
    function FolioIcon(
      {
        size = 24,
        color,
        strokeWidth = FOLIO_ICON_STROKE,
        absoluteStrokeWidth,
        className,
        children,
        ...rest
      },
      ref,
    ) {
      return createElement(
        "svg",
        {
          ref,
          ...BASE,
          viewBox,
          width: size,
          height: size,
          // A filled icon paints; a stroked one draws. strokeWidth is
          // accepted either way so a call site never has to know which this
          // icon is — it simply does nothing on a filled one.
          ...(filled
            ? { fill: color ?? "currentColor", stroke: "none" }
            : {
                fill: "none",
                stroke: color ?? "currentColor",
                strokeLinecap: "round",
                strokeLinejoin: "round",
                // absoluteStrokeWidth keeps the stroke the same thickness
                // on screen whatever the icon is scaled to, as Lucide's.
                strokeWidth:
                  (absoluteStrokeWidth
                    ? (Number(strokeWidth) * 24) / Number(size)
                    : Number(strokeWidth)) * strokeScale,
              }),
          className: ["folio-icon", className].filter(Boolean).join(" "),
          ...rest,
        },
        ...nodes.map(([tag, attrs], i) =>
          createElement(tag, { key: `${name}-${i}`, ...attrs }),
        ),
        children,
      );
    },
  );
  Icon.displayName = name;
  return Icon as LucideIcon;
}
