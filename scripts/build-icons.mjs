// Turns the SVGs in src/components/icons/folio/svg into icon components.
//
//   npm run icons
//
// One .ts file per SVG, plus the export list in index.ts. Nothing is
// installed to run this.
//
// It takes what Figma and Inkscape actually write, which is not the tidy
// file people imagine: Inkscape wraps everything in a layer <g>, puts the
// stroke in a style="" string, and leaves its own namespaces behind. All of
// that is unwrapped and dropped here rather than being your problem.
//
// What it still refuses, because these change how the icon draws and the
// set has to decide those once:
//   • a viewBox that is not "0 0 24 24"
//   • a transform on a shape or on a group
//   • gradients, masks, clip paths, filters, text, images
//   • more than 6 shapes
//
// Whether an icon is drawn filled or stroked is read from the SVG and
// passed to createFolioIcon, so both kinds of icon survive the trip.

import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "src/components/icons/folio");
const SVG_DIR = join(DIR, "svg");

const SHAPES = ["path", "circle", "ellipse", "line", "polyline", "polygon", "rect"];
const KEEP = {
  path: ["d"],
  circle: ["cx", "cy", "r"],
  ellipse: ["cx", "cy", "rx", "ry"],
  line: ["x1", "y1", "x2", "y2"],
  polyline: ["points"],
  polygon: ["points"],
  rect: ["x", "y", "width", "height", "rx", "ry"],
};
// Kept, because an even-odd cut-out is part of the drawing on a filled icon.
const KEEP_ALL = { "fill-rule": "fillRule", "clip-rule": "clipRule" };
// Dropped: how an icon is painted is the set's decision, made once in
// create-folio-icon.tsx, not something a single SVG gets to carry in.
const PAINT = [
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "stroke-opacity",
  "fill-opacity", "opacity", "paint-order", "vector-effect", "color",
];
// Ignored: editor book-keeping that means nothing outside Figma or Inkscape.
const NOISE = /^(id|class|aria-\w+|data-\w+|sodipodi:\w+|inkscape:\w+|xmlns(:\w+)?|version|xml:\w+|role|label)$/;
// Containers and metadata that carry no drawing.
const SKIP_TAGS = ["svg", "defs", "metadata", "title", "desc", "style", "namedview"];
// <inkscape:grid>, <sodipodi:namedview>, <rdf:RDF>, <cc:Work>… — anything an
// editor writes in its own namespace is its own book-keeping, never drawing.
const NAMESPACED = /^[a-z]+:/i;
const HARD_STOP = {
  linearGradient: "a gradient",
  radialGradient: "a gradient",
  mask: "a mask",
  clipPath: "a clip path",
  filter: "a filter",
  image: "an embedded image",
  text: "live text",
  use: "a <use> reference",
};

/** "arrow-up-right" → "ArrowUpRight" */
const pascal = (s) => s.replace(/(^|[-_])([a-z0-9])/g, (_, __, c) => c.toUpperCase());

function fail(file, message) {
  console.error(`\n  ${basename(file)}: ${message}`);
  process.exitCode = 1;
  return null;
}

/**
 * The offset a transform amounts to, or null when it is more than one.
 * translate(x), translate(x,y) and the matrix form of either all count.
 */
function translateOf(value) {
  const v = value.trim();
  let m = /^translate\(\s*(-?[\d.eE+]+)\s*[, ]\s*(-?[\d.eE+]+)?\s*\)$/.exec(v);
  if (m) return [Number(m[1]), Number(m[2] ?? 0)];
  m = /^matrix\(\s*([-\d.eE+]+)[, ]\s*([-\d.eE+]+)[, ]\s*([-\d.eE+]+)[, ]\s*([-\d.eE+]+)[, ]\s*([-\d.eE+]+)[, ]\s*([-\d.eE+]+)\s*\)$/.exec(v);
  if (m) {
    const [a, b, c, d, e, f] = m.slice(1).map(Number);
    if (a === 1 && b === 0 && c === 0 && d === 1) return [e, f];
  }
  return null;
}

/** "fill:none;stroke:#000;stroke-width:2" → { fill: "none", ... } */
function parseStyle(value) {
  const out = {};
  for (const part of value.split(";")) {
    const i = part.indexOf(":");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

const isPaint = (v) => v && v !== "none" && v !== "transparent";

function parse(file) {
  const src = readFileSync(file, "utf8");

  // The viewBox is whatever the document was drawn at. It is carried into
  // the component rather than demanded of you: SVG scales the drawing into
  // whatever size it is rendered at, so a 21.16 × 23.74 page from Inkscape's
  // "resize page to drawing" draws exactly as well as a tidy 24 × 24 one.
  //
  // The one thing that does not come along for free is the stroke: a stroke
  // of 2 in a 21-wide box is 2.27 once that box is scaled up to 24. So the
  // scale is recorded and the icon's default stroke divided by it, and every
  // icon in the set ends up the same weight on screen whatever it was drawn
  // in.
  const viewBox = /viewBox\s*=\s*"([^"]*)"/.exec(src)?.[1]?.trim().replace(/,/g, " ");
  if (!viewBox) return fail(file, "has no viewBox, so nothing says how big the drawing is.");
  const box = viewBox.split(/\s+/).map(Number);
  if (box.length !== 4 || box.some((n) => !Number.isFinite(n)))
    return fail(file, `viewBox is "${viewBox}", which is not four numbers.`);
  const [, , vw, vh] = box;
  if (vw <= 0 || vh <= 0) return fail(file, `viewBox is "${viewBox}", which has no size.`);
  // meet-scaling fits the longer side, so that is what the stroke follows.
  const strokeScale = Math.max(vw, vh) / 24;
  const square = Math.abs(vw - vh) < 0.01;
  if (Math.abs(strokeScale - 1) > 0.005 || !square)
    console.warn(
      `  ${basename(file)}: drawn at ${+vw.toFixed(2)} × ${+vh.toFixed(2)}, not 24 × 24.\n` +
        `    It will build and draw correctly — the stroke is corrected for you.\n` +
        `    ${square ? "" : "A page that is not square leaves air on two sides, so this icon will look smaller than its neighbours.\n    "}` +
        `    To put it on the set's grid: Document Properties → 24 × 24 px, then select all and centre it on the page.`,
    );

  for (const [tag, what] of Object.entries(HARD_STOP))
    if (new RegExp(`<${tag}[\\s>/]`).test(src))
      return fail(file, `contains ${what}, which an icon cannot carry. Draw it with plain shapes.`);

  const nodes = [];
  const groupShift = [];
  let filled = false;
  const re = /<([\w:]+)\b([^>]*?)\/?>/g;
  let m;

  while ((m = re.exec(src))) {
    const [, tag, raw] = m;

    // A group is Inkscape's layer, or a Figma group someone forgot to
    // ungroup. Either is fine as long as it does not move what is inside
    // it — the shapes within are read as if it were not there.
    if (tag === "g") {
      const t = /\btransform\s*=\s*"([^"]*)"/.exec(raw);
      if (!t) continue;
      // Inkscape moves the layer rather than the drawing, so a layer with
      // translate(-2, -0.44) on it is the normal state of a file somebody
      // has edited. A translate is only an offset, and an offset on
      // everything is the same as moving the viewBox the other way — so it
      // is folded in here exactly, with no coordinate rewriting.
      const shift = translateOf(t[1]);
      if (!shift)
        return fail(
          file,
          `a group carries transform="${t[1]}", which does more than move the drawing.\n` +
            `    Inkscape: select all, then Path → Object to Path (⇧⌘C), and save again.\n` +
            `    Figma: ungroup (⌘⇧G) and flatten each shape (⌘E).`,
        );
      groupShift.push(shift);
      continue;
    }
    if (SKIP_TAGS.includes(tag) || tag.startsWith("/") || NAMESPACED.test(tag)) continue;
    if (!SHAPES.includes(tag))
      return fail(file, `<${tag}> is not one of ${SHAPES.join(", ")}.`);

    const attrs = {};
    const are = /([\w:-]+)\s*=\s*"([^"]*)"/g;
    let a;
    let hasFill = false;
    let hasStroke = false;

    const take = (key, value) => {
      if (key === "transform")
        return fail(
          file,
          `<${tag}> carries transform="${value}", so its coordinates are not where they look.\n` +
            `    Inkscape: Path → Object to Path (⇧⌘C), then save as Optimized SVG.\n` +
            `    Figma: flatten the shape (⌘E).`,
        );
      if (PAINT.includes(key)) {
        if (key === "fill" && isPaint(value)) hasFill = true;
        if (key === "stroke" && isPaint(value)) hasStroke = true;
        return true;
      }
      if (KEEP_ALL[key]) {
        attrs[KEEP_ALL[key]] = value;
        return true;
      }
      if (NOISE.test(key)) return true;
      if (KEEP[tag].includes(key)) {
        attrs[key] = value.replace(/\s+/g, " ").trim();
        return true;
      }
      return true; // anything else is editor noise; drop it quietly
    };

    while ((a = are.exec(raw))) {
      const [, key, value] = a;
      if (key === "style") {
        // Inkscape puts the whole paint in here.
        for (const [k, v] of Object.entries(parseStyle(value))) {
          if (k === "transform") return fail(file, `<${tag}> has a transform in its style="".`);
          if (take(k, v) === null) return null;
        }
        continue;
      }
      if (take(key, value) === null) return null;
    }

    if (!Object.keys(attrs).some((k) => KEEP[tag].includes(k)))
      return fail(file, `<${tag}> has nothing to draw with — no ${KEEP[tag].join(" / ")}.`);

    // Filled if any shape is painted and not stroked. A set is one or the
    // other; a mixed file is almost always a mistake.
    if (hasFill && !hasStroke) filled = true;
    nodes.push([tag, attrs]);
  }

  if (!nodes.length) return fail(file, "has no shapes in it.");
  if (nodes.length > 6)
    return fail(file, `has ${nodes.length} shapes. Keep an icon to 4 or fewer — more than that will not read at 16px.`);

  // One moved layer is the ordinary case and is folded into the viewBox.
  // Two groups moved by different amounts cannot be, since the viewBox
  // moves everything at once.
  let outBox = viewBox;
  if (groupShift.length) {
    const same = groupShift.every(([x, y]) => x === groupShift[0][0] && y === groupShift[0][1]);
    if (!same)
      return fail(
        file,
        `has groups moved by different amounts, which cannot be folded away.\n` +
          `    Inkscape: select all and Path → Object to Path (⇧⌘C), then save again.`,
      );
    const [tx, ty] = groupShift[0];
    const [minX, minY] = box;
    outBox = `${+(minX - tx).toFixed(4)} ${+(minY - ty).toFixed(4)} ${+vw.toFixed(4)} ${+vh.toFixed(4)}`;
  }
  return { nodes, filled, viewBox: outBox, strokeScale };
}

function emit(name, { nodes, filled, viewBox, strokeScale }) {
  const body = nodes
    .map(([tag, attrs]) => {
      const pairs = Object.entries(attrs)
        .map(([k, v]) => `${/^[a-zA-Z]+$/.test(k) ? k : `"${k}"`}: ${JSON.stringify(v)}`)
        .join(", ");
      return `  [${JSON.stringify(tag)}, { ${pairs} }],`;
    })
    .join("\n");
  const parts = [];
  if (filled) parts.push("filled: true");
  if (viewBox !== "0 0 24 24") parts.push(`viewBox: ${JSON.stringify(viewBox)}`);
  if (Math.abs(strokeScale - 1) > 0.005) parts.push(`strokeScale: ${+strokeScale.toFixed(4)}`);
  const opts = parts.length ? `, { ${parts.join(", ")} }` : "";
  return `// Generated by scripts/build-icons.mjs from svg/${name}.svg — do not edit.
// Change the SVG and run \`npm run icons\`.
import { createFolioIcon } from "./create-folio-icon";

export const ${pascal(name)} = createFolioIcon("${pascal(name)}", [
${body}
]${opts});
`;
}

if (!existsSync(SVG_DIR)) {
  console.error(`No ${SVG_DIR}. Put your exported SVGs there.`);
  process.exit(1);
}

const files = readdirSync(SVG_DIR).filter((f) => f.endsWith(".svg")).sort();
if (!files.length) {
  console.error(`No SVGs in ${SVG_DIR}.`);
  process.exit(1);
}

const written = [];
for (const f of files) {
  const name = basename(f, ".svg");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
    console.error(`\n  ${f}: name it in lower case with hyphens — "arrow-up-right.svg".`);
    process.exitCode = 1;
    continue;
  }
  const icon = parse(join(SVG_DIR, f));
  if (!icon) continue;
  writeFileSync(join(DIR, `${name}.ts`), emit(name, icon));
  written.push({ name, filled: icon.filled });
}

if (process.exitCode) {
  console.error(`\nNothing was written. Fix the above and run it again.\n`);
  process.exit(1);
}

const header = `// Folio's own icons.
//
// Each one is named after the Lucide icon it replaces, so swapping one in is
// a change of import path and nothing else:
//
//   - import { House } from "lucide-react";
//   + import { House } from "src/components/icons/folio";
//
// The list below is generated by scripts/build-icons.mjs; the two lines under
// it are not, and are kept when it rewrites this file.

`;
writeFileSync(
  join(DIR, "index.ts"),
  header +
    written.map(({ name }) => `export { ${pascal(name)} } from "./${name}";`).join("\n") +
    `\n\nexport { createFolioIcon, FOLIO_ICON_STROKE } from "./create-folio-icon";\nexport type { FolioIconOptions, IconNode } from "./create-folio-icon";\n`,
);

const list = written.map(({ name, filled }) => `${name}${filled ? " (filled)" : ""}`).join(", ");
console.log(`${written.length} icon${written.length === 1 ? "" : "s"}: ${list}`);
