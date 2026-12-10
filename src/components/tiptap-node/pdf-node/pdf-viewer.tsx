import { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { AlertCircle, Loader2 } from "src/components/icons";

// The inline PDF reader: every page, one under the other, in a box that
// scrolls. Pages are drawn when they come near the viewport and dropped from
// view work when they leave it, so a long PDF stays light. Loaded on demand
// (pdf-viewer is lazy in pdf-node-view) because pdfjs-dist is large.

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface PageSize {
  width: number;
  height: number;
}

function PageCanvas({
  doc,
  pageNumber,
  size,
  width,
  root,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  size: PageSize;
  width: number;
  root: HTMLElement | null;
}) {
  const holderRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(pageNumber <= 2);

  useEffect(() => {
    const el = holderRef.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { root, rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near || width <= 0) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    void doc
      .getPage(pageNumber)
      .then((page) => {
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const base = page.getViewport({ scale: 1 });
        const scale = (width / base.width) * (window.devicePixelRatio || 1);
        const viewport = page.getViewport({ scale });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        task = page.render({
          canvasContext: canvas.getContext("2d")!,
          viewport,
          canvas,
        });
        return task.promise;
      })
      .catch(() => {
        // Cancelled render: nothing to do.
      });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageNumber, near, width]);

  return (
    <div
      ref={holderRef}
      className="pdf-page"
      data-page={pageNumber}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
    >
      {near && <canvas ref={canvasRef} className="pdf-page__canvas" />}
    </div>
  );
}

export function PdfViewer({
  url,
  height,
  onPages,
}: {
  url: string;
  height: number;
  /** Told the page count and, as the reader scrolls, the page in view. */
  onPages?: (info: { page: number; total: number }) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<PageSize[]>([]);
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState(0);

  const onPagesRef = useRef(onPages);
  useEffect(() => {
    onPagesRef.current = onPages;
  });

  const setScrollEl = useCallback((el: HTMLDivElement | null) => {
    scrollRef.current = el;
    setRoot(el);
  }, []);

  // The width pages are drawn at: the box's, less the scrollbar.
  useEffect(() => {
    if (!root) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const measure = () => setWidth(root.clientWidth);
    measure();
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(measure, 120);
    });
    ro.observe(root);
    return () => {
      clearTimeout(t);
      ro.disconnect();
    };
  }, [root]);

  useEffect(() => {
    let cancelled = false;
    const task = pdfjsLib.getDocument(url);
    task.promise
      .then(async (d) => {
        if (cancelled) {
          void d.destroy();
          return;
        }
        const list: PageSize[] = [];
        for (let i = 1; i <= d.numPages; i++) {
          const p = await d.getPage(i);
          if (cancelled) return;
          const v = p.getViewport({ scale: 1 });
          list.push({ width: v.width, height: v.height });
        }
        setDoc(d);
        setSizes(list);
        onPagesRef.current?.({ page: 1, total: d.numPages });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      // Frees the parsed document in the worker, and stops a load in flight.
      task.destroy().catch(() => {});
    };
  }, [url]);

  // The page in view: the last one whose top has passed the box's top third.
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || sizes.length === 0) return;
    const line = el.getBoundingClientRect().top + el.clientHeight / 3;
    let current = 1;
    el.querySelectorAll<HTMLElement>(".pdf-page").forEach((p) => {
      if (p.getBoundingClientRect().top <= line) {
        current = Number(p.dataset.page);
      }
    });
    onPagesRef.current?.({ page: current, total: sizes.length });
  }, [sizes.length]);

  return (
    <div
      ref={setScrollEl}
      className="pdf-scroll"
      style={{ height }}
      onScroll={onScroll}
    >
      {failed ? (
        <div className="pdf-state" role="alert">
          <AlertCircle size={18} />
          <span>This PDF can't be shown here.</span>
          <a href={url} target="_blank" rel="noopener noreferrer">
            Open it in a new tab
          </a>
        </div>
      ) : !doc ? (
        <div className="pdf-state">
          <Loader2 size={18} className="pdf-spin" />
        </div>
      ) : (
        <div className="pdf-pages">
          {sizes.map((size, i) => (
            <PageCanvas
              key={i}
              doc={doc}
              pageNumber={i + 1}
              size={size}
              width={width}
              root={root}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default PdfViewer;
