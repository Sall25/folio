// A reader's own copy of a live code block ("Try it myself"), kept on their
// device under the block's id. Never sent anywhere.
//
// A copy is the project's files, by path. It used to be three of them —
// html, css and js — and a copy made then is read as those three files, so
// nobody's tinkering is lost to the change.

export type LiveCodeCopy = Record<string, string>;

/** What a copy looked like when a block was three files. */
interface OldCopy {
  html: string;
  css: string;
  js: string;
}

const key = (blockId: string) => `folio:live-code:${blockId}`;

const isOld = (held: unknown): held is OldCopy =>
  !!held &&
  typeof held === "object" &&
  "html" in held &&
  "css" in held &&
  "js" in held;

export function loadCopy(blockId: string): LiveCodeCopy | null {
  try {
    const raw = localStorage.getItem(key(blockId));
    if (!raw) return null;
    const held = JSON.parse(raw) as unknown;
    if (isOld(held))
      return {
        "index.html": held.html,
        "style.css": held.css,
        "script.js": held.js,
      };
    return held as LiveCodeCopy;
  } catch {
    return null;
  }
}

export function saveCopy(blockId: string, copy: LiveCodeCopy) {
  try {
    localStorage.setItem(key(blockId), JSON.stringify(copy));
  } catch {
    /* storage full or blocked: the copy lasts until the page closes */
  }
}

export function dropCopy(blockId: string) {
  try {
    localStorage.removeItem(key(blockId));
  } catch {
    /* nothing to drop */
  }
}
