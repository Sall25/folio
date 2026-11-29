import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as Y from "yjs";
import { useCollabProvider } from "src/features/editor/context/collab-provider-context";
import {
  addFile,
  deleteFile,
  deleteFolder,
  filePaths,
  fileText,
  projectFiles,
  readFiles,
  renameFile,
  renameFolder,
  seedFiles,
} from "./live-code-files";
import type { LiveCodeAsset } from "./live-code-files";

// The block's project, as React sees it.
//
// The files live in the page's own document (live-code-files.ts). This
// watches them, hands out the shared text for whichever file is open, and
// keeps a plain copy of the lot — which is what runs the result, and what
// is written back to the node's attributes so that a reader with no
// connection, an export, or a published page still has the project.
//
// Without a document — an export, a published page, a reader's own copy —
// there is nothing shared to watch, and the attributes are the project.

export interface LiveCodeProject {
  /** Every file, in order. */
  paths: string[];
  /** What each one holds right now. */
  texts: Record<string, string>;
  /** Pictures and the like: a path and where the frame loads them from. */
  assets: LiveCodeAsset[];
  /** The shared text for one file, when there is a document to share. */
  sharedText: (path: string) => Y.Text | null;
  /** Writing a file when there is not. */
  write: (path: string, text: string) => void;
  add: (path: string, text?: string) => string;
  rename: (from: string, to: string) => void;
  renameDir: (from: string, to: string) => void;
  remove: (path: string) => void;
  removeDir: (folder: string) => void;
  /** True while the files are shared — so edits merge, and cursors show. */
  live: boolean;
}

interface Options {
  blockId: string;
  canEdit: boolean;
  /** The project as the node holds it, for when there is no document. */
  saved: Record<string, string>;
  assets: LiveCodeAsset[];
  /** The three files a block used to be. */
  legacy: { html: string; css: string; js: string };
  /** Keeps the node's copy in step, so readers and exports have it. */
  onSave: (texts: Record<string, string>) => void;
}

/** How long after the last keystroke the node's own copy is written. */
const SAVE_DELAY = 800;

export function useLiveCodeProject({
  blockId,
  canEdit,
  saved,
  assets,
  legacy,
  onSave,
}: Options): LiveCodeProject {
  const provider = useCollabProvider();
  const ydoc = provider?.document ?? null;

  const files = useMemo(
    () => (ydoc && blockId ? projectFiles(ydoc, blockId) : null),
    [ydoc, blockId],
  );

  // The three attributes a block used to be, made into files — once, by
  // whoever opens it first.
  const seeded = useRef(false);
  useEffect(() => {
    if (!files || !canEdit) return;
    const had = Object.keys(saved).length > 0;
    if (had) {
      // The node already carries a project: put back anything the document
      // has not seen (a block pasted in, an export opened again).
      if (files.size === 0)
        files.doc?.transact(() => {
          for (const [path, text] of Object.entries(saved))
            fileText(files, path).insert(0, text);
        });
      seeded.current = true;
      return;
    }
    seeded.current = seedFiles(files, legacy, seeded.current) || seeded.current;
    // legacy and saved are read once, when the block arrives: later
    // changes to them come from this hook's own writing back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, canEdit]);

  // What the shared files hold, watched. Only ever written by the
  // observer below: with no document there is nothing to watch, and the
  // node's own copy is the project — read straight from the attributes
  // rather than copied into state, which would mean an effect that
  // depends on them and so runs on every keystroke anyone types.
  const [watched, setWatched] = useState<Record<string, string>>({});
  const texts = files ? watched : saved;

  useEffect(() => {
    if (!files) return;
    const read = () => setWatched(readFiles(files));
    read();
    files.observeDeep(read);
    return () => files.unobserveDeep(read);
  }, [files]);

  // The node's own copy, written well after the typing has stopped: it is
  // a document edit, and one per keystroke would be a version of the page
  // per keystroke.
  const save = useRef(onSave);
  save.current = onSave;
  // The node's copy as it stands, for a page with no document to share.
  const savedRef = useRef(saved);
  savedRef.current = saved;
  useEffect(() => {
    if (!files || !canEdit) return;
    const id = setTimeout(() => save.current(readFiles(files)), SAVE_DELAY);
    return () => clearTimeout(id);
  }, [files, canEdit, watched]);

  const paths = useMemo(
    () => (files ? filePaths(files) : Object.keys(texts).sort()),
    [files, texts],
  );

  // Writing a file without a document: the node's own copy is the one
  // place it can go, so it goes there at once.

  const sharedText = useCallback(
    (path: string) => (files ? fileText(files, path) : null),
    [files],
  );

  const write = useCallback(
    (path: string, text: string) => {
      if (files) return;
      save.current({ ...savedRef.current, [path]: text });
    },
    [files],
  );

  const act = {
    add: useCallback(
      (path: string, text = "") => {
        if (files) return addFile(files, path, text);
        const held = savedRef.current;
        const named = path in held ? `${path}-2` : path;
        save.current({ ...held, [named]: text });
        return named;
      },
      [files],
    ),
    rename: useCallback(
      (from: string, to: string) => {
        if (files) renameFile(files, from, to);
      },
      [files],
    ),
    renameDir: useCallback(
      (from: string, to: string) => {
        if (files) renameFolder(files, from, to);
      },
      [files],
    ),
    remove: useCallback(
      (path: string) => {
        if (files) return deleteFile(files, path);
        const next = { ...savedRef.current };
        delete next[path];
        save.current(next);
      },
      [files],
    ),
    removeDir: useCallback(
      (folder: string) => {
        if (files) deleteFolder(files, folder);
      },
      [files],
    ),
  };

  return {
    paths,
    texts,
    assets,
    sharedText,
    write,
    live: !!files,
    ...act,
  };
}
