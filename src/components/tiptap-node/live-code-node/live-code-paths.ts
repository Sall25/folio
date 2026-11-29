// Paths in a live code project.
//
// A project is a flat list of files whose names carry their folders —
// "styles/main.css" — which is how the frame's own references read, and
// how a file is found when one of them is followed. Folders are not kept
// anywhere: a folder is what the paths say it is, so moving the last file
// out of one takes it away, and naming a file into a new one makes it.

export type FileKind = "html" | "css" | "js" | "json" | "image" | "other";

const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp)$/i;

export function kindOf(path: string): FileKind {
  const name = path.toLowerCase();
  if (name.endsWith(".html") || name.endsWith(".htm")) return "html";
  if (name.endsWith(".css")) return "css";
  if (name.endsWith(".js") || name.endsWith(".mjs")) return "js";
  if (name.endsWith(".json")) return "json";
  if (IMAGE.test(name)) return "image";
  return "other";
}

/** The folder a file is in, "" for one at the top. */
export function folderOf(path: string): string {
  const at = path.lastIndexOf("/");
  return at === -1 ? "" : path.slice(0, at);
}

export function nameOf(path: string): string {
  const at = path.lastIndexOf("/");
  return at === -1 ? path : path.slice(at + 1);
}

/**
 * A reference as written in a file, resolved against the file it is
 * written in: "../assets/logo.png" from "styles/main.css" is
 * "assets/logo.png". Null for anything that is not ours to resolve — a
 * URL, a data: blob, a fragment — which is left exactly as it was.
 */
export function resolvePath(from: string, ref: string): string | null {
  const trimmed = ref.trim();
  if (!trimmed) return null;
  if (/^([a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(trimmed)) return null;

  const bits = trimmed.replace(/[?#].*$/, "").split("/");
  // A leading slash means the root of the project, not of a disk.
  const base = trimmed.startsWith("/") ? [] : folderOf(from).split("/");
  const out: string[] = base.filter(Boolean);

  for (const bit of bits) {
    if (!bit || bit === ".") continue;
    if (bit === "..") out.pop();
    else out.push(bit);
  }
  return out.join("/");
}

/** Tidied the way a file is named: no leading slash, no "." or "..". */
export function cleanPath(path: string): string {
  return path
    .split("/")
    .map((bit) => bit.trim())
    .filter((bit) => bit && bit !== "." && bit !== "..")
    .join("/");
}

/** A name nothing else has, by adding a number to it. */
export function freePath(path: string, taken: Iterable<string>): string {
  const held = new Set(taken);
  if (!held.has(path)) return path;
  const dot = nameOf(path).lastIndexOf(".");
  const folder = folderOf(path);
  const name = nameOf(path);
  const stem = dot === -1 ? name : name.slice(0, dot);
  const ext = dot === -1 ? "" : name.slice(dot);
  for (let n = 2; n < 1000; n++) {
    const next = `${folder ? `${folder}/` : ""}${stem}-${n}${ext}`;
    if (!held.has(next)) return next;
  }
  return `${path}-${Date.now()}`;
}

/** Every file under a folder, for renaming or removing the lot of them. */
export function inFolder(folder: string, paths: string[]): string[] {
  const prefix = `${folder}/`;
  return paths.filter((p) => p.startsWith(prefix));
}

/**
 * Where something lands when it is dragged into a folder.
 *
 * Moving is renaming — a file's folder is part of its name — so this is
 * the path it will have: its own name in the folder it was dropped on, or
 * at the top of the project when it was dropped on nothing.
 */
export function movedInto(path: string, folder: string): string {
  const name = nameOf(path);
  return folder ? `${folder}/${name}` : name;
}

/**
 * Whether that move is worth making.
 *
 * Not into the folder it is already in, which would be a rename onto
 * itself, and not into itself or anything under it: a folder dragged into
 * its own child has nowhere to arrive, and the walk that renames what is
 * under it would chase the name it is writing.
 */
export function canMoveInto(path: string, folder: string): boolean {
  if (folderOf(path) === folder) return false;
  if (!folder) return true;
  return folder !== path && !folder.startsWith(`${path}/`);
}

export interface TreeRow {
  kind: "folder" | "file";
  /** The whole path, for a file; the folder's path, for a folder. */
  path: string;
  /** What is drawn: the last part of it. */
  name: string;
  depth: number;
}

/**
 * The paths as a list to draw: folders in their place, files under them,
 * each by its own name. Sorted so that folders come before loose files and
 * the order does not jump about as files are added.
 */
export function treeRows(paths: string[]): TreeRow[] {
  const sorted = [...paths].sort((a, b) => {
    const fa = folderOf(a);
    const fb = folderOf(b);
    if (fa !== fb) return fa === "" ? 1 : fb === "" ? -1 : fa.localeCompare(fb);
    return nameOf(a).localeCompare(nameOf(b));
  });

  const rows: TreeRow[] = [];
  const seen = new Set<string>();

  for (const path of sorted) {
    const folder = folderOf(path);
    if (folder && !seen.has(folder)) {
      // Every folder on the way down, so a nested one is not drawn adrift.
      const parts = folder.split("/");
      for (let i = 0; i < parts.length; i++) {
        const sofar = parts.slice(0, i + 1).join("/");
        if (seen.has(sofar)) continue;
        seen.add(sofar);
        rows.push({
          kind: "folder",
          path: sofar,
          name: parts[i],
          depth: i,
        });
      }
    }
    rows.push({
      kind: "file",
      path,
      name: nameOf(path),
      depth: folder ? folder.split("/").length : 0,
    });
  }
  return rows;
}
