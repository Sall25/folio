import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import {
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
} from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { MediaUploadCard } from "src/components/tiptap-node/media-upload-card";
import { MediaSaveButton } from "src/components/tiptap-ui/media-save-button";
import { autoSaveMedia, useMediaSrc } from "src/lib/media-cache";
import { downloadFile } from "src/components/tiptap-node/file-node/utils";
import type { PdfOptions } from "./pdf-node";
import {
  PDF_DEFAULT_HEIGHT,
  PDF_MAX_HEIGHT,
  PDF_MIN_HEIGHT,
  type PdfAttrs,
} from "./types";
import "./pdf-node-view.scss";

// pdfjs-dist is big: the reader loads only when a PDF block shows a file.
const PdfViewer = lazy(() => import("./pdf-viewer"));

const FORMATS = "PDF";

function checkPdfLink(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return /\.pdf$/i.test(u.pathname)
      ? "PDF file"
      : "Link: we'll try to show it";
  } catch {
    return null;
  }
}

function nameFromUrl(url: string): string {
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).pop();
    return last ? decodeURIComponent(last) : "document.pdf";
  } catch {
    return "document.pdf";
  }
}

function PdfBlock({
  src,
  fileName,
  height,
  editable,
  onResize,
  onReplace,
}: {
  src: string;
  fileName: string | null;
  height: number;
  editable: boolean;
  onResize: (height: number) => void;
  onReplace: () => void;
}) {
  const shown = useMediaSrc(src);
  useEffect(() => autoSaveMedia(src, "other"), [src]);
  const [pages, setPages] = useState({ page: 1, total: 0 });
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const dragRef = useRef<{ startY: number; startH: number } | null>(null);
  const name = fileName || nameFromUrl(src);

  const clamp = (h: number) =>
    Math.max(PDF_MIN_HEIGHT, Math.min(PDF_MAX_HEIGHT, Math.round(h)));

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startH: height };
    setDragHeight(height);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setDragHeight(clamp(d.startH + e.clientY - d.startY));
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const next = clamp(d.startH + e.clientY - d.startY);
    setDragHeight(null);
    if (next !== height) onResize(next);
  };

  const current = dragHeight ?? height;

  return (
    <div className="pdf-block" data-resizing={dragHeight !== null || undefined}>
      <div className="pdf-toolbar" contentEditable={false}>
        <span className="pdf-toolbar__name" title={name}>
          <FileText size={14} />
          <span>{name}</span>
        </span>
        <span className="pdf-toolbar__spacer" />
        <Button
          type="button"
          variant="ghost"
          tooltip="Open in a new tab"
          showTooltip
          aria-label="Open in a new tab"
          onClick={() => window.open(shown, "_blank", "noopener,noreferrer")}
        >
          <ExternalLink className="tiptap-button-icon" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          tooltip="Download"
          showTooltip
          aria-label="Download"
          onClick={() => void downloadFile(shown, name).catch(() => {})}
        >
          <Download className="tiptap-button-icon" />
        </Button>
        <MediaSaveButton url={src} />
        {editable && (
          <Button
            type="button"
            variant="ghost"
            tooltip="Replace"
            showTooltip
            aria-label="Replace"
            onClick={onReplace}
          >
            <RefreshCw className="tiptap-button-icon" />
          </Button>
        )}
      </div>

      <Suspense
        fallback={<div className="pdf-scroll" style={{ height: current }} />}
      >
        <PdfViewer
          key={shown}
          url={shown}
          height={current}
          onPages={setPages}
        />
      </Suspense>

      {pages.total > 0 && (
        <div className="pdf-pager" aria-live="off">
          {pages.page} / {pages.total}
        </div>
      )}

      {editable && (
        <div
          className="pdf-resize"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className="pdf-resize__grip" />
        </div>
      )}
    </div>
  );
}

export function PdfNodeView({
  node,
  updateAttributes,
  extension,
  editor,
  selected,
  getPos,
}: NodeViewProps) {
  const attrs = node.attrs as PdfAttrs;
  const editable = editor.isEditable;
  const options = extension.options as PdfOptions;

  const handleDone = useCallback(
    ({ src, fileName }: { src: string; fileName?: string | null }) =>
      updateAttributes({ src, fileName: fileName ?? null }),
    [updateAttributes],
  );

  return (
    <NodeViewWrapper>
      <div className="pdf-root" contentEditable={false}>
        {attrs.src ? (
          <PdfBlock
            src={attrs.src}
            fileName={attrs.fileName}
            height={attrs.height || PDF_DEFAULT_HEIGHT}
            editable={editable}
            onResize={(height) => updateAttributes({ height })}
            onReplace={() => updateAttributes({ src: null, fileName: null })}
          />
        ) : editable ? (
          <MediaUploadCard
            options={options}
            noun="PDF"
            icon={FileText}
            mimePrefix="application/pdf"
            formats={FORMATS}
            alternative="paste a link to it"
            linkLabel="PDF link"
            linkPlaceholder="https://example.com/document.pdf"
            linkHint="A link to a PDF file"
            linkInvalid="Paste a full web link, starting with https://"
            checkLink={checkPdfLink}
            onDone={handleDone}
            barLabel="Add a PDF"
            autoOpen={(() => {
              // Just added (selected, or the cursor is on it): open at once.
              // A page that merely loads with an empty block shows the bar.
              if (selected) return true;
              const pos = getPos();
              if (typeof pos !== "number" || !editor.isFocused) return false;
              const { from, to } = editor.state.selection;
              return from <= pos + node.nodeSize && to >= pos;
            })()}
          />
        ) : null}

        {attrs.src && (editable || attrs.caption) && (
          <input
            className="pdf-caption"
            placeholder="Add a caption..."
            value={attrs.caption}
            readOnly={!editable}
            onChange={(e) => updateAttributes({ caption: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
          />
        )}
      </div>
    </NodeViewWrapper>
  );
}
