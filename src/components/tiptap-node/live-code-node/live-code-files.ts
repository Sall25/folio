import * as Y from "yjs";
import { cleanPath, freePath, inFolder } from "./live-code-paths";

// A project's files, in the page's own document.
//
// Until now a live code block kept its three files in its node attributes,
// which is how everyone on the page saw them change as they were typed —
// and also why two people could not type at once: an attribute is replaced
// whole, so the slower keystroke wins and the other person's characters go.
//
// A file is a Y.Text instead, and the usual rules of the shared document
// apply to it: edits merge character by character, both people keep what
// they wrote, and a binding can show the other's cursor. Nothing new is
// synced — these live in the page's Y.Doc and ride the connection the page
// already has.
//
// Pictures are not kept here. They are uploaded like any other file in
// Folio and the project holds their path and their URL (the node's own
// attributes), so a lesson full of screenshots costs the document nothing.

// Where a block's files live in the page's document: a type of its own,
// named after the block.
//
// Not a map of blocks holding a map of files, which is the shape it asks
// for and the wrong one: a shared map's entry has to be made by somebody,
// and two people opening the same block for the first time at the same
// moment each make one. The second replaces the first, and whatever was
// typed into the first goes with it. A top-level type is made by name, by
// everyone, without anyone deciding — so there is nothing to race over.
const ROOT = "liveCode";

export interface LiveCodeAsset {
  path: string;
  url: string;
}

/** One block's files. The same ones for everyone, without anyone making
 *  them: a top-level type comes into being by being named. */
export function projectFiles(ydoc: Y.Doc, blockId: string): Y.Map<Y.Text> {
  return ydoc.getMap<Y.Text>(`${ROOT}:${blockId}`);
}

export function filePaths(files: Y.Map<Y.Text>): string[] {
  return [...files.keys()].sort();
}

/** The text of one file, made if it is not there yet. */
export function fileText(files: Y.Map<Y.Text>, path: string): Y.Text {
  let text = files.get(path);
  if (!text) {
    text = new Y.Text();
    files.set(path, text);
  }
  return text;
}

/** What every file holds right now, for running the project. */
export function readFiles(files: Y.Map<Y.Text>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, text] of files.entries()) out[path] = text.toString();
  return out;
}

export function addFile(
  files: Y.Map<Y.Text>,
  path: string,
  text = "",
): string {
  const named = freePath(cleanPath(path) || "file.txt", files.keys());
  files.doc?.transact(() => {
    const made = new Y.Text();
    if (text) made.insert(0, text);
    files.set(named, made);
  });
  return named;
}

/**
 * Renaming, which is also moving: a file's folder is part of its name, so
 * "main.css" becoming "styles/main.css" is the same operation.
 *
 * The text is copied rather than carried — a Y.Text belongs to the place
 * it was put — so one person renaming a file while another is typing in it
 * keeps what was typed up to that moment, and the typing continues in the
 * file under its old name until their view catches up. Renaming is rare;
 * losing a keystroke to it is not the end of the world, and the
 * alternative is a shared type that cannot be moved at all.
 */
export function renameFile(
  files: Y.Map<Y.Text>,
  from: string,
  to: string,
): string | null {
  const text = files.get(from);
  if (!text) return null;
  const named = freePath(cleanPath(to) || from, [...files.keys()].filter((p) => p !== from));
  if (named === from) return from;
  const held = text.toString();
  files.doc?.transact(() => {
    const made = new Y.Text();
    if (held) made.insert(0, held);
    files.set(named, made);
    files.delete(from);
  });
  return named;
}

/** A folder renamed is every file under it renamed. */
export function renameFolder(
  files: Y.Map<Y.Text>,
  from: string,
  to: string,
): void {
  const under = inFolder(from, [...files.keys()]);
  const named = cleanPath(to);
  if (!named || !under.length) return;
  files.doc?.transact(() => {
    for (const path of under)
      renameFile(files, path, `${named}/${path.slice(from.length + 1)}`);
  });
}

export function deleteFile(files: Y.Map<Y.Text>, path: string): void {
  files.delete(path);
}

export function deleteFolder(files: Y.Map<Y.Text>, folder: string): void {
  const under = inFolder(folder, [...files.keys()]);
  files.doc?.transact(() => {
    for (const path of under) files.delete(path);
  });
}

/**
 * The three files a block used to be, made into real ones.
 *
 * Done once, by whoever opens an old block first, and only when there is
 * nothing there yet: a block that has files has already been through this,
 * and a block whose files were all deleted on purpose is not refilled.
 */
export function seedFiles(
  files: Y.Map<Y.Text>,
  from: { html: string; css: string; js: string },
  seeded: boolean,
): boolean {
  if (seeded || files.size > 0) return false;
  files.doc?.transact(() => {
    const put = (path: string, text: string) => {
      const made = new Y.Text();
      if (text) made.insert(0, text);
      files.set(path, made);
    };
    put("index.html", from.html);
    put("style.css", from.css);
    put("script.js", from.js);
  });
  return true;
}
