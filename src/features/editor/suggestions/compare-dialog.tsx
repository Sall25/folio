import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Send, X } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import type { ID } from "src/types";
import { getCopyEditor } from "./copy-editors";
import { compareDocs, countChanges, type Row, type Side } from "./compare-diff";
import { useMyPageCopy } from "./use-my-page-copy";

/**
 * Your copy of a page beside the page as it was when you started, Git-style:
 * what you removed in red on the left, what you added in green on the
 * right, block by block. Opened from the toolbar's Compare.
 */
export function CompareDialog({
  pageId,
  onClose,
  onSend,
}: {
  pageId: ID;
  onClose: () => void;
  /** Send for review from here; left out once it's sent and unchanged. */
  onSend?: () => void;
}) {
  const { t } = useTranslation();
  const { data: copy, isLoading } = useMyPageCopy(pageId);
  // The copy as typed: from its open editor (the saved copy trails by a
  // few seconds), read once when the dialog opens.
  const [current] = useState(() => getCopyEditor(pageId)?.getJSON() ?? null);

  const base = copy?.baseContent ?? null;
  const rows = useMemo<Row[]>(
    () => (base && current ? compareDocs(base, current) : []),
    [base, current],
  );
  const count = countChanges(rows);
  // The first row of each change, to step through them.
  const starts = useMemo(
    () =>
      rows.flatMap((row, i) =>
        row.changed && !rows[i - 1]?.changed ? [i] : [],
      ),
    [rows],
  );
  const [at, setAt] = useState(0);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);

  const go = (index: number) => {
    if (starts.length === 0) return;
    const next = (index + starts.length) % starts.length;
    setAt(next);
    rowRefs.current[starts[next]]?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-compare-title"
      className="copy-compare"
    >
      <header className="copy-compare__bar">
        <h2 id="copy-compare-title" className="copy-compare__title">
          {t("suggestions.copy.compareTitle", "Compare")}
        </h2>
        <span className="copy-compare__count">
          {count === 0
            ? t("suggestions.copy.noChanges", "No changes yet")
            : t("suggestions.copy.changes", { count })}
        </span>
        <span className="copy-compare__spacer" />
        {count > 0 && (
          <div className="copy-compare__nav">
            <Button
              type="button"
              variant="ghost"
              aria-label={t("suggestions.copy.previous", "Previous change")}
              onClick={() => go(at - 1)}
            >
              <ChevronLeft className="tiptap-button-icon" />
            </Button>
            <span>
              {t("suggestions.copy.change", {
                index: at + 1,
                count: starts.length,
              })}
            </span>
            <Button
              type="button"
              variant="ghost"
              aria-label={t("suggestions.copy.next", "Next change")}
              onClick={() => go(at + 1)}
            >
              <ChevronRight className="tiptap-button-icon" />
            </Button>
          </div>
        )}
        {onSend && count > 0 && (
          <Button type="button" variant="primary" onClick={onSend}>
            <Send className="tiptap-button-icon" />
            <span className="tiptap-button-text">
              {t("suggestions.copy.send", "Send for review")}
            </span>
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          aria-label={t("suggestions.copy.backToEditing", "Back to editing")}
          tooltip={t("suggestions.copy.backToEditing", "Back to editing")}
          onClick={onClose}
        >
          <X className="tiptap-button-icon" />
        </Button>
      </header>

      <div className="copy-compare__heads">
        <div className="copy-compare__head">
          {t("suggestions.copy.original", "The page when you started")}
        </div>
        <div className="copy-compare__head">
          {t("suggestions.copy.yours", "Your copy")}
        </div>
      </div>

      <div className="copy-compare__body">
        {isLoading || !current ? (
          <p className="copy-compare__note">
            {t("suggestions.copy.loading", "Loading…")}
          </p>
        ) : !copy ? (
          <p className="copy-compare__note">
            {t(
              "suggestions.copy.notReady",
              "Your copy is still being saved. Try again in a moment.",
            )}
          </p>
        ) : (
          rows.map((row, i) => (
            <div
              key={i}
              ref={(el) => {
                rowRefs.current[i] = el;
              }}
              className="copy-compare__row"
              data-changed={row.changed || undefined}
            >
              <CompareCell side={row.left} />
              <CompareCell side={row.right} />
            </div>
          ))
        )}
      </div>
    </div>,
    document.body,
  );
}

function CompareCell({ side }: { side: Side | null }) {
  if (!side) return <div className="copy-compare__cell" data-empty="" />;
  const { block, parts } = side;
  const empty = parts.every((p) => !p.text);
  return (
    <div
      className="copy-compare__cell"
      data-kind={block.kind}
      data-level={block.level}
      style={
        block.kind === "item" || (block.kind !== "heading" && block.level > 0)
          ? { paddingInlineStart: 28 + block.level * 18 }
          : undefined
      }
    >
      {block.kind === "item" && (
        <span className="copy-compare__bullet" aria-hidden="true">
          •
        </span>
      )}
      {empty && block.kind === "other" ? (
        <span className="copy-compare__block">{block.type}</span>
      ) : (
        parts.map((part, i) =>
          part.change === "added" ? (
            <ins key={i}>{part.text}</ins>
          ) : part.change === "removed" ? (
            <del key={i}>{part.text}</del>
          ) : (
            <span key={i}>{part.text}</span>
          ),
        )
      )}
    </div>
  );
}
