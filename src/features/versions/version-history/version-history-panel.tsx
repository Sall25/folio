import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";
import {
  Ellipsis,
  History,
  RotateCcw,
  Save,
  Tag,
  X,
} from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { Badge } from "src/components/tiptap-ui-primitive/badge";
import { Button, ButtonGroup } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "src/components/tiptap-ui-primitive/dropdown-menu";
import { Input } from "src/components/tiptap-ui-primitive/input";
import { TabItem, TabList } from "src/components/tiptap-ui-primitive/tabs";
import { fetchVersionContent, type PageVersion } from "src/api/page-versions";
import { useToast } from "src/features/shell/toast";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { usePeopleById } from "src/hooks/use-people";
import type { ID } from "src/types";
import { diffInto } from "src/features/editor/suggestions/doc-diff";
import { closeVersionHistory, useVersionHistoryFor } from "./history-store";
import {
  usePageVersions,
  useRenameVersion,
  useSaveVersion,
  versionContentKey,
} from "./use-page-versions";
import { groupByDay, versionTime } from "./version-format";
import { VersionHistorySuggested } from "./version-history-suggested";
import { VersionPreview } from "./version-preview";
import "./version-history.scss";

type Json = { type?: string; content?: Json[] };

/** A version's content with the page's title block on top, if it lacks one
 *  (versions from before the title block existed). */
function withTitle(content: unknown, editor: Editor): unknown {
  const doc = content as Json;
  if (doc?.content?.[0]?.type === "title") return content;
  const title = editor.state.doc.firstChild;
  if (title?.type.name !== "title") return content;
  return { ...doc, content: [title.toJSON(), ...(doc?.content ?? [])] };
}

/**
 * A page's version history, for the people who can edit it: its versions
 * by day (saved every 30 minutes someone edits, by hand, and before each
 * restore), and the versions people suggested. Picking one shows it
 * read-only beside the page; restoring keeps the page as it was first, and
 * reaches the page as ordinary edits, so nobody's typing is lost.
 */
export function VersionHistoryPanel({
  editor,
  pageId,
}: {
  editor: Editor | null;
  pageId: ID | null;
}) {
  const openFor = useVersionHistoryFor();
  const { canEditContent } = usePageCapabilities(pageId);
  const open = !!pageId && openFor === pageId && canEditContent && !!editor;

  // Leaving the page closes its history.
  useEffect(() => {
    if (openFor && pageId && openFor !== pageId) closeVersionHistory();
  }, [openFor, pageId]);

  if (!open || !editor || !pageId) return null;
  return <Panel key={pageId} editor={editor} pageId={pageId} />;
}

function Panel({ editor, pageId }: { editor: Editor; pageId: ID }) {
  const { t, i18n } = useTranslation();
  const { show } = useToast();
  const client = useQueryClient();
  const { data: versions = [], isLoading } = usePageVersions(pageId);
  const save = useSaveVersion(pageId);
  const rename = useRenameVersion(pageId);
  const [filter, setFilter] = useState<"all" | "named">("all");
  const [selectedId, setSelectedId] = useState<ID | null>(null);
  const [naming, setNaming] = useState<{ id: ID; name: string } | null>(null);
  const [confirming, setConfirming] = useState<PageVersion | null>(null);
  const [busy, setBusy] = useState(false);

  const shown = useMemo(
    () => (filter === "named" ? versions.filter((v) => v.name) : versions),
    [versions, filter],
  );
  const groups = useMemo(() => groupByDay(shown), [shown]);
  const people = usePeopleById(
    useMemo(() => versions.flatMap((v) => v.editors), [versions]),
  );
  const selected = versions.find((v) => v.id === selectedId) ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || confirming) return;
      if (selectedId) setSelectedId(null);
      else closeVersionHistory();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedId, confirming]);

  const titleNow = () =>
    editor.state.doc.firstChild?.type.name === "title"
      ? editor.state.doc.firstChild.textContent
      : "";

  const saveNow = async () => {
    try {
      await save.mutateAsync({
        pageId,
        title: titleNow(),
        content: editor.getJSON(),
        kind: "manual",
      });
      show(t("history.saved", "Version saved"), "success");
    } catch (error) {
      console.error("Saving a version failed:", error);
      show(t("history.saveFailed", "Couldn't save a version."), "error");
    }
  };

  const restore = async (version: PageVersion) => {
    setBusy(true);
    try {
      const content = await client.fetchQuery({
        queryKey: versionContentKey(version.id),
        queryFn: () => fetchVersionContent(version.id),
        staleTime: Infinity,
      });
      // The page as it is now, first, so the restore can be undone.
      await save.mutateAsync({
        pageId,
        title: titleNow(),
        content: editor.getJSON(),
        kind: "restore",
      });
      const target = editor.schema.nodeFromJSON(withTitle(content, editor));
      const tr = editor.state.tr;
      diffInto(tr, editor.state.doc, target);
      if (tr.steps.length > 0) editor.view.dispatch(tr);
      setConfirming(null);
      setSelectedId(null);
      show(t("history.restored", "Version restored"), "success");
    } catch (error) {
      console.error("Restoring the version failed:", error);
      show(
        t("history.restoreFailed", "Couldn't restore this version."),
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    if (!naming) return;
    try {
      await rename.mutateAsync({ id: naming.id, name: naming.name });
      setNaming(null);
    } catch (error) {
      console.error("Naming the version failed:", error);
      show(t("history.nameFailed", "Couldn't name this version."), "error");
    }
  };

  const whoLabel = (v: PageVersion) => {
    const names = v.editors
      .map((id) => people.get(id)?.name)
      .filter((n): n is string => !!n);
    const who = names.length
      ? names.join(", ")
      : t("history.someone", "Someone");
    if (v.kind === "restore") return t("history.beforeRestore", { who });
    if (v.kind === "manual") return t("history.savedBy", { who });
    return who;
  };

  return createPortal(
    <>
      <aside
        className="vh-panel"
        aria-label={t("history.title", "Version history")}
      >
        <div className="vh-panel__header">
          <History size={16} aria-hidden="true" />
          <h2 className="vh-panel__title">
            {t("history.title", "Version history")}
          </h2>
          <Button
            type="button"
            variant="ghost"
            aria-label={t("history.close", "Close")}
            tooltip={t("history.close", "Close")}
            onClick={closeVersionHistory}
          >
            <X className="tiptap-button-icon" />
          </Button>
        </div>
        <TabList
          className="vh-panel__tabs"
          aria-label={t("history.filter", "Show")}
        >
          <TabItem
            label={t("history.all", "All")}
            active={filter === "all"}
            onSelect={() => setFilter("all")}
          />
          <TabItem
            label={t("history.named", "Named")}
            active={filter === "named"}
            onSelect={() => setFilter("named")}
          />
        </TabList>

        <div className="vh-panel__list">
          <Button
            type="button"
            variant="ghost"
            className="vh-row"
            data-selected={selectedId === null || undefined}
            onClick={() => setSelectedId(null)}
          >
            <span className="vh-row__text">
              <span className="vh-row__time">
                {t("history.now", "Now")}
                <Badge variant="green" size="small">
                  {t("history.live", "Live")}
                </Badge>
              </span>
              <span className="vh-row__meta">
                {t("history.current", "The page as it is")}
              </span>
            </span>
          </Button>

          <VersionHistorySuggested
            pageId={pageId}
            onView={closeVersionHistory}
          />

          {groups.map(({ group, versions: list }) => (
            <section key={group}>
              <div className="vh-panel__group">
                {t(`history.groups.${group}`)}
              </div>
              {list.map((v) =>
                naming?.id === v.id ? (
                  <form
                    key={v.id}
                    className="vh-name"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveName();
                    }}
                  >
                    <label
                      className="vh-name__label"
                      htmlFor={`vh-name-${v.id}`}
                    >
                      {t("history.nameLabel", "Name this version")}
                    </label>
                    <Input
                      id={`vh-name-${v.id}`}
                      autoFocus
                      value={naming.name}
                      placeholder={versionTime(v.createdAt, i18n.language)}
                      onChange={(e) =>
                        setNaming({ id: v.id, name: e.target.value })
                      }
                    />
                    <div className="vh-name__actions">
                      <Button type="submit" variant="primary" size="small">
                        <span className="tiptap-button-text">
                          {t("history.saveName", "Save")}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="small"
                        onClick={() => setNaming(null)}
                      >
                        <span className="tiptap-button-text">
                          {t("history.cancel", "Cancel")}
                        </span>
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div key={v.id} className="vh-row-wrap">
                    <Button
                      type="button"
                      variant="ghost"
                      className="vh-row"
                      data-selected={selectedId === v.id || undefined}
                      onClick={() => setSelectedId(v.id)}
                    >
                      <span className="vh-row__people" aria-hidden="true">
                        {(v.editors.length ? v.editors : [v.createdBy ?? ""])
                          .slice(0, 3)
                          .map((id) => (
                            <Avatar
                              key={id}
                              size="xs"
                              name={people.get(id)?.name ?? "?"}
                              src={people.get(id)?.avatarUrl}
                            />
                          ))}
                      </span>
                      <span className="vh-row__text">
                        <span className="vh-row__time">
                          {versionTime(v.createdAt, i18n.language)}
                        </span>
                        {v.name && (
                          <span className="vh-row__name">
                            <Tag size={12} aria-hidden="true" />
                            {v.name}
                          </span>
                        )}
                        <span className="vh-row__meta">{whoLabel(v)}</span>
                      </span>
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          className="vh-row__menu"
                          aria-label={t("history.actions", "Version actions")}
                        >
                          <Ellipsis className="tiptap-button-icon" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" portal>
                        <Card>
                          <CardBody>
                            <ButtonGroup>
                              <DropdownMenuItem asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={() =>
                                    setNaming({ id: v.id, name: v.name ?? "" })
                                  }
                                >
                                  <Tag className="tiptap-button-icon" />
                                  <span className="tiptap-button-text">
                                    {t(
                                      "history.nameLabel",
                                      "Name this version",
                                    )}
                                  </span>
                                </Button>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={() => setConfirming(v)}
                                >
                                  <RotateCcw className="tiptap-button-icon" />
                                  <span className="tiptap-button-text">
                                    {t("history.restoreShort", "Restore")}
                                  </span>
                                </Button>
                              </DropdownMenuItem>
                            </ButtonGroup>
                          </CardBody>
                        </Card>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ),
              )}
            </section>
          ))}

          {!isLoading && shown.length === 0 && (
            <p className="vh-panel__empty">
              {filter === "named"
                ? t("history.noNamed", "No named versions yet.")
                : t(
                    "history.empty",
                    "No versions yet. One is saved every 30 minutes someone edits this page.",
                  )}
            </p>
          )}
        </div>

        <div className="vh-panel__footer">
          <Button
            type="button"
            variant="ghost"
            className="vh-panel__save"
            disabled={save.isPending}
            onClick={() => void saveNow()}
          >
            <Save className="tiptap-button-icon" />
            <span className="tiptap-button-text">
              {t("history.saveNow", "Save a version now")}
            </span>
          </Button>
          <p className="vh-panel__hint">
            {t(
              "history.hint",
              "A version is saved every 30 minutes someone edits, and before a restore.",
            )}
          </p>
        </div>
      </aside>

      {selected && (
        <VersionPreview
          pageId={pageId}
          live={editor}
          version={selected}
          onBack={() => setSelectedId(null)}
          onRestore={() => setConfirming(selected)}
        />
      )}

      {confirming && (
        <div
          role="presentation"
          className="vh-confirm"
          onClick={() => !busy && setConfirming(null)}
        >
          <Card
            role="dialog"
            aria-modal="true"
            aria-labelledby="vh-confirm-title"
            className="vh-confirm__card"
            onClick={(e) => e.stopPropagation()}
          >
            <CardBody className="vh-confirm__body">
              <h2 id="vh-confirm-title" className="vh-confirm__title">
                {t("history.confirmTitle", {
                  when:
                    confirming.name ??
                    versionTime(confirming.createdAt, i18n.language),
                })}
              </h2>
              <p className="vh-confirm__text">
                {t(
                  "history.confirmText",
                  "The page as it is now is saved as a version first, so you can come back to it. The restore shows up for everyone with the page open, and nobody's typing is lost.",
                )}
              </p>
              <div className="vh-confirm__actions">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setConfirming(null)}
                >
                  <span className="tiptap-button-text">
                    {t("history.cancel", "Cancel")}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy}
                  onClick={() => void restore(confirming)}
                >
                  <span className="tiptap-button-text">
                    {t("history.restoreShort", "Restore")}
                  </span>
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      )}
    </>,
    document.body,
  );
}
