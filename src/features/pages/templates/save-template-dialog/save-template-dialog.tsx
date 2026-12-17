import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Page } from "src/types";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Input } from "src/components/tiptap-ui-primitive/input";
import { TextareaAutosize } from "src/components/tiptap-ui-primitive/textarea-auto-size";
import { useActivePageState } from "src/features/pages/context/active-page-context";
import { usePatchPage } from "src/hooks/use-patch-page";
import { usePagesBase } from "src/hooks/use-pages";
import { useAllSources } from "../use-all-sources";
import { patchPage } from "src/api/pages";
import { describeTree } from "../copy-page-tree";
import { useTemplates } from "../templates-context";

const allPages = (pages: Page[]) => pages;

// "Turn into template": a name and a line on what it is for, and what the
// page brings along. Held in the templates context and drawn with the other
// overlays, so it outlives the page menu that opened it.
export function SaveTemplateDialog() {
  const { saveOpen, onSaveOpenChange } = useTemplates();
  const { activePage } = useActivePageState();
  if (!saveOpen || !activePage) return null;
  return (
    <SaveTemplateForm
      key={activePage.id}
      onClose={() => onSaveOpenChange?.(false)}
    />
  );
}

function SaveTemplateForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { activePage } = useActivePageState();
  const { mutateAsync, isPending } = usePatchPage(({ id, patch }) =>
    patchPage(id, patch),
  );
  const { data: pagesList = [] } = usePagesBase(allPages);
  const { data: sources = [] } = useAllSources();
  const [name, setName] = useState(activePage?.title ?? "");
  const [description, setDescription] = useState(
    activePage?.settings.templateDescription ?? "",
  );

  const includes = useMemo(
    () => (activePage ? describeTree(pagesList, sources, activePage.id) : null),
    [pagesList, sources, activePage],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!activePage) return null;

  const save = async () => {
    const text = description.trim();
    await mutateAsync({
      id: activePage.id,
      patch: {
        title: name.trim() || activePage.title,
        category: "Template",
        settings: {
          ...activePage.settings,
          templateFromCategory: activePage.category,
          ...(text ? { templateDescription: text } : {}),
        },
      },
    });
    onClose();
  };

  const parts: string[] = [];
  if (includes?.subPages)
    parts.push(t("templates.subPages", { count: includes.subPages }));
  if (includes?.databases)
    parts.push(t("templates.databases", { count: includes.databases }));

  return createPortal(
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 15, 15, 0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10000,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("templates.saveTitle")}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 440,
          maxWidth: "94vw",
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 14,
          background: "var(--tt-card-bg-color)",
          border: "0.5px solid var(--tt-border-color)",
          borderRadius: "var(--tt-radius-lg)",
          boxShadow: "var(--tt-shadow-elevated-lg)",
          color: "var(--tt-text-primary)",
        }}
      >
        <strong style={{ fontSize: 18, fontWeight: 650 }}>
          {t("templates.saveTitle")}
        </strong>

        <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
          <span style={{ color: "var(--tt-text-secondary)" }}>
            {t("templates.nameLabel")}
          </span>
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save();
            }}
          />
        </label>

        <div style={{ display: "grid", gap: 6, fontSize: 13 }}>
          <span style={{ color: "var(--tt-text-secondary)" }}>
            {t("templates.descriptionLabel")}
          </span>
          <TextareaAutosize
            minRows={2}
            maxRows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("templates.descriptionPlaceholder")}
          />
        </div>

        <div
          style={{
            fontSize: 13,
            lineHeight: 1.5,
            color: "var(--tt-text-secondary)",
          }}
        >
          {parts.length
            ? t("templates.includesHint", { what: parts.join(" · ") })
            : t("templates.onlyThisPage")}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>
            <span className="tiptap-button-text">{t("actions.cancel")}</span>
          </Button>
          <Button variant="primary" disabled={isPending} onClick={save}>
            <span className="tiptap-button-text">
              {t("templates.saveAction")}
            </span>
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
