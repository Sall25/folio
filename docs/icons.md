# Making an icon for Folio

Folio draws Lucide's icons. We are replacing them, one at a time, with our
own: a hairline outline set that belongs to Folio.

This is the whole process for one icon, from an empty Figma frame to the icon
on screen. It takes about twenty minutes the first time and five after that.
Nothing here needs you to understand the rest of the codebase.

---

## 1 · What an icon is, here

An icon is a React component that takes the same props a Lucide one takes:

```tsx
<SbHomeIcon />                      // 16px, hairline, current text colour
<House size={20} />
<House size={32} strokeWidth={1} /> // a call site can always override
```

You will not write that component. You draw an SVG, put it in a folder, and
run one command — `npm run icons` — which writes the component for you and
refuses the SVG if it is wrong. That refusal is most of the value: it is what
keeps twenty icons drawn by five people looking like one set.

---

## 2 · The style

Every icon in the set is drawn to the same rules. They are not suggestions;
the build script enforces most of them and a reviewer will catch the rest.

| | |
| --- | --- |
| **Canvas** | 24 × 24 |
| **Live area** | 20 × 20 — keep everything inside a 2-unit margin |
| **Stroke** | 1.5, and never set on the shape itself |
| **Caps and joins** | round, set once for the whole set |
| **Fill** | none. Outline only — nothing in this set is solid |
| **Colour** | none. An icon is one colour and it inherits it from the text around it |
| **Shapes** | 4 or fewer. More than that stops reading at 16px |
| **Corners** | round them by drawing them round, not with a corner radius on a rectangle |

Three rules that are easy to get wrong:

**Draw on whole and half units.** `M3 11` and `V20.5` are fine. `M3.0417 11.2`
is a shape that was dragged by hand, and it will blur at 16px. Use Figma's
arrow keys, not the mouse, for the last nudge.

**No shape carries its own stroke, fill or transform.** All of that lives in
one place (`create-folio-icon.tsx`) so the whole set can be changed at once.
A shape that brings its own has quietly left the set.

**Optical size, not measured size.** A square at 20 × 20 and a circle at
20 × 20 do not look the same size — the circle looks smaller. Round shapes
want to be about one unit bigger than square ones. Trust your eye over the
numbers.

### Where the 1.5 comes from

The sidebar and the page starter draw at **16px**. An icon drawn on a 24 grid
at stroke 1.5 lands on `1.5 × 16 ÷ 24 = 1px` on screen — one clean pixel, which
is what makes a hairline look deliberate rather than faint. Lucide's own stroke
is 2, which is why the Lucide icons in those sets are also asked to draw at 1.5
(`sized.tsx`), so the two sit together while the set is half-finished.

---

## 3 · Drawing it in Figma

Worked through with **Home**, which is the one already in the repo — open
`src/components/icons/folio/svg/house.svg` and compare as you go.

1. **Frame.** `A`, then draw a frame and set it to 24 × 24 in the right-hand
   panel. Name it `house` — lower case, hyphens, no spaces. The frame's name
   becomes the file name.

2. **Grid.** With the frame selected, Layout grid → Grid, size 1, colour at
   about 10% opacity. Add a second one, size 4, slightly darker. The 1-unit
   grid is what you snap to; the 4-unit one keeps you honest about the margin.
   View → Snap to pixel grid on.

3. **Margin.** Draw a 20 × 20 rectangle at x 2, y 2, no fill, dashed stroke,
   and lock it. Nothing you draw may cross it. Delete it before exporting.

4. **The roof.** Pen tool `P`. Click at `3, 11`, then `12, 4`, then `21, 11`.
   Press `Esc` — an open path of three points. In the stroke panel: weight 1.5,
   cap round, join round.

5. **The walls.** Pen again: `5.25, 9.25` → `5.25, 20.5` → `18.75, 20.5` →
   `18.75, 9.25`. Open path, same stroke.

   Why those numbers and not 5 and 19: the walls have to end exactly on the
   roof's slope, or you get a notch at 16px that you will not see at 100% zoom
   and will see in the sidebar. The slope from `3,11` to `12,4` drops 7 over 9,
   so at 2.25 units in from the eaves it has dropped 1.75 — hence 9.25.

6. **The door.** Pen: `9.75, 20.5` → `9.75, 14.5` → `14.25, 14.5` →
   `14.25, 20.5`. Centred on 12, 4.5 wide, 6 tall.

7. **Look at it small.** Zoom to 16px and 20px. This is the only test that
   matters. If the door closes up or the roof merges with the wall, open the
   shapes out — do not thin the stroke.

8. **Clean up.** Delete the margin rectangle. Select every shape and flatten
   each one (`⌘E` / `Ctrl+E`) so none carries a transform. If you grouped
   anything, ungroup it (`⌘⇧G`). The frame should contain only vectors, as
   siblings.

> Inkscape works just as well — a 24 × 24 document, a 1px grid, the Bézier
> tool, and **Save as → Optimized SVG**. The rules above are the same.

---

## 4 · Save it — do not Export it

This is the step that goes wrong first, so it gets its own section.

### Inkscape

**Do not use File → Export.** That dialog is Inkscape's *raster* path: it asks
for a width, a height and a DPI because it is about to make a bitmap. If it is
offering you "2 × 3 px at 5.47 DPI", it is telling you the document is not
24 × 24 — fix that in Document Properties before anything else.

1. **File → Document Properties** (`Ctrl+Shift+D`). Width **24**, height
   **24**, units **px**. Scale 1.0, so one user unit is one px.

   This is worth doing, but it is not a rule. An icon drawn on some other
   page size still builds: the script carries the document's own viewBox into
   the component and corrects the stroke for the difference, so it draws at
   the set's weight anyway. It warns, because a page that is not square
   leaves air on two sides and that icon will look smaller than its
   neighbours — but nothing stops you.
2. **File → Save a Copy** (`Ctrl+Shift+Alt+S`).
3. Format: **Optimized SVG (*.svg)**. Save into
   `src/components/icons/folio/svg/` as `house.svg`.
4. In the options dialog: coordinate precision **3**, "Convert CSS attributes
   to XML attributes" **on**, "Collapse groups" **on**, "Keep editor data"
   **off**, "Remove metadata" **off or on, it does not matter**, "Work around
   renderer bugs" **off**.

Plain SVG works too. The build script reads what Inkscape actually writes —
the layer `<g>`, the `style="fill:none;stroke:#000000;stroke-width:2"`, the
`sodipodi:` leftovers — and drops all of it. You do not have to clean the file
by hand.

Inkscape also puts a `transform="translate(...)"` on the layer as soon as you
move anything. That is folded into the icon's viewBox for you — moving
everything by the same amount is the same as moving the frame the other way,
so nothing has to be redrawn.

What it cannot fold away is a transform that does more than move: a rotation,
a scale, a skew, or a transform on an individual shape. If it complains about
one, select everything and **Path → Object to Path** (`Shift+Ctrl+C`), then
save again.

### Figma

Select the frame. Export → **SVG**, with "Include id attribute" off, "Outline
text" off, "Simplify stroke" off. Ungroup (`⌘⇧G`) and flatten each shape
(`⌘E`) first, so nothing carries a transform.

### What a good file looks like

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M3.5 11.5 12 4l8.5 7.5" />
  <path d="M6 9.3V20h12V9.3" />
  <path d="M9.75 20v-4.5a2.25 2.25 0 0 1 4.5 0V20" />
</svg>
```

Yours will be messier than that and it will still build. The only parts that
have to be right are the viewBox, the absence of transforms, and the shapes.

### Filled or stroked

Both work. The script looks at how you painted the shapes: painted and not
stroked means a filled icon, and it passes `{ filled: true }` to the component
so it renders filled, keeping any `fill-rule` you used for a cut-out.

Pick one for the whole set and stay with it. A set that is half filled and
half stroked looks like two sets.

## 5 · Build it

```powershell
npm run icons
```

```
1 icon: house
```

That wrote `src/components/icons/folio/house.ts` and added it to
`src/components/icons/folio/index.ts`. Both are generated — never edit them by
hand; change the SVG and run it again.

If something is wrong it writes nothing and says what to fix:

```
  house.svg: contains a <g>. Ungroup in Figma (⌘⇧G) and export again.

Nothing was written. Fix the above and run it again.
```

---

## 6 · Name it

**An icon takes the name of the Lucide icon it replaces.** Home replaces
Lucide's `House`, so the file is `house.svg` and the export is `House`.

That is what makes using it a one-line change, and it means nobody has to
learn a second vocabulary. Look the name up at <https://lucide.dev/icons> and
use it exactly, in lower case with hyphens: `message-square`, `users-round`,
`square-pen`, `trash-2`, `file-text`.

For something Lucide has no icon for, pick the name Lucide would have used —
short, literal, in English, describing the drawing and not where it is used.
`teamspace` is a Folio word for a Folio idea; the icon is three people, so it
is `users-round`.

---

## 7 · Use it

### In one of the named sets

Most icons on screen come from a set — `sidebar-icons.tsx`,
`page-starter-icons.tsx`. Swapping one is a change of import:

```diff
  import { sized } from "src/components/icons/sized";
+ import { House } from "src/components/icons/folio";
  import {
    ChevronDown,
-   House,
    Inbox,
  } from "lucide-react";
```

Nothing else changes. `SbHomeIcon` is still `SbHomeIcon`, still 16px, still
wherever it was.

### Where a name is stored rather than written

A page's icon, a property type's, a pinned block's — those are drawn by
`IconByName` from a name kept in the database, which resolves through
`icon-lookup.ts` against Lucide's own map. A Folio icon is not in that map, so
a stored name will not find it yet.

Making the set pickable is its own change and its own pull request: the
lookup has to search both maps, and the picker's list
(`features/pages/cover/data/lucide-icon-names.ts`) has to carry the Folio
names. Until that lands, Folio icons work in the sets and not in the picker.

---

## 8 · Size

An icon has no size of its own — it draws at whatever it is asked for, and
`size` always wins at the call site:

```tsx
<House />            // 24, the default
<House size={20} />
```

What most of the app actually uses is a **set**, and the set fixes the size in
one line. In `src/components/tiptap-icons/sidebar-icons.tsx`:

```ts
const at = (Icon: Parameters<typeof sized>[0]) => sized(Icon, 16);
```

Change the 16 and every sidebar icon follows. `page-starter-icons.tsx` has its
own `at()` at its own size.

That one number matters more than it looks. An icon drawn inside a 14-unit box
on a 24 grid — which is the proportion Outline uses — is only about 9 real
pixels of drawing at `size={16}`, and it reads as too small however well it is
drawn. Either draw into a bigger share of the box, or raise the set's size to
18 or 20. Decide it once, for the set, and draw every icon to that decision.

## 9 · Check your work

```powershell
npm run dev
```

Look at it where it actually lives — in the sidebar, at 16px, next to the
icons that are still Lucide's. Then:

- **Both themes.** Light and dark. A hairline that reads on white can
  disappear on near-black.
- **Beside its neighbours.** It should look like the same hand drew it. If it
  looks lighter or heavier than the Lucide ones around it, the stroke is
  wrong, not the drawing.
- **At 16, 20 and 24.** The sidebar is 16, the record panel is 20, the page
  starter is 24.
- **Hover and active.** The icon takes the text colour; make sure nothing in
  the SVG is fighting that.

---

## 10 · Before you open a pull request

- [ ] The document was 24 × 24 px (the build warns if not), and the drawing filled its share of the box
- [ ] You saved it (Optimized SVG), you did not Export it
- [ ] Coordinates are whole or half units
- [ ] No transform on any shape or layer
- [ ] Filled or stroked to match the rest of the set
- [ ] 4 shapes or fewer
- [ ] The name is the Lucide name it replaces, in lower case with hyphens
- [ ] `npm run icons` ran clean and you committed what it wrote
- [ ] You looked at it at 16px, in both themes, beside its neighbours
- [ ] `npm run lint` and `npm run test` pass

Put a screenshot of the icon at 16px in the pull request, in the sidebar,
light and dark. It is the only review anyone can actually do.

---

## Which icons we need

Being tracked as issues, one per icon: **home**, **message**, **teamspace**,
**inbox**, **create**, **templates**, **trash**, **file** (the default page
icon), **pin**, **search**, **settings**, **calendar**, **database**.

Take one, say so on the issue, and work from this page.

> Note for whoever picks up **pin**: `src/features/editor/pins/pin-icons.ts`
> still holds Material Symbols names (`format_quote`, `horizontal_rule`), and
> `mine-pins.tsx` has a `"link_off"` string literal. Those names resolve to
> nothing, so those pins draw the fallback file icon today. Worth fixing in
> the same pull request.
