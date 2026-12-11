import { useState, useRef, useEffect, useMemo, useDeferredValue } from "react";
import { useTranslation } from "react-i18next";
import "./search-palette.scss";
import { useSearch } from "./search-context";
import { useActivePageActions } from "../../pages/context/active-page-context";
import { PageItemIcon } from "../../pages/page-item/page-item-icon";
import type { ID, Page, PageCover } from "src/types";
import type { JSONContent } from "@tiptap/core";
import { usePages } from "src/hooks/use-pages";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useRowIdIndex } from "src/features/database/hooks/use-row-id-index";
import { useRowLinks } from "src/features/database/hooks/use-row-links";
import { idMatches } from "src/features/database/utils/row-summary";
import { findInPages, type FindMatch } from "src/lib/find-in-pages";
import { fuzzyScore } from "src/lib/fuzzy-search";
import { useNavigate } from "@tanstack/react-location";
import { useCurrentSpace, spacePagePath } from "src/hooks/use-current-space";
import {
  useOtherWorkspacePages,
  useOtherWorkspacePageContent,
} from "src/hooks/use-other-workspace-pages";
import { useMyWorkspaces, useCurrentWorkspace } from "src/hooks/use-workspaces";
import { useSwitchWorkspace } from "src/hooks/use-workspace-switch";
import { isDesktopApp } from "src/lib/desktop";
import { isMac } from "src/lib/tiptap-utils";
import { tabs } from "src/features/desktop/tabs/tabs-store";
import { setPendingScrollTarget } from "src/features/inbox/inbox-panel/pending-scroll-target";

// Nothing typed: pages grouped by when they were last edited, newest first.
// Typed: "Best matches" (the title or where it sits has what was typed),
// "In page text" (pages whose text has it, with the matching line), then
// "Similar pages" (titles one or two typos away from what was typed).
type Group =
  | "ids"
  | "best"
  | "similar"
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "older"
  | "text";
const DATE_GROUPS = ["today", "yesterday", "week", "month", "older"] as const;
const GROUP_LABEL: Record<Group, string> = {
  ids: "search.byId",
  best: "search.best",
  similar: "search.similar",
  today: "search.today",
  yesterday: "search.yesterday",
  week: "search.pastWeek",
  month: "search.past30Days",
  older: "search.older",
  text: "search.inText",
};

/** Plain, case-insensitive text search, as typed. */
const TEXT_FIND = { matchCase: false, wholeWord: false, regex: false };
/** Pages shown under "In page text". */
const MAX_TEXT_PAGES = 12;
/** Pages shown under "Similar pages". */
const MAX_SIMILAR = 8;

interface SearchEntry {
  page: Page;
  /** A database row found by its ID ("TASK-12"): opens in its database. */
  idText?: string;
  title: string;
  location: string | null; // the pages it sits in: "Parent / Child"
  group: Group;
  /** "In page text": the first match in the page, to open at. */
  find?: FindMatch;
  /** A page of another workspace: opening it switches workspace first. */
  foreign?: boolean;
}

type IconName =
  | "search"
  | "user"
  | "layers"
  | "doc"
  | "calendar"
  | "chevron"
  | "return"
  | "updown"
  | "enter"
  | "arrow"
  | "panel"
  | "sliders"
  | "link";

interface FilterDef {
  id: string;
  label: string; // i18n key, resolved with t() at render
  lead?: string;
  icon?: IconName;
  toggle?: boolean;
}

interface Match {
  entry: SearchEntry;
  titleHl: number[] | null;
  locHl: number[] | null;
  /** How good the find is (typed searches only); higher is better. */
  score?: number;
}

const FILTERS: FilterDef[] = [
  {
    id: "titles",
    label: "search.filters.titlesOnly",
    lead: "Aa",
    toggle: true,
  },
  { id: "created", label: "search.filters.createdBy", icon: "user" },
  { id: "teamspace", label: "search.filters.teamspace", icon: "layers" },
  { id: "page", label: "search.filters.inPage", icon: "doc" },
  { id: "date", label: "search.filters.date", icon: "calendar" },
];

// ---- helpers ----

function ageGroup(when: number | null | undefined): Group {
  if (!when) return "older";
  const d = new Date(Number(when));
  if (isNaN(d.getTime())) return "older";
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const day = 24 * 60 * 60 * 1000;
  const t = d.getTime();
  if (t >= startOfToday.getTime()) return "today";
  if (t >= startOfToday.getTime() - day) return "yesterday";
  if (t >= startOfToday.getTime() - 7 * day) return "week";
  if (t >= startOfToday.getTime() - 30 * day) return "month";
  return "older";
}

// The pages a page sits in, root first: "Reading List / Books".
function pathOf(
  page: Page,
  byId: Map<ID, Page>,
  untitled: string,
): string | null {
  const chain: string[] = [];
  const seen = new Set<ID>();
  let cur = page.parentId != null ? byId.get(page.parentId) : undefined;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.push(cur.title || untitled);
    cur = cur.parentId != null ? byId.get(cur.parentId) : undefined;
  }
  return chain.length ? chain.reverse().join(" / ") : null;
}

/** [start, end) ranges → each index inside them, for Highlight. */
function rangesToIndices(ranges: [number, number][]): number[] {
  const out: number[] = [];
  for (const [s, e] of ranges) for (let i = s; i < e; i++) out.push(i);
  return out;
}

// cover → CSS background (image > gradient > color), same as the gallery
function coverBackground(cover: PageCover | undefined): string {
  if (cover?.coverImage)
    return `center / cover no-repeat url(${cover.coverImage})`;
  if (cover?.gradient) return cover.gradient;
  if (cover?.color) return cover.color;
  return "var(--tt-hover-bg-color, rgba(0,0,0,0.04))";
}

// flatten a node's inline text
function inlineText(node: JSONContent | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (Array.isArray(node.content)) return node.content.map(inlineText).join("");
  return "";
}

function Icon({ name, size = 14 }: { name: IconName; size?: number }) {
  const p = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (name) {
    case "search":
      return (
        <svg {...p}>
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      );
    case "user":
      return (
        <svg {...p}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
        </svg>
      );
    case "layers":
      return (
        <svg {...p}>
          <path d="M12 3 3 8l9 5 9-5-9-5Z" />
          <path d="m3 13 9 5 9-5" />
        </svg>
      );
    case "doc":
      return (
        <svg {...p}>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
          <path d="M14 3v5h5" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...p}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 9h18M8 3v4M16 3v4" />
        </svg>
      );
    case "chevron":
      return (
        <svg {...p}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "return":
    case "enter":
      return (
        <svg {...p}>
          <path d="M9 10 4 15l5 5" />
          <path d="M20 4v7a4 4 0 0 1-4 4H4" />
        </svg>
      );
    case "updown":
      return (
        <svg {...p}>
          <path d="m7 4 0 16M3 8l4-4 4 4M17 20l0-16M13 16l4 4 4-4" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...p}>
          <path d="M7 17 17 7M7 7h10v10" />
        </svg>
      );
    case "panel":
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M15 4v16" />
        </svg>
      );
    case "sliders":
      return (
        <svg {...p}>
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
          <circle cx="16" cy="6" r="2" />
          <circle cx="10" cy="12" r="2" />
          <circle cx="18" cy="18" r="2" />
        </svg>
      );
    case "link":
      return (
        <svg {...p}>
          <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" />
          <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" />
        </svg>
      );
    default:
      return null;
  }
}

function Highlight({
  text,
  indices,
}: {
  text: string;
  indices: number[] | null;
}) {
  if (!indices || indices.length === 0) return <>{text}</>;
  const set = new Set(indices);
  return (
    <>
      {text.split("").map((ch, i) =>
        set.has(i) ? (
          <span key={i} className="sp-hl">
            {ch}
          </span>
        ) : (
          ch
        ),
      )}
    </>
  );
}

// Lightweight content preview: walks the doc into a few readable lines (no
// editor). Containers (toggles, columns, callouts, lists…) are walked into so
// every paragraph, heading and code block is its own line, not one run of text.
interface PreviewLine {
  kind: "heading" | "para" | "code" | "bullet" | "task" | "quote";
  text: string;
  level?: number;
  depth?: number;
  mark?: string;
}
const PREVIEW_MAX_LINES = 40;
const PREVIEW_MAX_CHARS = 2400;
const PREVIEW_CODE_LINES = 8;

function previewLines(nodes: JSONContent[]): PreviewLine[] {
  const out: PreviewLine[] = [];
  let chars = 0;
  const full = () =>
    out.length >= PREVIEW_MAX_LINES || chars >= PREVIEW_MAX_CHARS;
  const push = (line: PreviewLine) => {
    if (!line.text || full()) return;
    out.push(line);
    chars += line.text.length;
  };
  const walk = (
    node: JSONContent,
    ctx: {
      depth: number;
      quote: boolean;
      item?: PreviewLine["kind"];
      mark?: string;
    },
  ) => {
    if (full() || node.type === "title") return;
    const text = inlineText(node).trim();
    switch (node.type) {
      case "heading":
        return push({
          kind: "heading",
          text,
          level: (node.attrs?.level as number) ?? 2,
        });
      case "codeBlock":
        return push({
          kind: "code",
          text: text.split("\n").slice(0, PREVIEW_CODE_LINES).join("\n"),
        });
      case "paragraph":
        return push({
          kind: ctx.item ?? (ctx.quote ? "quote" : "para"),
          text,
          depth: ctx.depth,
          mark: ctx.mark,
        });
      case "bulletList":
      case "orderedList":
      case "taskList":
        (node.content ?? []).forEach((li, k) => {
          const kind = node.type === "taskList" ? "task" : "bullet";
          const mark =
            node.type === "taskList"
              ? li.attrs?.checked
                ? "☑"
                : "☐"
              : node.type === "orderedList"
                ? `${k + 1}.`
                : "•";
          (li.content ?? []).forEach((child, n) => {
            const nested = /List$/.test(child.type ?? "");
            walk(child, {
              depth: ctx.depth + (nested ? 1 : 0),
              quote: ctx.quote,
              item: n === 0 && !nested ? kind : undefined,
              mark: n === 0 ? mark : undefined,
            });
          });
        });
        return;
      default: {
        const kids = node.content ?? [];
        if (kids.some((c) => c.type !== "text")) {
          const quote = ctx.quote || node.type === "blockquote";
          kids.forEach((c) => walk(c, { depth: ctx.depth, quote }));
        } else if (text) {
          push({ kind: ctx.quote ? "quote" : "para", text });
        }
      }
    }
  };
  nodes.forEach((n) => walk(n, { depth: 0, quote: false }));
  return out;
}

function PreviewBlocks({ content }: { content: JSONContent }) {
  const { t } = useTranslation();
  const lines = useMemo(() => previewLines(content?.content ?? []), [content]);

  if (lines.length === 0) {
    return <div className="sp-preview__empty">{t("search.noContent")}</div>;
  }

  return (
    <>
      {lines.map((l, i) => {
        if (l.kind === "heading")
          return (
            <div
              key={i}
              className={`sp-pv sp-pv--h sp-pv--h${Math.min(l.level ?? 2, 3)}`}
            >
              {l.text}
            </div>
          );
        if (l.kind === "code")
          return (
            <pre key={i} className="sp-pv sp-pv--code">
              {l.text}
            </pre>
          );
        if (l.kind === "bullet" || l.kind === "task")
          return (
            <div
              key={i}
              className="sp-pv sp-pv--item"
              style={{ paddingLeft: (l.depth ?? 0) * 16 }}
            >
              <span className="sp-pv__mark">{l.mark}</span>
              <span>{l.text}</span>
            </div>
          );
        return (
          <p
            key={i}
            className={`sp-pv${l.kind === "quote" ? " sp-pv--quote" : ""}`}
          >
            {l.text}
          </p>
        );
      })}
    </>
  );
}

export default function SearchPalette() {
  const { t } = useTranslation();
  const { data: pages } = usePages();
  const { setActivePageId } = useActivePageActions();
  const { onOpenChange } = useSearch();
  const space = useCurrentSpace();
  const spaceName =
    space.kind === "teamspace"
      ? (space.page?.title ?? "")
      : (space.workspace?.name ?? "");
  const navigate = useNavigate();
  const switchWorkspace = useSwitchWorkspace();
  const { workspace: currentWorkspace } = useCurrentWorkspace();
  const { workspaces: myWorkspaces } = useMyWorkspaces();
  const { list: rowsWithIds } = useRowIdIndex();
  const { openRow } = useRowLinks();
  const isMobile = useIsMobile();
  const [query, setQuery] = useState("");
  // The searches read every page: deferred so typing stays smooth.
  const textQuery = useDeferredValue(query);
  const [titlesOnly, setTitlesOnly] = useState(false);
  // The preview beside the results (Notion's panel toggle, top right).
  const [showPreview, setShowPreview] = useState(true);
  // The filters, behind the sliders button in the footer.
  const [showFilters, setShowFilters] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // id → page, for breadcrumb resolution in the preview
  const byId = useMemo(() => {
    const m = new Map<ID, Page>();
    for (const p of pages ?? []) m.set(p.id, p);
    return m;
  }, [pages]);

  // Pages of the other workspaces you belong to (titles only), fetched once
  // something is typed. General search covers them too.
  const hasQuery = query.trim().length > 0;
  const { data: otherPages } = useOtherWorkspacePages(
    currentWorkspace?.id,
    hasQuery && myWorkspaces.length > 1,
  );
  const foreignEntries = useMemo<SearchEntry[]>(() => {
    if (!otherPages?.length) return [];
    const untitled = t("page.untitled");
    const byIdF = new Map<ID, Page>();
    for (const p of otherPages) byIdF.set(p.id, p);
    const wsName = new Map<ID, string>();
    for (const w of myWorkspaces) wsName.set(w.id, w.name);
    return otherPages.map((p) => {
      const path = pathOf(p, byIdF, untitled);
      const ws = wsName.get(p.workspaceId) ?? "";
      return {
        page: p,
        title: p.title || untitled,
        location: [ws, path].filter(Boolean).join(" / ") || null,
        group: ageGroup(p.updatedAt ?? p.createdAt),
        foreign: true,
      };
    });
  }, [otherPages, myWorkspaces, t]);

  // Build searchable entries from the real page tree.
  const entries = useMemo<SearchEntry[]>(() => {
    if (!pages) return [];
    const untitled = t("page.untitled");
    return pages
      .filter((p) => p.category !== "Template")
      .map((p) => ({
        page: p,
        title: p.title || untitled,
        location: pathOf(p, byId, untitled),
        group: ageGroup(p.updatedAt ?? p.createdAt),
      }))
      .sort(
        (a, b) =>
          Number(b.page.updatedAt ?? b.page.createdAt ?? 0) -
          Number(a.page.updatedAt ?? a.page.createdAt ?? 0),
      );
  }, [pages, byId, t]);

  const results = useMemo<Match[]>(() => {
    const q = textQuery.trim();
    if (!q) return entries.map((entry) => ({ entry, titleHl: [], locHl: [] }));
    const out: Match[] = [];
    // Rows whose ID starts with what's typed ("BUG-4" → BUG-4, BUG-42…)
    // come first: an ID is the most precise thing someone can type.
    for (const { row, idText } of rowsWithIds) {
      if (out.length >= 5) break;
      if (!idMatches(idText, q)) continue;
      out.push({
        entry: {
          page: row,
          idText,
          title: row.title || t("page.untitled"),
          location: null,
          group: "ids",
        },
        titleHl: [],
        locHl: null,
      });
    }
    const found: Match[] = [];
    for (const entry of entries) {
      const title = fuzzyScore(q, entry.title);
      // Where it sits counts less than its own name, and has no typo leeway.
      const loc =
        !title && !titlesOnly && entry.location
          ? fuzzyScore(q, entry.location, { typos: false })
          : null;
      if (!title && !loc) continue;
      const similar = title?.tier === "typo";
      found.push({
        entry: { ...entry, group: similar ? "similar" : "best" },
        titleHl: title?.indices ?? null,
        locHl: loc?.indices ?? null,
        score: title ? title.score : (loc?.score ?? 0) * 0.4,
      });
    }
    // Best first; equal scores keep the newest-first order of `entries`.
    // Other workspaces: by title (and where it sits), just under local hits.
    for (const entry of foreignEntries) {
      const title = fuzzyScore(q, entry.title);
      const loc =
        !title && !titlesOnly && entry.location
          ? fuzzyScore(q, entry.location, { typos: false })
          : null;
      if (!title && !loc) continue;
      found.push({
        entry: {
          ...entry,
          group: title?.tier === "typo" ? "similar" : "best",
        },
        titleHl: title?.indices ?? null,
        locHl: null,
        score: (title ? title.score : (loc?.score ?? 0) * 0.4) * 0.97,
      });
    }
    found.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    let similarCount = 0;
    for (const m of found) {
      if (m.entry.group === "similar" && ++similarCount > MAX_SIMILAR) continue;
      out.push(m);
    }
    return out;
  }, [textQuery, titlesOnly, entries, foreignEntries, rowsWithIds, t]);

  // Pages whose text has the words, newest first (entries' order), with
  // the first matching line. Not with "Only search titles".
  const textResults = useMemo<Match[]>(() => {
    if (titlesOnly || textQuery.trim().length < 2) return [];
    const found = findInPages(
      entries.map((e) => e.page).filter((p) => p.deletedAt == null),
      textQuery,
      TEXT_FIND,
    );
    const byPage = new Map(found.pages.map((r) => [r.page.id, r]));
    const out: Match[] = [];
    for (const entry of entries) {
      if (out.length >= MAX_TEXT_PAGES) break;
      const hit = byPage.get(entry.page.id)?.matches[0];
      if (!hit) continue;
      out.push({
        entry: { ...entry, group: "text", find: hit },
        titleHl: null,
        locHl: null,
      });
    }
    return out;
  }, [titlesOnly, textQuery, entries]);

  const groups = useMemo(() => {
    const all = [...results, ...textResults];
    const sections = (
      ["ids", "best", ...DATE_GROUPS, "text", "similar"] as Group[]
    )
      .map((group) => ({
        group,
        rows: all.filter((r) => r.entry.group === group),
      }))
      .filter((sec) => sec.rows.length > 0);
    return { sections, order: sections.flatMap((sec) => sec.rows) };
  }, [results, textResults]);

  // Clamp selection at point of use — no effect, no cascading render.
  const maxIndex = Math.max(0, groups.order.length - 1);
  const safeSelected = Math.min(selected, maxIndex);

  // The page shown in the preview panel = the currently highlighted result.
  const selectedPage = groups.order[safeSelected]?.entry.page ?? null;

  // the pages it sits in, for the preview's breadcrumb
  const selectedEntry = groups.order[safeSelected]?.entry ?? null;
  const { data: foreignContent } = useOtherWorkspacePageContent(
    selectedPage?.id ?? null,
    !!selectedEntry?.foreign || selectedPage?.content === undefined,
  );
  // A page's body comes in behind the list, so it may not be here yet:
  // read it on its own rather than showing "No content yet" for a page that
  // has some.
  const previewContent = selectedEntry?.foreign
    ? foreignContent
    : (selectedPage?.content ?? foreignContent);
  const breadcrumb = selectedPage
    ? selectedEntry?.foreign
      ? selectedEntry.location
      : pathOf(selectedPage, byId, t("page.untitled"))
    : null;

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-idx="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const open = (page: Page, find?: FindMatch, foreign?: boolean) => {
    onOpenChange?.(false);
    // A page of another workspace: switch into it, then land on that very
    // page (under its teamspace, if it sits in one).
    if (foreign) {
      void switchWorkspace
        .mutateAsync(page.workspaceId)
        .then(() =>
          navigate({ to: spacePagePath(page.teamspaceId ?? null, page.id) }),
        )
        .catch(() => {});
      return;
    }
    // A text match: the page opens scrolled to it, highlighted.
    if (find && !page.sourceId) {
      setPendingScrollTarget({
        pageId: page.id,
        type: "find",
        find: {
          query: textQuery,
          options: TEXT_FIND,
          blockIndex: find.blockIndex,
        },
      });
    }
    // A row opens in its database (the peek); a page as itself.
    if (page.sourceId) openRow(page.id);
    else if (page.teamspaceId) {
      navigate({ to: spacePagePath(page.teamspaceId, page.id) });
    } else setActivePageId(page.id);
  };

  // Ctrl/⌘+Enter: the page in a new tab (a new window in a browser).
  const openInNewTab = (page: Page) => {
    onOpenChange?.(false);
    const path = spacePagePath(page.teamspaceId ?? null, page.id);
    if (isDesktopApp) tabs.open(path);
    else window.open(`${window.location.origin}${path}`, "_blank", "noopener");
  };

  const copyLink = (page: Page) => {
    void navigator.clipboard
      .writeText(
        `${window.location.origin}${spacePagePath(page.teamspaceId ?? null, page.id)}`,
      )
      .then(() => {
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 1500);
      })
      .catch(() => {});
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => Math.min(s + 1, groups.order.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      const m = groups.order[safeSelected];
      if (!m) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        !m.entry.page.sourceId &&
        !m.entry.foreign
      )
        openInNewTab(m.entry.page);
      else open(m.entry.page, m.entry.find, m.entry.foreign);
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChange?.(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenChange]);

  const renderRow = (m: Match) => {
    const idx = groups.order.indexOf(m);
    const isSel = idx === safeSelected;
    return (
      <div
        key={`${m.entry.group}:${m.entry.page.id}`}
        data-idx={idx}
        role="option"
        aria-selected={isSel}
        className={`sp-row${isSel ? " sp-row--sel" : ""}${m.entry.find ? " sp-row--text" : ""}`}
        onMouseEnter={() => setSelected(idx)}
        onClick={() => open(m.entry.page, m.entry.find, m.entry.foreign)}
      >
        <span className="sp-row__icon">
          <PageItemIcon
            cover={m.entry.page.cover}
            styles={{ width: 18, height: 18, fontSize: 18 }}
          />
        </span>
        <span className="sp-row__title">
          {m.entry.idText && (
            <span className="sp-row__id">{m.entry.idText}</span>
          )}
          <Highlight text={m.entry.title} indices={m.titleHl} />
        </span>
        {m.entry.find && (
          <span className="sp-row__snippet">
            <Highlight
              text={m.entry.find.snippet}
              indices={rangesToIndices(m.entry.find.ranges)}
            />
          </span>
        )}
        {!m.entry.find && m.entry.location && (
          <span className="sp-row__loc">
            {" — "}
            <Highlight text={m.entry.location} indices={m.locHl} />
          </span>
        )}
      </div>
    );
  };

  const previewOn = !isMobile && showPreview;
  const hasCover =
    !!selectedPage?.cover?.coverImage || !!selectedPage?.cover?.gradient;

  return (
    <div className="sp-backdrop" onClick={() => onOpenChange?.(false)}>
      <div
        className="sp"
        role="dialog"
        aria-label={t("search.title")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sp-search">
          <span className="sp-search__icon">
            <Icon name="search" size={20} />
          </span>
          <input
            ref={inputRef}
            className="sp-search__input"
            placeholder={
              spaceName
                ? t("search.placeholderIn", { space: spaceName })
                : t("search.placeholder")
            }
            aria-label={t("search.title")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
          />
          {isMobile ? (
            <button
              type="button"
              className="sp-icon-btn"
              aria-label={t("actions.close", "Close")}
              onClick={() => onOpenChange?.(false)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              className={`sp-icon-btn${showPreview ? " sp-icon-btn--on" : ""}`}
              aria-label={t("search.togglePreview")}
              aria-pressed={showPreview}
              title={t("search.togglePreview")}
              onClick={() => setShowPreview((v) => !v)}
            >
              <Icon name="panel" size={18} />
            </button>
          )}
        </div>

        {(showFilters || titlesOnly) && (
          <div className="sp-filters">
            {FILTERS.map((f) => {
              const on = f.toggle && titlesOnly;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`sp-filter${on ? " sp-filter--on" : ""}`}
                  aria-pressed={f.toggle ? !!on : undefined}
                  onClick={() => f.toggle && setTitlesOnly((v) => !v)}
                >
                  {f.lead ? (
                    <span className="sp-filter__aa">{f.lead}</span>
                  ) : f.icon ? (
                    <Icon name={f.icon} size={16} />
                  ) : null}
                  <span>{t(f.label)}</span>
                  {!f.toggle && (
                    <span className="sp-filter__chev">
                      <Icon name="chevron" size={13} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* body: results (left) + preview (right, desktop only) */}
        <div className="sp-body">
          <div className="sp-results" ref={listRef} role="listbox">
            {groups.order.length === 0 && (
              <div className="sp-empty">
                {query ? t("search.noResults", { query }) : t("search.noPages")}
              </div>
            )}
            {groups.sections.map((sec) => (
              <div
                key={sec.group}
                role="group"
                aria-label={t(GROUP_LABEL[sec.group])}
              >
                <div className="sp-section">{t(GROUP_LABEL[sec.group])}</div>
                {sec.rows.map(renderRow)}
              </div>
            ))}
          </div>

          {previewOn && (
            <div className="sp-preview">
              {selectedPage ? (
                <div className="sp-preview__card">
                  {hasCover && (
                    <div
                      className="sp-preview__cover"
                      style={{
                        background: coverBackground(selectedPage.cover),
                      }}
                    />
                  )}
                  <div className="sp-preview__tools">
                    {!selectedPage.sourceId && !selectedEntry?.foreign && (
                      <button
                        type="button"
                        className="sp-preview__tool"
                        aria-label={t("search.copyLink")}
                        title={
                          linkCopied ? t("search.copied") : t("search.copyLink")
                        }
                        onClick={() => copyLink(selectedPage)}
                      >
                        <Icon name="link" size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="sp-preview__tool"
                      aria-label={t("search.openPage")}
                      title={t("search.openPage")}
                      onClick={() =>
                        open(selectedPage, undefined, selectedEntry?.foreign)
                      }
                    >
                      <Icon name="arrow" size={14} />
                    </button>
                  </div>

                  <div
                    className={`sp-preview__body${hasCover ? " sp-preview__body--under-cover" : ""}`}
                  >
                    {selectedPage.cover?.iconName && (
                      <div className="sp-preview__icon">
                        <PageItemIcon
                          cover={selectedPage.cover}
                          styles={{ width: 44, height: 44, fontSize: 44 }}
                        />
                      </div>
                    )}
                    {breadcrumb && (
                      <div className="sp-preview__crumbs">{breadcrumb}</div>
                    )}
                    <div className="sp-preview__title">
                      {selectedPage.title || t("page.untitled")}
                    </div>
                    <div className="sp-preview__content">
                      {previewContent !== undefined ? (
                        <PreviewBlocks
                          content={previewContent ?? { type: "doc" }}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="sp-preview__placeholder">
                  {t("search.previewEmpty")}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="sp-footer">
          <span className="sp-hint">
            <kbd className="sp-kbd">{isMac() ? "⌘" : "Ctrl"}</kbd>
            <kbd className="sp-kbd">↵</kbd> {t("search.hintOpenNewTab")}
          </span>
          <span className="sp-footer__spacer" />
          <button
            type="button"
            className={`sp-icon-btn${showFilters || titlesOnly ? " sp-icon-btn--on" : ""}`}
            aria-label={t("search.filtersToggle")}
            aria-pressed={showFilters}
            title={t("search.filtersToggle")}
            onClick={() => setShowFilters((v) => !v)}
          >
            <Icon name="sliders" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
