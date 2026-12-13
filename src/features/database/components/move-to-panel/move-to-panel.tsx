// ─── Move to (destination picker) ───────────────────────────────────────────
// Where a record's page can be moved: a search box and the pages, most
// recently edited first. Same look and keys as the block menu's Move to
// (↑ ↓ to pick, Enter to move, Escape to close), and its styles.
//
// The record and its own subpages aren't offered (a page can't go inside
// itself), nor the trash or templates. After the move, a toast names the
// destination with a link to open it.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card } from "src/components/tiptap-ui-primitive/card";
import { PageItemIcon } from "src/features/pages/page-item/page-item-icon";
import { useOptionalActivePage } from "src/features/pages/context/active-page-context";
import { useToast } from "src/features/shell/toast";
import { usePages } from "src/hooks/use-pages";
import { useNavigate } from "@tanstack/react-location";
import { useCurrentWorkspace, useMyWorkspaces } from "src/hooks/use-workspaces";
import { useSwitchWorkspace } from "src/hooks/use-workspace-switch";
import { spacePagePath } from "src/hooks/use-current-space";
import { useOtherWorkspacePages } from "src/hooks/use-other-workspace-pages";
import type { ID, Page } from "src/types";
import "src/components/tiptap-ui/move-to-dropdown/move-to-dropdown.scss";

const MAX_RESULTS = 40;

const normalize = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface MoveToPanelProps {
  /** The record's page — the thing being moved (excluded from destinations,
   *  along with its own descendants). */
  currentPageId: ID;
  /** Perform the move. newParentId null = move to a top-level section.
   *  `foreign`: the destination is a page of another workspace; the promise
   *  (when there is one) settles when the server is done. */
  onMove: (
    newParentId: ID | null,
    category?: string,
    foreign?: boolean,
  ) => void | Promise<void>;
  /** Close without moving. */
  onBack: () => void;
  spaceName?: string;
}

// Collect a page and all of its descendants — a page can't be moved into its
// own subtree, so these are excluded from the destination list.
function collectSubtreeIds(rootId: ID, pages: Page[]): Set<ID> {
  const childrenOf = new Map<ID | null, Page[]>();
  for (const p of pages) {
    const key = (p.parentId ?? null) as ID | null;
    const arr = childrenOf.get(key) ?? [];
    arr.push(p);
    childrenOf.set(key, arr);
  }
  const ids = new Set<ID>([rootId]);
  const stack: ID[] = [rootId];
  while (stack.length) {
    const id = stack.pop()!;
    for (const child of childrenOf.get(id) ?? []) {
      if (!ids.has(child.id)) {
        ids.add(child.id);
        stack.push(child.id);
      }
    }
  }
  return ids;
}

export function MoveToPanel({
  currentPageId,
  onMove,
  onBack,
}: MoveToPanelProps) {
  const { t } = useTranslation();
  const { data: pages } = usePages();
  const { setActivePageId } = useOptionalActivePage();
  const toast = useToast();
  const navigate = useNavigate();
  const switchWorkspace = useSwitchWorkspace();
  const { workspace: currentWorkspace } = useCurrentWorkspace();
  const { workspaces: myWorkspaces } = useMyWorkspaces();
  // Pages of your other workspaces too, like the search palette.
  const { data: otherPages } = useOtherWorkspacePages(
    currentWorkspace?.id,
    true,
  );
  const workspaceName = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of myWorkspaces) m.set(String(w.id), w.name);
    return m;
  }, [myWorkspaces]);
  const isForeign = (page: Page) =>
    !!currentWorkspace && page.workspaceId !== currentWorkspace.id;
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const excluded = useMemo(
    () => collectSubtreeIds(currentPageId, pages ?? []),
    [currentPageId, pages],
  );

  const results = useMemo(() => {
    const q = normalize(query.trim());
    const local = new Set((pages ?? []).map((p) => String(p.id)));
    // This workspace's pages, then the other workspaces' (never twice).
    return [
      ...(pages ?? []),
      ...(otherPages ?? []).filter((p) => !local.has(String(p.id))),
    ]
      .filter((p) => !excluded.has(p.id))
      .filter((p) => p.deletedAt == null && p.category !== "Template")
      .filter((p) => !q || normalize(p.title || "").includes(q))
      .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0))
      .slice(0, MAX_RESULTS);
  }, [pages, otherPages, excluded, query]);

  const openPage = (page: Page) => {
    if (!isForeign(page)) {
      setActivePageId(page.id);
      return;
    }
    // A page of another workspace: switch into it, then land on the page.
    void switchWorkspace
      .mutateAsync(page.workspaceId)
      .then(() =>
        navigate({ to: spacePagePath(page.teamspaceId ?? null, page.id) }),
      )
      .catch(() => {});
  };

  const move = (page: Page) => {
    const title = page.title || t("page.newPage");
    const foreign = isForeign(page);
    // Another workspace goes through the server: say so when it's done (or
    // when it isn't). Here, the move is shown at once, as before.
    Promise.resolve(onMove(page.id, page.category, foreign || undefined))
      .then(() =>
        toast.show(t("moveTo.done", { title }), "success", {
          label: t("moveTo.open"),
          onClick: () => openPage(page),
        }),
      )
      .catch((error: unknown) => {
        console.error("Move to page failed:", error);
        toast.show(t("moveTo.failedRecord", { title }), "error");
      });
  };

  return (
    <Card className="move-to-card">
      <label className="move-to-search">
        <Search size={14} />
        <input
          autoFocus
          value={query}
          placeholder={t("moveTo.search")}
          aria-label={t("moveTo.search")}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              onBack();
              return;
            }
            e.stopPropagation();
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(results.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (results[active]) move(results[active]);
            }
          }}
        />
      </label>
      <div className="move-to-list" role="listbox">
        {results.length === 0 && (
          <div className="move-to-empty">{t("moveTo.none")}</div>
        )}
        {results.map((page, i) => (
          <Button
            key={page.id}
            type="button"
            variant="ghost"
            role="option"
            aria-selected={i === active}
            data-highlighted={i === active}
            className="move-to-item"
            onMouseEnter={() => setActive(i)}
            onClick={() => move(page)}
          >
            <PageItemIcon cover={page.cover} styles={{ fontSize: 14 }} />
            <span className="tiptap-button-text">
              {page.title || t("page.newPage")}
            </span>
            {isForeign(page) && (
              <span className="move-to-where">
                {workspaceName.get(String(page.workspaceId)) ?? ""}
              </span>
            )}
          </Button>
        ))}
      </div>
    </Card>
  );
}
