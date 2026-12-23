import {
  useState,
  useMemo,
  useCallback,
  memo,
  type CSSProperties,
  type ReactNode,
  useEffect,
} from "react";
import { Pencil, Trash2, EyeOff, Layout } from "src/components/icons";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  DragOverlay,
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type {
  Page,
  PageCategory,
  PageTreeNode,
  ID,
  Teamspace,
  Group,
} from "src/types";
import { PageItem } from "../../pages/page-item/page-item";
import "./sidebar-sections.scss";
import "./sidebar-tree.scss";
import {
  Section,
  SectionMenuItem,
  SectionMenuLabel,
  SectionMenuSeparator,
} from "./section";
import { useLibrary } from "../../pages/library/library-context";
import { useTranslation } from "react-i18next";
import {
  applySectionSort,
  buildCategoryByPageId,
  DEFAULT_PAGE_SECTIONS,
  getSortMode,
  isPageSection,
  reorderScope,
  scopeKeyForChildren,
  scopeKeyForRoots,
  useCustomOrder,
  useSectionOrder,
  useSectionSortModes,
  type SidebarSectionKey,
  type SortMode,
} from "../hooks/use-sidebar-order";
import { PageRowSkeleton } from "../skeletons";
import { useCurrentPerson } from "src/hooks/use-session";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useTouchOnly } from "src/hooks/use-touch-only";
import { useActivePageState } from "../../pages/context/active-page-context";
import { useEditablePageIds } from "src/hooks/use-editable-pages";
import { useChatRooms } from "src/hooks/use-chat";
import { useHiddenSections } from "../hooks/use-hidden-sections";
import { useEditorLayoutActions } from "../context/editor-layout-context";
import { RoomsSection } from "../../chat/rooms-section";
import { SbPlusIcon } from "src/components/tiptap-icons/sidebar-icons";
import { useCanAddPageUnder } from "src/hooks/use-can-add-page-under";
import { useCurrentSpace } from "src/hooks/use-current-space";

type DropZone = "before" | "after" | "inside";

type DropTarget =
  | { kind: "page"; pageId: ID; zone: DropZone }
  | { kind: "section"; category: PageCategory }
  | null;

const SECTION_DRAG_PREFIX = "section-drag:";

const isSectionId = (id: string | number) =>
  typeof id === "string" &&
  (id.startsWith("section:") || id.startsWith("section-header:"));

const treeCollisionDetection: CollisionDetection = (args) => {
  const pointer = pointerWithin(args);
  const collisions = pointer.length ? pointer : rectIntersection(args);
  const pageHit = collisions.find((c) => !isSectionId(c.id));
  return pageHit ? [pageHit] : collisions;
};

// A page opened from a flat list (Recent) — the tree doesn't reveal it, so
// a sub-page there doesn't expand its parents. Set on that row's click,
// read once by the reveal effect when the page becomes active.
let noRevealPageId: ID | null = null;

export interface SidebarTreeProps {
  tree: Record<PageCategory, PageTreeNode[]>;
  teamspaces: Teamspace[];
  groups: Group[];
  onMovePage: (args: {
    pageId: ID;
    newParentId: ID | null;
    category?: PageCategory;
  }) => void;
  onAddPageToSection?: (category: PageCategory) => void;
  onRenameSection?: (category: PageCategory) => void;
  onDeleteSection?: (category: PageCategory) => void;
  onHideSection?: (section: SidebarSectionKey) => void;
  /** Opens the New room modal (the Rooms section's "+"). */
  onAddRoom?: () => void;
  isLoading?: boolean;
  sections?: SidebarSectionKey[];
  sectionLabels?: Partial<Record<PageCategory, string>>;
  flattenRootsOf?: PageCategory[];
  flatSections?: PageCategory[];
  canReorganize?: (page: Page) => boolean;
}

/** A teamspace's own page: top level of the Teamspaces section. Pages can be
 *  dropped INTO it; it isn't dragged into other pages (that broke the
 *  teamspace — moving a teamspace to another workspace is done from
 *  Settings → Teamspaces), and nothing else may sit beside it. */
const isTeamspaceRoot = (page: Page) =>
  page.parentId == null && page.category === "Teamspaces";

function collectSubtreeIds(
  node: PageTreeNode,
  acc: Set<ID> = new Set(),
): Set<ID> {
  acc.add(node.page.id);
  for (const c of node.children) collectSubtreeIds(c, acc);
  return acc;
}

// ── Recursive tree row ─────────────────────────────────────────────────────
function TreeRow({
  node,
  depth,
  expandedIds,
  onToggleExpand,
  dropTarget,
  activeId,
  canEdit,
  reorganize,
}: {
  node: PageTreeNode;
  depth: number;
  expandedIds: Set<ID>;
  onToggleExpand: (id: ID) => void;
  dropTarget: DropTarget;
  activeId: ID | null;
  canEdit: (page: Page) => boolean;
  reorganize: (page: Page) => boolean;
}) {
  const { t } = useTranslation();
  const page = node.page;
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(page.id);

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
  } = useDraggable({ id: page.id, disabled: !reorganize(page) });
  const { setNodeRef: setDropRef } = useDroppable({ id: page.id });

  const setRefs = useCallback(
    (el: HTMLElement | null) => {
      setDragRef(el);
      setDropRef(el);
    },
    [setDragRef, setDropRef],
  );

  const isDragging = activeId === page.id;

  const zone =
    dropTarget?.kind === "page" && dropTarget.pageId === page.id
      ? dropTarget.zone
      : null;

  const rowStyle: CSSProperties = {
    paddingLeft: depth * TREE_INDENT,
    opacity: isDragging ? 0.3 : 1,
    position: "relative",
  };

  return (
    <>
      <div
        ref={setRefs}
        className={[
          "sidebar-tree__row",
          hasChildren && "sidebar-tree__row--has-children",
          zone === "inside" && "sidebar-tree__row--nest",
        ]
          .filter(Boolean)
          .join(" ")}
        style={rowStyle}
        {...attributes}
        {...listeners}
      >
        {zone === "before" && (
          <div className="sidebar-tree__line sidebar-tree__line--top" />
        )}
        {zone === "after" && (
          <div className="sidebar-tree__line sidebar-tree__line--bottom" />
        )}

        <div className="sidebar-tree__item">
          <PageItem
            page={page}
            depth={0}
            topLevel={depth === 0}
            expanded={isExpanded}
            onToggleExpand={onToggleExpand}
            canEditContent={canEdit(page)}
            showTeamspaceBadge={depth === 0}
          />
        </div>
      </div>

      {isExpanded && (
        <div className="sidebar-tree__children">
          {hasChildren ? (
            node.children.map((child) => (
              <TreeRow
                key={child.page.id}
                node={child}
                depth={depth + 1}
                expandedIds={expandedIds}
                onToggleExpand={onToggleExpand}
                dropTarget={dropTarget}
                activeId={activeId}
                canEdit={canEdit}
                reorganize={reorganize}
              />
            ))
          ) : (
            <div
              className="sidebar-tree__empty-leaf"
              style={{
                paddingLeft: (depth + 1) * TREE_INDENT + 6,
                paddingTop: 3,
                paddingBottom: 3,
                fontSize: 12.5,
                color:
                  "color-mix(in srgb, var(--tt-text-primary) 42%, transparent)",
                userSelect: "none",
              }}
            >
              {t("ui.noPagesInside")}
            </div>
          )}
        </div>
      )}
    </>
  );
}

// How far each level of the page tree is set in, as in Notion: a child's icon
// sits a little right of its parent's, not past it.
const TREE_INDENT = 10;

// A section with no pages (a new workspace's Private, an empty teamspace):
// one muted "Add a page" row, shaped like a page row, as in Notion.
function SidebarTreeEmpty({ onNewPage }: { onNewPage?: () => void }) {
  const { t } = useTranslation();
  if (!onNewPage) return null;
  return (
    <button type="button" className="sidebar-tree__add-row" onClick={onNewPage}>
      <span className="sidebar-tree__add-row-icon" aria-hidden>
        <SbPlusIcon size={18} />
      </span>
      {t("sidebar.empty.add", "Add a page")}
    </button>
  );
}

const CATEGORY_TRANSLATION_MAP: Record<PageCategory, string> = {
  Drafts: "section.drafts",
  Recent: "section.recent",
  Favorites: "section.favorites",
  Shared: "section.shared",
  Private: "section.private",
  Teamspaces: "section.teamspaces",
  Template: "section.template",
};

function TreeSection({
  category,
  topLevel,
  expandedIds,
  onToggleExpand,
  dropTarget,
  activeId,
  collapsed,
  onToggleCollapse,
  onAddPage,
  onRename,
  onDelete,
  onHide,
  sortMode,
  onSetSortMode,
  isLoading,
  canEdit,
  labelOverride,
  flatten,
  flat,
  allowSectionPrefs,
  reorganize,
}: {
  category: PageCategory;
  topLevel: PageTreeNode[];
  expandedIds: Set<ID>;
  onToggleExpand: (id: ID) => void;
  dropTarget: DropTarget;
  activeId: ID | null;
  collapsed: boolean;
  onToggleCollapse: (category: PageCategory) => void;
  onAddPage?: (c: PageCategory) => void;
  onRename?: (c: PageCategory) => void;
  onDelete?: (c: PageCategory) => void;
  onHide?: (c: SidebarSectionKey) => void;
  sortMode: SortMode;
  onSetSortMode: (category: PageCategory, mode: SortMode) => void;
  isLoading?: boolean;
  canEdit: (page: Page) => boolean;
  labelOverride?: string;
  flatten: boolean;
  flat: boolean;
  allowSectionPrefs: boolean;
  reorganize: (page: Page) => boolean;
}) {
  const { setNodeRef: setBodyRef } = useDroppable({
    id: `section:${category}`,
  });
  const { setNodeRef: setHeaderRef } = useDroppable({
    id: `section-header:${category}`,
  });

  const isSectionDrop =
    dropTarget?.kind === "section" && dropTarget.category === category;

  const { setActiveTab } = useLibrary();

  const onLibraryClick = useCallback(() => {
    if (category === "Template" || category === "Recent") return;
    setActiveTab(category);
  }, [setActiveTab, category]);

  const onAddClick = useCallback(
    () => (category === "Recent" ? undefined : onAddPage?.(category)),
    [onAddPage, category],
  );

  // In an owners-only teamspace, only owners can add pages.
  const space = useCurrentSpace();
  const canAddTop = useCanAddPageUnder(
    space.kind === "teamspace" ? space.id : null,
  );

  const { t } = useTranslation();

  const { setCustomizeSidebarOpen } = useEditorLayoutActions();

  const menu = useMemo(() => {
    if (flat) return undefined;
    return (
      <>
        <SectionMenuLabel>{t("ui.orderBy")}</SectionMenuLabel>
        <SectionMenuItem
          label={t("ui.sortRecent")}
          selected={sortMode === "recent"}
          closeOnClick={false}
          onClick={() => onSetSortMode(category, "recent")}
        />
        <SectionMenuItem
          label={t("ui.sortCustom")}
          selected={sortMode === "custom"}
          closeOnClick={false}
          onClick={() => onSetSortMode(category, "custom")}
        />
        {allowSectionPrefs && (
          <>
            <SectionMenuSeparator />
            {onRename && (
              <SectionMenuItem
                icon={<Pencil size={16} />}
                label={t("actions.rename")}
                onClick={() => onRename(category)}
              />
            )}
            <SectionMenuItem
              icon={<EyeOff size={16} />}
              label={t("ui.hideSection")}
              onClick={() => onHide?.(category)}
            />
            <SectionMenuSeparator />
            <SectionMenuItem
              icon={<Layout size={16} />}
              label={t("ui.customizeSidebar")}
              onClick={() => setCustomizeSidebarOpen?.(true)}
            />
            {onDelete && (
              <SectionMenuItem
                danger
                icon={<Trash2 size={16} />}
                label={t("actions.delete")}
                onClick={() => onDelete(category)}
              />
            )}
          </>
        )}
      </>
    );
  }, [
    t,
    flat,
    sortMode,
    category,
    onSetSortMode,
    onRename,
    onHide,
    onDelete,
    setCustomizeSidebarOpen,
    allowSectionPrefs,
  ]);

  const onToggleCollapseMemo = useCallback(
    () => onToggleCollapse(category),
    [onToggleCollapse, category],
  );

  const rows = flatten ? topLevel.flatMap((n) => n.children) : topLevel;

  return (
    <Section
      label={labelOverride ?? t(CATEGORY_TRANSLATION_MAP[category]) ?? category}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapseMemo}
      headerRef={setHeaderRef}
      bodyRef={setBodyRef}
      dropActive={isSectionDrop}
      onAddClick={canAddTop ? onAddClick : undefined}
      addLabel={t("ui.newPageIn", {
        section: labelOverride ?? t(CATEGORY_TRANSLATION_MAP[category]),
      })}
      menuLabel={t("ui.sectionOptions", {
        section: labelOverride ?? t(CATEGORY_TRANSLATION_MAP[category]),
      })}
      hasLibrary={true}
      onLibraryClick={onLibraryClick}
      menu={menu}
    >
      {isLoading ? (
        Array.from({ length: 4 }).map((_, i) => (
          <PageRowSkeleton key={i} index={i} />
        ))
      ) : flat ? (
        rows.map((node) => (
          // Opened from a flat list (Recent): leave the tree as it is.
          <div
            key={node.page.id}
            style={{ display: "contents" }}
            onClickCapture={() => {
              noRevealPageId = node.page.id;
            }}
          >
            <PageItem
              page={node.page}
              depth={0}
              disableActive={false}
              showChevron={false}
              canEditContent={canEdit(node.page)}
              showTeamspaceBadge
            />
          </div>
        ))
      ) : rows.length === 0 ? (
        <SidebarTreeEmpty
          onNewPage={
            category === "Recent" || !canAddTop ? undefined : onAddClick
          }
        />
      ) : (
        rows.map((node) => (
          <TreeRow
            key={node.page.id}
            node={node}
            depth={0}
            expandedIds={expandedIds}
            onToggleExpand={onToggleExpand}
            dropTarget={dropTarget}
            activeId={activeId}
            canEdit={canEdit}
            reorganize={reorganize}
          />
        ))
      )}
    </Section>
  );
}

function SectionDragWrapper({
  sectionKey,
  children,
}: {
  sectionKey: SidebarSectionKey;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `${SECTION_DRAG_PREFIX}${sectionKey}` });

  return (
    <div
      ref={setNodeRef}
      style={{
        position: "relative",
        width: "100%",
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        zIndex: isDragging ? 1 : undefined,
      }}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  );
}

const EMPTY_NODES: PageTreeNode[] = [];

export const SidebarTree = memo(function SidebarTree({
  tree,
  onMovePage,
  onAddPageToSection,
  onRenameSection,
  onDeleteSection,
  onHideSection,
  onAddRoom,
  isLoading,
  sections,
  sectionLabels,
  flattenRootsOf,
  flatSections,
  canReorganize,
}: SidebarTreeProps) {
  const { person } = useCurrentPerson();
  const personId = person?.id;

  // No dragging on a phone or any touch-only screen: a finger moving over
  // the list is a scroll, and it picked rows and sections up by mistake.
  const isMobile = useIsMobile();
  const touchOnly = useTouchOnly();
  const noDrag = isMobile || touchOnly;

  // Rooms you've joined in the current space (the hook scopes to the space).
  const { rooms } = useChatRooms();
  const joinedRooms = useMemo(
    () => rooms.filter((r) => r.members.some((m) => m.personId === personId)),
    [rooms, personId],
  );

  const reorganize = useCallback(
    (page: Page) =>
      canReorganize
        ? canReorganize(page)
        : personId != null && page.ownerId === personId,
    [canReorganize, personId],
  );

  // What can be picked up: never a teamspace's own page.
  const draggable = useCallback(
    (page: Page) => !noDrag && !isTeamspaceRoot(page) && reorganize(page),
    [reorganize, noDrag],
  );

  const flatSet = useMemo(
    () => new Set<PageCategory>(["Recent", ...(flatSections ?? [])]),
    [flatSections],
  );

  // Page sections only — Rooms has no page tree.
  const treeCategories = useMemo(
    () =>
      Array.from(
        new Set<PageCategory>([
          ...DEFAULT_PAGE_SECTIONS,
          ...(sections ?? []).filter(isPageSection),
        ]),
      ),
    [sections],
  );

  const [sortModeByCategory, setSortModeByCategory] = useSectionSortModes();
  const [customOrder, setCustomOrder] = useCustomOrder();
  const [sectionOrder, setSectionOrder] = useSectionOrder();

  const setSortModeForCategory = useCallback(
    (category: PageCategory, mode: SortMode) => {
      setSortModeByCategory((prev) => ({ ...prev, [category]: mode }));
    },
    [setSortModeByCategory],
  );

  const categoryByPageId = useMemo(() => buildCategoryByPageId(tree), [tree]);

  const sortedTree = useMemo(() => {
    const result = {} as Record<PageCategory, PageTreeNode[]>;
    for (const category of treeCategories) {
      const mode = getSortMode(sortModeByCategory, category);
      result[category] = applySectionSort(
        tree[category] ?? [],
        category,
        mode,
        customOrder,
      );
    }
    return result;
  }, [tree, sortModeByCategory, customOrder, treeCategories]);

  const [activeId, setActiveId] = useState<ID | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const [expandedIds, setExpandedIds] = useState<Set<ID>>(new Set());
  const [hidden, toggleHidden] = useHiddenSections();
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(
    new Set(),
  );

  const nodeById = useMemo(() => {
    const m = new Map<ID, PageTreeNode>();
    const walk = (nodes: PageTreeNode[]) => {
      for (const n of nodes) {
        m.set(n.page.id, n);
        if (n.children.length) walk(n.children);
      }
    };
    for (const cat of treeCategories) {
      if (flatSet.has(cat)) walk(sortedTree[cat] ?? []);
    }
    for (const cat of treeCategories) {
      if (!flatSet.has(cat)) walk(sortedTree[cat] ?? []);
    }
    return m;
  }, [sortedTree, treeCategories, flatSet]);

  const editableIds = useEditablePageIds(nodeById.size);
  const canEdit = useCallback(
    (page: Page) =>
      (personId != null && page.ownerId === personId) ||
      editableIds.has(page.id),
    [personId, editableIds],
  );

  const pointerSensor = useSensor(PointerSensor, {
    activationConstraint: { distance: 4 },
  });
  const sensors = useSensors(...(noDrag ? [] : [pointerSensor]));

  // Refused drops: dragging a teamspace's own page, or putting a page at the
  // top of "Teamspaces" beside the teamspaces (a fake teamspace). Dropping a
  // page ONTO a teamspace moves it into that teamspace. Inside a teamspace
  // the section is flattened, so a drop on it means "into this teamspace".
  const isAllowedDrop = useCallback(
    (activePageId: ID, target: DropTarget): boolean => {
      if (!target) return false;
      const moving = nodeById.get(activePageId)?.page;
      if (moving && isTeamspaceRoot(moving)) return false;
      if (target.kind === "section") {
        return (
          target.category !== "Teamspaces" ||
          (flattenRootsOf?.includes("Teamspaces") ?? false)
        );
      }
      if (target.zone === "inside") return true;
      const over = nodeById.get(target.pageId)?.page;
      return !(over && isTeamspaceRoot(over));
    },
    [nodeById, flattenRootsOf],
  );

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id));
  };

  const onDragOver = (e: DragOverEvent) => {
    const { over, active, activatorEvent } = e;
    if (!over) {
      setDropTarget(null);
      return;
    }
    const activeIdStr = String(active.id);
    const overId = over.id;

    if (activeIdStr.startsWith(SECTION_DRAG_PREFIX)) return;

    // Show a drop indicator only where the drop will be accepted.
    const offer = (next: DropTarget) =>
      setDropTarget(next && isAllowedDrop(activeIdStr, next) ? next : null);

    if (typeof overId === "string" && isSectionId(overId)) {
      const category = (
        overId.startsWith("section:")
          ? overId.slice("section:".length)
          : overId.slice("section-header:".length)
      ) as PageCategory;
      offer(flatSet.has(category) ? null : { kind: "section", category });
      return;
    }

    const overPageId = String(overId);
    const activePageId = activeIdStr;

    const activeNode = nodeById.get(activePageId);
    if (activeNode) {
      const subtree = collectSubtreeIds(activeNode);
      if (subtree.has(overPageId)) {
        const overNode = nodeById.get(overPageId);
        if (
          overNode &&
          overNode.page.parentId == null &&
          !flatSet.has(overNode.page.category)
        ) {
          offer({ kind: "section", category: overNode.page.category });
        } else {
          setDropTarget(null);
        }
        return;
      }
    }

    const rect = over.rect;
    const pointerY =
      (activatorEvent as PointerEvent | undefined)?.clientY != null
        ? (activatorEvent as PointerEvent).clientY + e.delta.y
        : rect.top + rect.height / 2;

    const offset = pointerY - rect.top;
    const third = rect.height / 3;
    let zone: DropZone;
    if (offset < third) zone = "before";
    else if (offset > rect.height - third) zone = "after";
    else zone = "inside";

    offer({ kind: "page", pageId: overPageId, zone });
  };

  const persistOrderIfCustom = useCallback(
    (
      newParentId: ID | null,
      destCategory: PageCategory,
      movedId: ID,
      targetId: ID | null,
      position: "before" | "after" | "end",
    ) => {
      const mode = getSortMode(sortModeByCategory, destCategory);
      if (mode !== "custom") return;

      const scopeKey =
        newParentId == null
          ? scopeKeyForRoots(destCategory)
          : scopeKeyForChildren(newParentId);

      const currentSiblings =
        newParentId == null
          ? (sortedTree[destCategory] ?? [])
          : (nodeById.get(newParentId)?.children ?? []);
      const currentIds = currentSiblings.map((n) => n.page.id);

      const newOrder = reorderScope(currentIds, movedId, targetId, position);
      setCustomOrder((prev) => ({ ...prev, [scopeKey]: newOrder }));
    },
    [sortModeByCategory, sortedTree, nodeById, setCustomOrder],
  );

  const onDragEnd = (e: DragEndEvent) => {
    const activeIdStr = String(e.active.id);
    const overId = e.over ? String(e.over.id) : null;

    setActiveId(null);
    setDropTarget(null);

    if (activeIdStr.startsWith(SECTION_DRAG_PREFIX)) {
      if (!overId || !overId.startsWith(SECTION_DRAG_PREFIX)) return;
      const moved = activeIdStr.slice(
        SECTION_DRAG_PREFIX.length,
      ) as SidebarSectionKey;
      const overKey = overId.slice(
        SECTION_DRAG_PREFIX.length,
      ) as SidebarSectionKey;
      if (moved === overKey) return;
      setSectionOrder((prev) => {
        const from = prev.indexOf(moved);
        const to = prev.indexOf(overKey);
        if (from === -1 || to === -1) return prev;
        return arrayMove(prev, from, to);
      });
      return;
    }

    const target = dropTarget;
    const pageId = activeIdStr;
    if (!target || !isAllowedDrop(pageId, target)) return;

    if (target.kind === "section") {
      if (flatSet.has(target.category)) return;

      const flatRoot = flattenRootsOf?.includes(target.category)
        ? sortedTree[target.category]?.[0]
        : undefined;
      if (flatRoot) {
        if (flatRoot.page.id === pageId) return;
        onMovePage({ pageId, newParentId: flatRoot.page.id });
        persistOrderIfCustom(
          flatRoot.page.id,
          target.category,
          pageId,
          null,
          "end",
        );
        return;
      }

      onMovePage({ pageId, newParentId: null, category: target.category });
      persistOrderIfCustom(null, target.category, pageId, null, "end");
      setCollapsedSections((s) => {
        if (!s.has(target.category)) return s;
        const n = new Set(s);
        n.delete(target.category);
        return n;
      });
      return;
    }

    const overNode = nodeById.get(target.pageId);
    if (!overNode) return;
    const overPage = overNode.page;

    if (overPage.id === pageId) {
      if (overPage.parentId == null) {
        onMovePage({
          pageId,
          newParentId: null,
          category: overPage.category,
        });
      }
      return;
    }

    if (target.zone === "inside") {
      // Into your own pages, or into any teamspace you can see (members can
      // move pages into their teamspaces, not only its creator).
      if (!reorganize(overPage) && !isTeamspaceRoot(overPage)) return;
      onMovePage({ pageId, newParentId: target.pageId });
      const destCategory = categoryByPageId.get(target.pageId);
      if (destCategory) {
        persistOrderIfCustom(target.pageId, destCategory, pageId, null, "end");
      }
      setExpandedIds((s) => new Set(s).add(target.pageId));
    } else {
      const isTopLevel = overPage.parentId == null;
      onMovePage({
        pageId,
        newParentId: overPage.parentId ?? null,
        ...(isTopLevel ? { category: overPage.category } : {}),
      });
      const destCategory = isTopLevel
        ? overPage.category
        : categoryByPageId.get(overPage.parentId!);
      if (destCategory) {
        persistOrderIfCustom(
          overPage.parentId ?? null,
          destCategory,
          pageId,
          overPage.id,
          target.zone,
        );
      }
    }
  };

  const onToggleExpand = useCallback(
    (id: ID) =>
      setExpandedIds((s) => {
        const n = new Set(s);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      }),
    [],
  );

  const { activePageId } = useActivePageState();

  useEffect(() => {
    if (activePageId == null) return;

    // Opened from Recent: don't expand its parents or open its section.
    const skip = noRevealPageId === activePageId;
    noRevealPageId = null;
    if (skip) return;

    const node = nodeById.get(activePageId);
    if (!node) return;

    const ancestors: ID[] = [];
    let cur: PageTreeNode | undefined = node;
    while (cur && cur.page.parentId != null) {
      const parent = nodeById.get(cur.page.parentId);
      if (!parent) break;
      ancestors.push(parent.page.id);
      cur = parent;
    }

    if (ancestors.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setExpandedIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const id of ancestors) {
          if (!next.has(id)) {
            next.add(id);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    const category = categoryByPageId.get(activePageId);
    if (category != null) {
      setCollapsedSections((prev) => {
        if (!prev.has(category)) return prev;
        const next = new Set(prev);
        next.delete(category);
        return next;
      });
    }
  }, [activePageId, nodeById, categoryByPageId]);

  const onToggleCollapse = useCallback(
    (key: string) =>
      setCollapsedSections((s) => {
        const n = new Set(s);
        if (n.has(key)) n.delete(key);
        else n.add(key);
        return n;
      }),
    [],
  );

  const handleHide = useCallback(
    (key: SidebarSectionKey) => {
      toggleHidden(key);
      onHideSection?.(key);
    },
    [toggleHidden, onHideSection],
  );

  const onSetSortMode = useCallback(
    (category: PageCategory, mode: SortMode) =>
      setSortModeForCategory(category, mode),
    [setSortModeForCategory],
  );

  const fixedSections = sections != null;
  const activeNode = activeId != null ? nodeById.get(activeId) : null;
  const isDraggingSection = activeId?.startsWith(SECTION_DRAG_PREFIX) ?? false;

  const candidateSections: SidebarSectionKey[] = fixedSections
    ? sections
    : sectionOrder.filter((key) => !hidden.has(key));
  const nonEmptySections = candidateSections.filter((key) =>
    key === "Rooms"
      ? joinedRooms.length > 0
      : isLoading || (tree[key]?.length ?? 0) > 0,
  );
  // Nothing to list yet (a new workspace): keep Private, which shows the
  // empty state, so the tree's place isn't blank.
  const visibleSections = useMemo<SidebarSectionKey[]>(
    () =>
      nonEmptySections.length === 0 && !fixedSections
        ? ["Private"]
        : nonEmptySections,
    [nonEmptySections, fixedSections],
  );

  const sectionItems = useMemo(
    () =>
      fixedSections
        ? []
        : visibleSections.map((k) => `${SECTION_DRAG_PREFIX}${k}`),
    [fixedSections, visibleSections],
  );

  const renderSection = (key: SidebarSectionKey) =>
    key === "Rooms" ? (
      <RoomsSection
        rooms={joinedRooms}
        collapsed={collapsedSections.has("Rooms")}
        onToggleCollapse={() => onToggleCollapse("Rooms")}
        onAddRoom={onAddRoom}
        onHide={() => handleHide("Rooms")}
        allowSectionPrefs={!fixedSections}
      />
    ) : (
      <TreeSection
        category={key}
        topLevel={sortedTree[key] ?? EMPTY_NODES}
        expandedIds={expandedIds}
        onToggleExpand={onToggleExpand}
        dropTarget={dropTarget}
        activeId={activeId}
        collapsed={collapsedSections.has(key)}
        onToggleCollapse={onToggleCollapse}
        onAddPage={onAddPageToSection}
        onRename={onRenameSection}
        onDelete={onDeleteSection}
        onHide={handleHide}
        sortMode={getSortMode(sortModeByCategory, key)}
        onSetSortMode={onSetSortMode}
        isLoading={isLoading}
        canEdit={canEdit}
        labelOverride={sectionLabels?.[key]}
        flatten={flattenRootsOf?.includes(key) ?? false}
        flat={flatSet.has(key)}
        allowSectionPrefs={!fixedSections}
        reorganize={draggable}
      />
    );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={treeCollisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setDropTarget(null);
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <SortableContext
          items={sectionItems}
          strategy={verticalListSortingStrategy}
        >
          {visibleSections.map((key) =>
            fixedSections || noDrag ? (
              <div key={key} style={{ width: "100%" }}>
                {renderSection(key)}
              </div>
            ) : (
              <SectionDragWrapper key={key} sectionKey={key}>
                {renderSection(key)}
              </SectionDragWrapper>
            ),
          )}
        </SortableContext>
      </div>

      <DragOverlay>
        {isDraggingSection && activeId ? (
          <div
            style={{
              padding: "6px 12px",
              borderRadius: "var(--tt-radius-md)",
              background: "var(--tt-card-bg-color)",
              border: "0.5px solid var(--tt-border-color)",
              boxShadow: "0 6px 20px rgba(0,0,0,0.18)",
              fontSize: 13,
              fontWeight: 500,
              color: "var(--tt-text-primary)",
              opacity: 0.7,
            }}
          >
            {activeId.slice(SECTION_DRAG_PREFIX.length)}
          </div>
        ) : activeNode ? (
          <div className="sidebar-drag-overlay" style={{ opacity: 0.7 }}>
            <PageItem
              page={activeNode.page}
              canEditContent={canEdit(activeNode.page)}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
});
