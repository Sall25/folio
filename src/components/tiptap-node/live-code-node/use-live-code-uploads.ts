import { useCallback, useRef, useState } from "react";
import type { DragEvent, ClipboardEvent } from "react";
import { uploadFile } from "src/api/uploads";
import { assetPath, isPicture, withAsset } from "./live-code-assets";
import type { LiveCodeAsset } from "./live-code-files";

// Pictures arriving: dropped on the block, pasted into it, or picked from
// a button in the file list.
//
// They are uploaded like anything else in Folio and the block keeps the
// path and the URL, so a lesson full of screenshots costs the page's
// document nothing and a reader with no connection still gets the text.
//
// The upload is shown in the file list while it runs, under the name the
// picture will have, so that somebody who has just dropped three of them
// can see which one is slow and can start typing the `src` before it has
// arrived.

export interface LiveCodeUpload {
  /** The path the picture will have when it lands. */
  path: string;
  /** 0–100. */
  progress: number;
  /** Set instead when it did not land. */
  error?: string;
}

interface Options {
  assets: LiveCodeAsset[];
  canEdit: boolean;
  /** The names already spoken for: the project's files and its pictures. */
  taken: string[];
  onAssets: (next: LiveCodeAsset[]) => void;
}

export interface LiveCodeUploads {
  uploads: LiveCodeUpload[];
  /** Takes whatever is a picture and leaves the rest. */
  take: (files: Iterable<File>, folder?: string) => void;
  /** Forgets one that failed. */
  dismiss: (path: string) => void;
  /** True while something is being dragged over the block. */
  dropping: boolean;
  onDragOver: (event: DragEvent) => void;
  onDragLeave: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
  onPaste: (event: ClipboardEvent) => void;
}

/** Whether a drag is carrying files at all (rather than text, or a block). */
function carriesFiles(event: DragEvent): boolean {
  return [...(event.dataTransfer?.types ?? [])].includes("Files");
}

export function useLiveCodeUploads({
  assets,
  canEdit,
  taken,
  onAssets,
}: Options): LiveCodeUploads {
  const [uploads, setUploads] = useState<LiveCodeUpload[]>([]);
  const [dropping, setDropping] = useState(false);

  // The list as it stands while pictures are arriving: two of them
  // finishing between renders would otherwise each add themselves to the
  // list as it was before the other, and the first would be lost. While
  // nothing is in flight the node's own attributes are the truth, so it
  // is seeded from them and only written here — never during a render.
  const held = useRef(assets);
  const flying = useRef(0);

  const take = useCallback(
    (files: Iterable<File>, folder?: string) => {
      if (!canEdit) return;
      const pictures = [...files].filter(isPicture);
      if (!pictures.length) return;

      if (flying.current === 0) held.current = assets;
      const spoken = new Set([...taken, ...held.current.map((a) => a.path)]);

      for (const file of pictures) {
        const path = assetPath(file.name, spoken, folder);
        spoken.add(path);
        flying.current += 1;
        setUploads((all) => [...all, { path, progress: 0 }]);

        uploadFile(file, "content", {
          onProgress: ({ progress }) =>
            setUploads((all) =>
              all.map((u) => (u.path === path ? { ...u, progress } : u)),
            ),
        })
          .then((url) => {
            held.current = withAsset(held.current, { path, url });
            onAssets(held.current);
            setUploads((all) => all.filter((u) => u.path !== path));
          })
          .catch((error: unknown) => {
            const said = error instanceof Error ? error.message : String(error);
            setUploads((all) =>
              all.map((u) => (u.path === path ? { ...u, error: said } : u)),
            );
          })
          .finally(() => {
            flying.current -= 1;
          });
      }
    },
    [assets, canEdit, onAssets, taken],
  );

  const dismiss = useCallback((path: string) => {
    setUploads((all) => all.filter((u) => u.path !== path));
  }, []);

  const onDragOver = useCallback(
    (event: DragEvent) => {
      if (!canEdit || !carriesFiles(event)) return;
      // Ours, not the editor's: a picture dropped on a code block is a
      // file of the project, not an image in the page behind it.
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      setDropping(true);
    },
    [canEdit],
  );

  const onDragLeave = useCallback((event: DragEvent) => {
    // Only when the pointer has left the block itself, not when it has
    // crossed from the file list onto the editor inside it.
    const to = event.relatedTarget as Node | null;
    if (to && event.currentTarget.contains(to)) return;
    setDropping(false);
  }, []);

  const onDrop = useCallback(
    (event: DragEvent) => {
      if (!canEdit || !carriesFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setDropping(false);
      take(event.dataTransfer?.files ?? []);
    },
    [canEdit, take],
  );

  const onPaste = useCallback(
    (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (!canEdit || !files.some(isPicture)) return;
      // A screenshot pasted into the editor would otherwise go in as the
      // name of nothing at all.
      event.preventDefault();
      event.stopPropagation();
      take(files);
    },
    [canEdit, take],
  );

  return {
    uploads,
    take,
    dismiss,
    dropping,
    onDragOver,
    onDragLeave,
    onDrop,
    onPaste,
  };
}
