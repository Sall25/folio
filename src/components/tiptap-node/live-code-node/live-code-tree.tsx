import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createIcon, Pencil, Plus, Trash2 } from "src/components/icons";
import {
  canMoveInto,
  kindOf,
  movedInto,
  nameOf,
  treeRows,
} from "./live-code-paths";
import { FileIcon } from "./live-code-icons";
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

/** What a row being dragged carries. Ours alone: a picture dragged in
 *  from the desktop is a file to upload, which the block handles. */
const MOVING = "application/x-folio-live-code";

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
  // What is being dragged, and the folder it is over. Held here rather
  // than read from the drag: a dragover is not allowed to look at what it
  // carries, and the answer decides whether the drop is even offered.
  const [moving, setMoving] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const rows = treeRows(paths);
  const coming = uploads ?? [];

  // A folder is what the paths say it is, so a new one comes into being
  // with the first file named into it: "styles/main.css" typed here makes
  // the folder as well as the file. The placeholder says so, because
  // nothing else would.
  /** A row dropped on a folder, or on the list itself. */
  const drop = (folder: string) => {
    const from = moving;
    setMoving(null);
    setOver(null);
    if (!from || !canMoveInto(from, folder)) return;
    const to = movedInto(from, folder);
    // A folder carries what is under it; a file is simply renamed.
    if (paths.includes(from)) onRename(from, to);
    else onRenameFolder(from, to);
  };

  const canTake = (folder: string) => !!moving && canMoveInto(moving, folder);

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

      {/* The list itself is the project's own folder: a row dropped on the
          space below the files comes back up to the top. */}
      <div
        className="live-code-tree__rows"
        data-over={canTake("") && over === "" ? "" : undefined}
        onDragOver={(e) => {
          if (!canTake("")) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setOver("");
        }}
        onDrop={(e) => {
          if (!canTake("")) return;
          e.preventDefault();
          drop("");
        }}>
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
              data-moving={moving === row.path ? "" : undefined}
              data-over={
                row.kind === "folder" && over === row.path && canTake(row.path)
                  ? ""
                  : undefined
              }
              style={{ paddingLeft: 6 + row.depth * 12 }}
              draggable={canEdit || undefined}
              onDragStart={(e) => {
                if (!canEdit) return;
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData(MOVING, row.path);
                setMoving(row.path);
              }}
              onDragEnd={() => {
                setMoving(null);
                setOver(null);
              }}
              onDragOver={(e) => {
                if (row.kind !== "folder" || !canTake(row.path)) return;
                // Before the list below gets it: the folder is the
                // nearer answer.
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = "move";
                setOver(row.path);
              }}
              onDrop={(e) => {
                if (row.kind !== "folder" || !canTake(row.path)) return;
                e.preventDefault();
                e.stopPropagation();
                drop(row.path);
              }}
            >
              <button
                type="button"
                className="live-code-tree__name"
                onClick={() => row.kind === "file" && onOpen(row.path)}
                title={row.path}
              >
                {row.kind === "folder" ? (
                  <FolderIcon size={14} className="live-code-tree__folder" />
                ) : (
                  <FileIcon path={row.path} />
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
              <FileIcon path={up.path} />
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
