import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createIcon, Pencil, Plus, Trash2 } from "src/components/icons";
import { kindOf, nameOf, treeRows, type FileKind } from "./live-code-paths";
import type { LiveCodeUpload } from "./use-live-code-uploads";

// The project's files, down the side of the block.
//
// A folder is not a thing here: it is what the paths say it is, so a file
// is moved by being renamed into another one ("main.css" →
// "styles/main.css") and a folder empties itself out of the list when its
// last file leaves. That keeps the whole tree one flat list of names,
// which is also how the frame's own references read.

/** The material names Folio draws from (src/components/icons). */
const FolderIcon = createIcon("LiveCodeFolder", "folder");
const PlayIcon = createIcon("LiveCodeEntry", "play_arrow");
const ImageIcon = createIcon("LiveCodeImage", "image");

const MARK: Record<FileKind, string> = {
  html: "live-code-tree__dot--html",
  css: "live-code-tree__dot--css",
  js: "live-code-tree__dot--js",
  json: "live-code-tree__dot--json",
  image: "live-code-tree__dot--image",
  other: "live-code-tree__dot--other",
};

export function LiveCodeTree({
  paths,
  open,
  entry,
  canEdit,
  onOpen,
  onAdd,
  onRename,
  onRemove,
  onRenameFolder,
  onRemoveFolder,
  onSetEntry,
  uploads,
  onAddImages,
  onDismissUpload,
}: {
  paths: string[];
  /** The file being looked at. */
  open: string;
  /** The page that runs when the result is shown. */
  entry: string;
  canEdit: boolean;
  onOpen: (path: string) => void;
  /** A name, or a path: "styles/main.css" makes the folder too. */
  onAdd: (path: string) => void;
  onRename: (from: string, to: string) => void;
  onRemove: (path: string) => void;
  onRenameFolder: (from: string, to: string) => void;
  onRemoveFolder: (folder: string) => void;
  onSetEntry: (path: string) => void;
  /** Pictures on their way in, under the name they will have. */
  uploads?: LiveCodeUpload[];
  onAddImages?: (files: FileList) => void;
  onDismissUpload?: (path: string) => void;
}) {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState<string | null>(null);
  // The folder a new file is being named in, or "" for the project's own.
  const [making, setMaking] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const rows = treeRows(paths);
  const coming = uploads ?? [];

  // A folder is what the paths say it is, so a new one comes into being
  // with the first file named into it: "styles/main.css" typed here makes
  // the folder as well as the file. The placeholder says so, because
  // nothing else would.
  const make = (name: string | null, folder: string) => {
    setMaking(null);
    const named = name?.trim();
    if (!named) return;
    onAdd(folder ? `${folder}/${named}` : named);
  };

  return (
    <aside className="live-code-tree" aria-label={t("liveCode.files")}>
      <div className="live-code-tree__head">
        <span>{t("liveCode.files")}</span>
        {canEdit && (
          <span className="live-code-tree__actions live-code-tree__actions--head">
            {onAddImages && (
              <button
                type="button"
                className="live-code-tree__icon"
                onClick={() => picker.current?.click()}
                title={t("liveCode.addImages")}
                aria-label={t("liveCode.addImages")}
              >
                <ImageIcon size={13} />
              </button>
            )}
            <button
              type="button"
              className="live-code-tree__icon"
              onClick={() => setMaking("")}
              title={t("liveCode.newFile")}
              aria-label={t("liveCode.newFile")}
            >
              <Plus size={13} />
            </button>
          </span>
        )}
      </div>

      {onAddImages && (
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onAddImages(e.target.files);
            // The same picture picked twice running is still a change.
            e.target.value = "";
          }}
        />
      )}

      <div className="live-code-tree__rows">
        {rows.map((row) =>
          renaming === row.path ? (
            <Naming
              key={row.path}
              // Its whole path, because renaming is also moving: typing
              // another folder in front of the name is how a file leaves
              // the one it is in.
              name={row.path}
              depth={row.depth}
              onDone={(next) => {
                setRenaming(null);
                if (!next || next === row.path) return;
                if (row.kind === "folder") onRenameFolder(row.path, next);
                else onRename(row.path, next);
              }}
            />
          ) : (
            <div
              key={`${row.kind}:${row.path}`}
              className="live-code-tree__row"
              data-kind={row.kind}
              data-on={row.kind === "file" && row.path === open ? "" : undefined}
              style={{ paddingLeft: 6 + row.depth * 12 }}
            >
              <button
                type="button"
                className="live-code-tree__name"
                onClick={() => row.kind === "file" && onOpen(row.path)}
                title={row.path}
              >
                {row.kind === "folder" ? (
                  <FolderIcon size={13} className="live-code-tree__folder" />
                ) : (
                  <span
                    className={`live-code-tree__dot ${MARK[kindOf(row.path)]}`}
                    aria-hidden
                  />
                )}
                <span className="live-code-tree__label">{row.name}</span>
                {row.path === entry && row.kind === "file" && (
                  <span
                    className="live-code-tree__entry"
                    title={t("liveCode.entryHint")}
                  >
                    {t("liveCode.entry")}
                  </span>
                )}
              </button>

              {canEdit && (
                <span className="live-code-tree__actions">
                  {row.kind === "folder" && (
                    <button
                      type="button"
                      className="live-code-tree__icon"
                      onClick={() => setMaking(row.path)}
                      title={t("liveCode.newFileIn")}
                      aria-label={t("liveCode.newFileIn")}
                    >
                      <Plus size={12} />
                    </button>
                  )}
                  {row.kind === "file" &&
                    row.path !== entry &&
                    kindOf(row.path) === "html" && (
                      <button
                        type="button"
                        className="live-code-tree__icon"
                        onClick={() => onSetEntry(row.path)}
                        title={t("liveCode.makeEntry")}
                        aria-label={t("liveCode.makeEntry")}
                      >
                        <PlayIcon size={12} />
                      </button>
                    )}
                  <button
                    type="button"
                    className="live-code-tree__icon"
                    onClick={() => setRenaming(row.path)}
                    title={t("liveCode.rename")}
                    aria-label={t("liveCode.rename")}
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    className="live-code-tree__icon"
                    onClick={() =>
                      row.kind === "folder"
                        ? onRemoveFolder(row.path)
                        : onRemove(row.path)
                    }
                    title={t("liveCode.delete")}
                    aria-label={t("liveCode.delete")}
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              )}
            </div>
          ),
        )}

        {/* Being named. A path with a slash in it makes its folder. */}
        {making !== null && (
          <Naming
            key={`new:${making}`}
            name=""
            placeholder={
              making
                ? t("liveCode.namePlaceholderIn")
                : t("liveCode.namePlaceholder")
            }
            depth={making ? making.split("/").length : 0}
            onDone={(next) => make(next, making)}
          />
        )}

        {/* On their way in: the name they will have, and how far along. */}
        {coming.map((up) => (
          <div
            key={`up:${up.path}`}
            className="live-code-tree__row live-code-tree__row--coming"
            data-failed={up.error ? "" : undefined}
            title={up.error ?? up.path}
          >
            <span className="live-code-tree__name" aria-hidden={false}>
              <span
                className={`live-code-tree__dot ${MARK[kindOf(up.path)]}`}
                aria-hidden
              />
              <span className="live-code-tree__label">{nameOf(up.path)}</span>
              <span className="live-code-tree__state">
                {up.error ? t("liveCode.uploadFailed") : `${up.progress}%`}
              </span>
            </span>
            {up.error && onDismissUpload && (
              <span className="live-code-tree__actions">
                <button
                  type="button"
                  className="live-code-tree__icon"
                  onClick={() => onDismissUpload(up.path)}
                  title={t("liveCode.delete")}
                  aria-label={t("liveCode.delete")}
                >
                  <Trash2 size={12} />
                </button>
              </span>
            )}
            {!up.error && (
              <span
                className="live-code-tree__bar"
                style={{ width: `${up.progress}%` }}
                aria-hidden
              />
            )}
          </div>
        ))}

        {paths.length === 0 && coming.length === 0 && making === null && (
          <p className="live-code-tree__empty">
            {t("liveCode.noFiles")}
            {canEdit && (
              <button
                type="button"
                className="live-code-tree__start"
                onClick={() => setMaking("")}
              >
                {t("liveCode.newFile")}
              </button>
            )}
          </p>
        )}
      </div>
    </aside>
  );
}

/** The name being typed, in the row's own place. */
function Naming({
  name,
  depth,
  placeholder,
  onDone,
}: {
  name: string;
  depth: number;
  placeholder?: string;
  onDone: (next: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [held, setHeld] = useState(name);

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus();
    // The part worth typing over: the name without its folder and
    // without its extension, so a path can be edited in place.
    const slash = name.lastIndexOf("/");
    const dot = name.lastIndexOf(".");
    el.setSelectionRange(slash + 1, dot > slash ? dot : name.length);
  }, [name]);

  return (
    <div
      className="live-code-tree__row live-code-tree__row--naming"
      style={{ paddingLeft: 6 + depth * 12 }}
    >
      <input
        ref={input}
        className="live-code-tree__input"
        value={held}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => setHeld(e.target.value)}
        onBlur={() => onDone(held.trim())}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") onDone(held.trim());
          if (e.key === "Escape") onDone(null);
        }}
      />
    </div>
  );
}
