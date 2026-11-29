import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import {
  Copy,
  createIcon,
  Maximize2,
  Monitor,
  Play,
  RotateCcw,
} from "src/components/icons";
import { useCollabProvider } from "src/features/editor/context/collab-provider-context";
import { LiveCodeStage } from "./live-code-stage";
import type { LiveCodeAttrs, LiveCodeLayout } from "./live-code-node";
import { useLiveCodeSizing } from "./use-live-code-sizing";
import { LiveCodeEditor, type LiveCodeLanguage } from "./live-code-editor";
import {
  liveCodeProjectDocument,
  type ProjectFiles,
} from "./live-code-document";
import { folderOf, kindOf, nameOf, resolvePath } from "./live-code-paths";
import { LiveCodeTree } from "./live-code-tree";
import { useLiveCodeProject } from "./use-live-code-project";
import { dropCopy, loadCopy, saveCopy, type LiveCodeCopy } from "./live-code-copy";
import "./live-code-node.scss";

// A live code block: a project of files, the page it makes running beside
// it, and a console under that.
//
// While a page is open the files are shared types in its own document, so
// two people editing one file merge character by character
// (live-code-files.ts). The node keeps a copy of them — written well after
// the typing stops — for readers, for exports, and for a block pasted
// somewhere the document cannot reach.

/** How long after the last change the result re-runs. */
const RUN_DELAY = 350;

/** The material name Folio draws from (src/components/icons). */
const FilesIcon = createIcon("LiveCodeFiles", "folder");

interface ConsoleLine {
  level: string;
  text: string;
}

const newChannel = () => Math.random().toString(36).slice(2);

/** Which of CodeMirror's languages a file is written in. */
function languageOf(path: string): LiveCodeLanguage {
  const kind = kindOf(path);
  if (kind === "css") return "css";
  if (kind === "html") return "html";
  return "js";
}

export function LiveCodeView({ node, updateAttributes, editor }: NodeViewProps) {
  const { t } = useTranslation();
  const a = node.attrs as LiveCodeAttrs;
  const canEdit = editor.isEditable;
  const wrapper = useRef<HTMLDivElement>(null);
  const provider = useCollabProvider();

  // A block pasted in without an id gets one: a reader's copy is kept
  // under it, and so are its files in the page's document.
  useEffect(() => {
    if (canEdit && !a.blockId)
      updateAttributes({
        blockId: crypto.randomUUID?.() ?? `lc_${Date.now()}`,
      });
  }, [canEdit, a.blockId, updateAttributes]);

  // ── The project ───────────────────────────────────────────────────────
  const onSave = useCallback(
    (files: Record<string, string>) => updateAttributes({ files }),
    [updateAttributes],
  );

  const project = useLiveCodeProject({
    blockId: a.blockId,
    canEdit,
    saved: a.files ?? {},
    assets: a.assets ?? [],
    legacy: { html: a.html, css: a.css, js: a.js },
    onSave,
  });

  const entry = a.entry || "index.html";

  // ── Which files are open ──────────────────────────────────────────────
  const [opened, setOpened] = useState<string[]>([]);
  const [wanted, setWanted] = useState<string | null>(null);

  // What is on show: what was asked for while it is still there, else the
  // page the project runs, else whatever there is.
  const active =
    (wanted && project.paths.includes(wanted) && wanted) ||
    (project.paths.includes(entry) ? entry : project.paths[0]) ||
    "";

  const tabs = useMemo(() => {
    const live = opened.filter((p) => project.paths.includes(p));
    return !active || live.includes(active) ? live : [...live, active];
  }, [opened, project.paths, active]);

  const openFile = useCallback((path: string) => {
    setWanted(path);
    setOpened((held) => (held.includes(path) ? held : [...held, path]));
  }, []);

  const closeFile = useCallback(
    (path: string) => {
      setOpened((held) => held.filter((p) => p !== path));
      if (wanted === path) setWanted(null);
    },
    [wanted],
  );

  // ── Readers: "Try it myself" ──────────────────────────────────────────
  const [copy, setCopy] = useState<LiveCodeCopy | null>(null);
  const trying = !canEdit && copy != null;
  const texts = trying ? copy : project.texts;

  const onEdit = useCallback(
    (path: string, value: string) => {
      if (trying) {
        const next = { ...copy, [path]: value };
        setCopy(next);
        if (a.blockId) saveCopy(a.blockId, next);
        return;
      }
      if (!canEdit) return;
      // With the files shared, the editor writes into them itself. This is
      // for a page with no document to share: an export, a published page,
      // a block being read offline.
      project.write(path, value);
    },
    [trying, copy, a.blockId, canEdit, project],
  );

  // Readers see when the code is changing under them.
  const [typing, setTyping] = useState(false);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (canEdit) return;
    // In a callback, not the effect body: one render per change, after it.
    const on = setTimeout(() => setTyping(true), 0);
    const off = setTimeout(() => setTyping(false), 2000);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [texts, canEdit]);

  // ── The result ────────────────────────────────────────────────────────
  const [channel] = useState(newChannel);
  const frame = useRef<HTMLIFrameElement>(null);
  const [viewport, setViewport] = useState<"desktop" | "phone">("desktop");
  const [logs, setLogs] = useState<ConsoleLine[]>([]);

  const files: ProjectFiles = useMemo(() => {
    const map: ProjectFiles = new Map();
    for (const [path, text] of Object.entries(texts)) map.set(path, { text });
    for (const asset of project.assets) map.set(asset.path, { url: asset.url });
    return map;
  }, [texts, project.assets]);

  const [srcDoc, setSrcDoc] = useState("");
  useEffect(() => {
    const id = setTimeout(() => {
      setLogs([]);
      setSrcDoc(liveCodeProjectDocument(files, entry, channel, resolvePath));
    }, RUN_DELAY);
    return () => clearTimeout(id);
  }, [files, entry, channel]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const d = e.data as {
        source?: string;
        channel?: string;
        level?: string;
        text?: string;
      };
      if (
        e.source !== frame.current?.contentWindow ||
        d?.source !== "folio-live-code" ||
        d.channel !== channel
      )
        return;
      setLogs((l) => [
        ...l.slice(-49),
        { level: d.level ?? "log", text: String(d.text ?? "") },
      ]);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [channel]);

  const hasJs = useMemo(
    () =>
      Object.entries(texts).some(
        ([path, text]) => kindOf(path) === "js" && text.trim(),
      ),
    [texts],
  );

  // ── Where it is, and how big ──────────────────────────────────────────
  const [staged, setStaged] = useState(false);
  const layout: LiveCodeLayout = a.layout ?? "code";
  const setLayout = (l: LiveCodeLayout) => canEdit && updateAttributes({ layout: l });
  const panes: LiveCodeLayout[] = staged
    ? ["code", "split", "stacked", "result"]
    : ["code", "result"];
  const showing: LiveCodeLayout = !staged && layout !== "result" ? "code" : layout;
  const showCode = showing !== "result";
  const showResult = showing !== "code";
  const [showTree, setShowTree] = useState(true);

  const sizing = useLiveCodeSizing({
    canEdit,
    staged,
    height: a.height,
    codeSize: a.codeSize,
    onCommit: updateAttributes,
  });

  const [copied, setCopied] = useState(false);
  const copyFile = () => {
    void navigator.clipboard
      .writeText(texts[active] ?? "")
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      })
      .catch(() => {});
  };

  const asset = project.assets.find((x) => x.path === active);

  const block = (
    <div
      className="live-code"
      data-layout={showing}
      data-staged={staged || undefined}
      data-sizing={sizing.dragging || undefined}
      style={{
        ...sizing.style,
        ["--lc-code" as string]: `${sizing.share}%`,
      }}
    >
      <div className="live-code__bar">
        {/* Where you are: the open file, with its folder behind it. */}
        {active && (
          <span className="live-code__crumb">
            <span
              className={`live-code-tree__dot live-code-tree__dot--${kindOf(active)}`}
              aria-hidden
            />
            {folderOf(active) && (
              <>
                <span>{folderOf(active)}</span>
                <span className="live-code__crumb-sep" aria-hidden>
                  /
                </span>
              </>
            )}
            <b>{nameOf(active)}</b>
          </span>
        )}

        <span className="live-code__spacer" />

        {!canEdit && typing && !trying && (
          <span className="live-code__live">
            <span className="live-code__dot" aria-hidden />
            {t("liveCode.typing")}
          </span>
        )}
        {trying && <span className="live-code__badge">{t("liveCode.yourCopy")}</span>}

        {canEdit && staged && (
          <div
            className="live-code__layouts"
            role="group"
            aria-label={t("liveCode.layout")}
          >
            {panes.map((l) => (
              <button
                key={l}
                type="button"
                data-on={showing === l || undefined}
                aria-pressed={showing === l}
                onClick={() => setLayout(l)}
              >
                {t(`liveCode.layouts.${l}`)}
              </button>
            ))}
          </div>
        )}

        {showCode && (
          <button
            type="button"
            className="live-code__pane-btn"
            data-on={showTree || undefined}
            aria-pressed={showTree}
            onClick={() => setShowTree((on) => !on)}
            title={t("liveCode.files")}
          >
            <FilesIcon size={13} aria-hidden />
            {t("liveCode.files")}
          </button>
        )}

        {/* In the page: the code, or what it makes. One button, because a
            block sits in a column and two panes there are two cramped
            things instead of one readable one. */}
        {!staged && (
          <button
            type="button"
            className="live-code__pane-btn"
            data-on={showing === "result" || undefined}
            onClick={() => setLayout(showing === "result" ? "code" : "result")}
            title={t("liveCode.showResult")}
          >
            <Play size={12} aria-hidden />
            {showing === "result" ? t("liveCode.showCode") : t("liveCode.showResult")}
          </button>
        )}

        <button
          type="button"
          className="live-code__icon"
          aria-label={t("liveCode.present")}
          title={t("liveCode.present")}
          onClick={() => setStaged((on) => !on)}
        >
          <Maximize2 size={14} />
        </button>
      </div>

      <div className="live-code__body">
        {showCode && showTree && (
          <LiveCodeTree
            paths={project.paths}
            open={active}
            entry={entry}
            canEdit={canEdit}
            onOpen={openFile}
            onAdd={() => openFile(project.add("file.css"))}
            onRename={(from, to) => {
              project.rename(from, to);
              if (wanted === from) setWanted(null);
              if (entry === from && canEdit) updateAttributes({ entry: to });
            }}
            onRemove={(path) => {
              project.remove(path);
              closeFile(path);
            }}
            onRenameFolder={project.renameDir}
            onRemoveFolder={project.removeDir}
            onSetEntry={(path) => canEdit && updateAttributes({ entry: path })}
          />
        )}

        {showCode && (
          <div className="live-code__code">
            <div className="live-code__tabs" role="tablist">
              {tabs.map((path) => (
                <span
                  key={path}
                  className="live-code__tab"
                  data-on={path === active || undefined}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={path === active}
                    onClick={() => openFile(path)}
                  >
                    {nameOf(path)}
                  </button>
                  <button
                    type="button"
                    className="live-code__tab-close"
                    aria-label={t("liveCode.closeFile")}
                    onClick={() => closeFile(path)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>

            {asset ? (
              <div className="live-code__asset">
                <img src={asset.url} alt="" />
                <span>{asset.path}</span>
              </div>
            ) : active ? (
              <LiveCodeEditor
                key={`${a.blockId}:${active}:${trying ? "mine" : "ours"}`}
                language={languageOf(active)}
                value={texts[active] ?? ""}
                readOnly={!canEdit && !trying}
                onChange={(v) => onEdit(active, v)}
                label={active}
                // Shared — unless this is the reader's own copy of it.
                text={!trying && project.live ? project.sharedText(active) : null}
                awareness={provider?.awareness ?? null}
                cursorKey={`${a.blockId}:${active}`}
              />
            ) : (
              <p className="live-code__empty">{t("liveCode.noFiles")}</p>
            )}
          </div>
        )}

        {showCode && showResult && canEdit && (
          <span
            className="live-code__divider"
            role="separator"
            aria-label={t("liveCode.resize")}
            {...sizing.widerHandlers}
          />
        )}

        {showResult && (
          <div className="live-code__result">
            <div className="live-code__result-bar">
              <span>{entry}</span>
              <span className="live-code__viewports">
                <button
                  type="button"
                  data-on={viewport === "desktop" || undefined}
                  onClick={() => setViewport("desktop")}
                >
                  <Monitor size={12} aria-hidden />
                  {t("liveCode.desktop")}
                </button>
                <button
                  type="button"
                  data-on={viewport === "phone" || undefined}
                  onClick={() => setViewport("phone")}
                >
                  375 px
                </button>
              </span>
            </div>
            <div className="live-code__frame-box" data-viewport={viewport}>
              <iframe
                ref={frame}
                className="live-code__frame"
                title={t("liveCode.result")}
                // Scripts run, nothing else: no access to Folio (no same
                // origin), no forms, no popups, no navigation of the page.
                sandbox="allow-scripts"
                srcDoc={srcDoc}
              />
            </div>
            {(hasJs || logs.length > 0) && (
              <div className="live-code__console" aria-live="polite">
                {logs.length === 0 ? (
                  <span className="live-code__muted">{t("liveCode.noConsole")}</span>
                ) : (
                  logs.map((l, i) => (
                    <div key={i} className="live-code__log" data-level={l.level}>
                      {l.text}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {canEdit && !staged && (
        <span
          className="live-code__grow"
          role="separator"
          aria-label={t("liveCode.resizeHeight")}
          title={t("liveCode.resizeHeight")}
          {...sizing.tallerHandlers}
        />
      )}

      {!canEdit && (
        <div className="live-code__reader">
          {trying ? (
            <button
              type="button"
              className="live-code__secondary"
              onClick={() => {
                setCopy(null);
                if (a.blockId) dropCopy(a.blockId);
              }}
            >
              <RotateCcw size={14} aria-hidden />
              {t("liveCode.discard")}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="live-code__primary"
                onClick={() => {
                  const mine =
                    (a.blockId && loadCopy(a.blockId)) || { ...project.texts };
                  setCopy(mine);
                  if (a.blockId) saveCopy(a.blockId, mine);
                }}
              >
                {t("liveCode.tryIt")}
              </button>
              <button type="button" className="live-code__secondary" onClick={copyFile}>
                <Copy size={14} aria-hidden />
                {copied ? t("liveCode.copied") : t("liveCode.copy")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <NodeViewWrapper
      ref={wrapper}
      className="live-code-host"
      data-staged={staged || undefined}
      contentEditable={false}
    >
      {staged ? (
        // Something to hold the block's place in the page while it is open
        // over it, so the page does not jump when it comes back.
        <button
          type="button"
          className="live-code__held"
          style={{ height: a.height }}
          onClick={() => setStaged(false)}
        >
          <Maximize2 size={14} aria-hidden />
          {t("liveCode.onStage")}
        </button>
      ) : (
        block
      )}

      <LiveCodeStage open={staged} onClose={() => setStaged(false)}>
        {block}
      </LiveCodeStage>
    </NodeViewWrapper>
  );
}
