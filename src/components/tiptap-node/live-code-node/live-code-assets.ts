import type { LiveCodeAsset } from "./live-code-files";
import { cleanPath, freePath, nameOf } from "./live-code-paths";

// The project's pictures.
//
// A picture is a file of the project like any other — it has a path, it
// sits in a folder, the page refers to it by name — but it is not kept in
// the document: it is uploaded like anything else in Folio and the block
// keeps where it went (live-code-files.ts says why). So the text files
// live in the page's document and the pictures live in the node's own
// attributes, and this is what makes the two read as one list of files.

/** Where a dropped picture goes when nothing says otherwise. */
export const ASSET_FOLDER = "assets";

/** What the frame can show. Anything else is not a picture to us. */
const PICTURE = /^image\//;

export function isPicture(file: File): boolean {
  return PICTURE.test(file.type);
}

/**
 * A tidy, free path for a file somebody dropped.
 *
 * Its own name, kept — that is what the person will type in their HTML —
 * in the folder they dropped it on, and numbered if it is taken.
 */
export function assetPath(
  name: string,
  taken: Iterable<string>,
  folder: string = ASSET_FOLDER,
): string {
  const bare = nameOf(cleanPath(name)) || "image";
  const dir = cleanPath(folder);
  return freePath(dir ? `${dir}/${bare}` : bare, taken);
}

export function assetAt(
  assets: readonly LiveCodeAsset[],
  path: string,
): LiveCodeAsset | undefined {
  return assets.find((a) => a.path === path);
}

export function isAssetPath(
  assets: readonly LiveCodeAsset[],
  path: string,
): boolean {
  return assets.some((a) => a.path === path);
}

/** One more picture, or the same one again at a path it already has. */
export function withAsset(
  assets: readonly LiveCodeAsset[],
  asset: LiveCodeAsset,
): LiveCodeAsset[] {
  const held = assets.filter((a) => a.path !== asset.path);
  return [...held, asset];
}

export function withoutAsset(
  assets: readonly LiveCodeAsset[],
  path: string,
): LiveCodeAsset[] {
  return assets.filter((a) => a.path !== path);
}

/**
 * Renaming a picture, which is also moving it.
 *
 * What it is called is what the page says in its `src`, so a rename that
 * would land on a name already in use is numbered rather than allowed to
 * replace it.
 */
export function renamedAsset(
  assets: readonly LiveCodeAsset[],
  from: string,
  to: string,
  taken: Iterable<string> = [],
): LiveCodeAsset[] {
  const asset = assetAt(assets, from);
  if (!asset) return [...assets];
  const others = [
    ...assets.filter((a) => a.path !== from).map((a) => a.path),
    ...taken,
  ];
  const named = freePath(cleanPath(to) || from, others);
  return assets.map((a) => (a.path === from ? { ...a, path: named } : a));
}

/** A folder renamed is every picture under it renamed. */
export function renamedAssetFolder(
  assets: readonly LiveCodeAsset[],
  from: string,
  to: string,
): LiveCodeAsset[] {
  const dir = cleanPath(to);
  if (!dir) return [...assets];
  return assets.map((a) =>
    a.path === from || a.path.startsWith(`${from}/`)
      ? { ...a, path: `${dir}${a.path.slice(from.length)}` }
      : a,
  );
}

/** And a folder deleted is every picture under it gone. */
export function withoutAssetFolder(
  assets: readonly LiveCodeAsset[],
  folder: string,
): LiveCodeAsset[] {
  return assets.filter(
    (a) => a.path !== folder && !a.path.startsWith(`${folder}/`),
  );
}

/** Everything the block holds, as one list: its files and its pictures. */
export function allPaths(
  files: readonly string[],
  assets: readonly LiveCodeAsset[],
): string[] {
  const seen = new Set(files);
  for (const a of assets) seen.add(a.path);
  return [...seen].sort();
}
