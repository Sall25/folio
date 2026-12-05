import type { NodeViewProps } from "@tiptap/core";
import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";
import { useEffect, useId, useRef, useState } from "react";
import "./diagram-node-view.scss";

type Mode = "split" | "source" | "preview";
type Rendered = { svg: string } | { error: string };

const MODES: { id: Mode; label: string }[] = [
  { id: "source", label: "Source" },
  { id: "split", label: "Split" },
  { id: "preview", label: "Preview" },
];

// The library is large: it loads when the first diagram on a page needs it.
let mermaidReady: Promise<(typeof import("mermaid"))["default"]> | null = null;
function loadMermaid() {
  mermaidReady ??= import("mermaid").then((m) => m.default);
  return mermaidReady;
}

function isDark() {
  return document.documentElement.classList.contains("dark");
}

// Wide pictures shrink to fit their pane, but never below this share of their
// natural size: below it the text is too small to read, so the preview scrolls
// sideways instead.
const MIN_SCALE = 0.6;

function fitSvg(host: HTMLElement | null) {
  const svg = host?.querySelector("svg");
  if (!host || !svg) return;
  svg.style.width = "";
  const natural = svg.getBoundingClientRect().width;
  const avail = host.clientWidth - 28; // the pane's padding
  if (!natural || avail <= 0) return;
  const scale = Math.min(1, Math.max(MIN_SCALE, avail / natural));
  svg.style.width = `${Math.round(natural * scale)}px`;
  svg.style.height = "auto";
}

/** Render `source`; the last good picture stays up while the source is wrong. */
function useRendered(source: string, id: string) {
  const [rendered, setRendered] = useState<Rendered | null>(null);
  const [lastSvg, setLastSvg] = useState("");
  const [dark, setDark] = useState(isDark);

  // Follow the theme.
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(isDark()));
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    // Nothing to draw: the view shows its hint and ignores the last picture.
    if (!source.trim()) return;
    let cancelled = false;
    // A short pause after typing, so each keystroke is not a render.
    const timer = setTimeout(async () => {
      try {
        const mermaid = await loadMermaid();
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: dark ? "dark" : "default",
          // A fixed face, so the size mermaid measures its labels at is the
          // size they are drawn at (the editor's own text styles differ).
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
          // SVG text, not HTML labels in a foreignObject: those are boxed at
          // the measured size and clip when the page's text styles differ.
          htmlLabels: false,
          flowchart: { htmlLabels: false, useMaxWidth: false },
          sequence: { useMaxWidth: false },
          er: { useMaxWidth: false },
          gantt: { useMaxWidth: false },
          state: { useMaxWidth: false },
          class: { useMaxWidth: false },
          journey: { useMaxWidth: false },
          pie: { useMaxWidth: false },
        });
        await mermaid.parse(source);
        const { svg } = await mermaid.render(id, source);
        if (cancelled) return;
        setRendered({ svg });
        setLastSvg(svg);
      } catch (e) {
        if (cancelled) return;
        const message = e instanceof Error ? e.message : String(e);
        // First line says where, the last says what was expected.
        const lines = message.trim().split("\n");
        setRendered({
          error:
            lines.length > 1
              ? `${lines[0]} ${lines[lines.length - 1]}`
              : lines[0],
        });
        // mermaid leaves a stray error element in the body.
        document.getElementById("d" + id)?.remove();
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [source, dark, id]);

  return { rendered, lastSvg };
}

export function DiagramNodeView({
  node,
  updateAttributes,
  editor,
}: NodeViewProps) {
  const reactId = useId();
  const id = "mmd" + reactId.replace(/[^a-zA-Z0-9]/g, "");
  const source = node.textContent;
  const mode = ((node.attrs.mode as Mode) || "split") as Mode;
  const { rendered, lastSvg } = useRendered(source, id);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const previewRef = useRef<HTMLDivElement>(null);
  const svgHtml = rendered && "svg" in rendered ? rendered.svg : lastSvg;
  useEffect(() => {
    const host = previewRef.current;
    if (!host) return;
    fitSvg(host);
    const obs = new ResizeObserver(() => fitSvg(host));
    obs.observe(host);
    return () => obs.disconnect();
  }, [svgHtml, mode]);

  const error = rendered && "error" in rendered ? rendered.error : null;
  const svg = rendered && "svg" in rendered ? rendered.svg : lastSvg;
  const showSource = mode !== "preview";
  const showPreview = mode !== "source";

  const copy = () => {
    void navigator.clipboard?.writeText(source).then(() => {
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1200);
    });
  };

  return (
    <NodeViewWrapper
      as="div"
      data-type="diagram"
      className={`diagram-node diagram-node--${mode}`}
    >
      <div className="diagram-node__bar" contentEditable={false}>
        <span className="diagram-node__tag">Mermaid</span>
        <div className="diagram-node__seg" role="tablist">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              className={mode === m.id ? "is-on" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => updateAttributes({ mode: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="diagram-node__spacer" />
        {editor.isEditable && (
          <button
            type="button"
            className="diagram-node__copy"
            onMouseDown={(e) => e.preventDefault()}
            onClick={copy}
          >
            {copied ? "Copied" : "Copy source"}
          </button>
        )}
      </div>

      <div className="diagram-node__body">
        {/* Always mounted: ProseMirror needs its content hole. Hidden in
            preview mode. */}
        <div
          className="diagram-node__source"
          hidden={!showSource}
          spellCheck={false}
        >
          <NodeViewContent as="div" className="diagram-node__code" />
        </div>

        {showPreview && (
          <div
            ref={previewRef}
            className="diagram-node__preview"
            contentEditable={false}
          >
            {!source.trim() ? (
              <p className="diagram-node__hint">
                Describe a diagram in Mermaid.
              </p>
            ) : (
              <>
                {svg && (
                  <div
                    className={"diagram-node__svg" + (error ? " is-stale" : "")}
                    // Mermaid's own output, rendered with securityLevel strict.
                    dangerouslySetInnerHTML={{ __html: svg }}
                  />
                )}
                {error && (
                  <p className="diagram-node__error" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
}
