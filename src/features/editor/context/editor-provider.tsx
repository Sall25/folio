import { useEffect, useRef, useMemo, type ReactNode } from "react";
import { Editor, useEditor, type Extensions } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import type { Doc as YDoc } from "yjs";
import type { HocuspocusProvider } from "@hocuspocus/provider";
import { useEditorExtensions } from "../hooks/use-editor-extensions";
import { EditorContext } from "@tiptap/react";
import { EditorRefsContext } from "./editor-refs-context";
import type { EditorExtensionRefs } from "./editor-extension-refs";
import { useWhyDidYouRender } from "src/lib/useWhyDidYouRender";
import { useActivePageState } from "../../pages/context/active-page-context";
import type { Transaction } from "@tiptap/pm/state";
import { usePatchPage } from "src/hooks/use-patch-page";
import { patchPage } from "src/api/pages";
import { useDebouncedCallback } from "use-debounce";
import { useDataSources } from "src/hooks/use-data-sources";
import type { DataSource, Page } from "src/types";
import { useCollabDoc } from "../hooks/use-collab-doc";
import { useCurrentPerson } from "src/hooks/use-session";
import { EditorSyncContext } from "./editor-sync-context";
import { useCreatePage } from "src/hooks/use-create-page";
import { makePage } from "src/utils/make-page";
import { useScrollToPendingTarget } from "../../inbox/inbox-panel";
import { useRoleEditing } from "../hooks/use-role-editing";
import { useCopyOf } from "../hooks/use-copy-of";
import { CollabProviderContext } from "./collab-provider-context";
import { colorForPersonId } from "src/lib/person-color";
import { useSyncDocTitle } from "../utils/doc-title";
import { clearActiveEditor, setActiveEditor } from "./active-editor-store";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import {
  NewPageStarterExtension,
  RESTRUCTURE_META,
} from "../new-page-starter/new-page-starter-extension";
import { useMentionData } from "src/components/tiptap-ui/mention-menu/use-mention-data";
import { isCreatedHere } from "src/lib/local-pages";
import {
  canWriteSkeleton,
  holdsOnlySkeleton,
  isBlankDoc,
  skeletonContent,
  withTitle,
} from "../first-version";

// Exactly the array type useEditorExtensions produces — derived so it can't
// drift from the real return, whatever member types are in it (one of them
// is typed `() => Element | null`, which the stock `Extensions` type
// rejects; this doesn't).
type EditorExtensions = ReturnType<typeof useEditorExtensions>["extensions"];

interface StructuredPageGuardStorage {
  isStructuredActivePage: () => boolean;
}

declare module "@tiptap/core" {
  interface Storage {
    structuredPageGuard: StructuredPageGuardStorage;
  }
}

// ── Structured (database) page guard ──────────────────────────────────────
// Unchanged from before — this operates on ProseMirror transactions, which
// exist identically whether the doc is backed by Yjs or not.
const TRANSIENT_TOP_LEVEL = new Set<string>(["recordPropertyPanel"]);

function structuralTypes(doc: ProseMirrorNode): string[] {
  const types: string[] = [];
  doc.forEach((n) => {
    if (!TRANSIENT_TOP_LEVEL.has(n.type.name)) types.push(n.type.name);
  });
  return types;
}

function sameStructure(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function getTitleChange(
  editor: Editor,
  transaction: Transaction,
): { changed: boolean; text: string | null } {
  if (!transaction.docChanged) return { changed: false, text: null };
  const { $from } = editor.state.selection;
  const node = $from.node();
  if (node.type.name === "title") {
    return { changed: true, text: node.textContent };
  }
  return { changed: false, text: null };
}

const EDITOR_ATTRIBUTES = {
  autocomplete: "off",
  autocorrect: "off",
  autocapitalize: "off",
  spellcheck: "false",
  "aria-label": "Main content area, start typing to enter text.",
  class: "simple-editor",
};

// ── Inner instance — one per page, remounted via `key` on page change ─────
// Owns the actual useEditor() call. Recreated from scratch whenever the
// page (and therefore the Y.Doc) changes, since Collaboration binds to one
// specific Y.Doc for the lifetime of the editor instance — there's no
// supported way to hot-swap it on a live editor.

interface EditorInstanceProps {
  page: Page;
  isDbPage: boolean;
  ydoc: YDoc | null;
  provider: HocuspocusProvider;
  baseExtensions: EditorExtensions;
  refsRef: React.RefObject<EditorExtensionRefs>;
  /** Open on your own copy of the page (you can only suggest), not the
   *  page: nothing here writes to the page itself. */
  isCopy: boolean;
  children: ReactNode;
}

function EditorInstance({
  page,
  isDbPage,
  isCopy,
  ydoc,
  provider,
  baseExtensions,
  refsRef,
  children,
}: EditorInstanceProps) {
  const { person } = useCurrentPerson();

  const frozenStructureRef = useRef<string[] | null>(null);
  const isStructuredRef = useRef(isDbPage);
  isStructuredRef.current = isDbPage;

  const guardExtensionRef = useRef<Extension | null>(null);
  if (!guardExtensionRef.current) {
    guardExtensionRef.current = Extension.create<
      unknown,
      StructuredPageGuardStorage
    >({
      name: "structuredPageGuard",
      addStorage() {
        return {
          isStructuredActivePage: () => isStructuredRef.current,
        };
      },
      addProseMirrorPlugins() {
        return [
          new Plugin({
            filterTransaction: (tr: Transaction) => {
              if (!tr.docChanged) return true;
              // A sanctioned restructure (a page just turned into a
              // database): let it through and make its result the baseline.
              if (tr.getMeta(RESTRUCTURE_META)) {
                frozenStructureRef.current = structuralTypes(tr.doc);
                return true;
              }
              if (!isStructuredRef.current) return true;
              const frozen = frozenStructureRef.current;
              if (!frozen) return true;
              return sameStructure(structuralTypes(tr.doc), frozen);
            },
          }),
        ];
      },
    });
  }

  const editor = useEditor({
    editorProps: { attributes: EDITOR_ATTRIBUTES },
    extensions: [
      ...baseExtensions,
      guardExtensionRef.current,
      NewPageStarterExtension,
      // Collaboration/CollaborationCaret bundle their own @tiptap/core copy,
      // which is nominally distinct from the app's even when structurally
      // identical — cast each to the app's extension type at the boundary.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Collaboration.configure({ document: ydoc }) as any,
      CollaborationCaret.configure({
        provider,
        user: {
          id: person?.id ?? null,
          name: person?.name ?? "Anonymous",
          color: person ? colorForPersonId(person.id) : "#999999",
          avatarUrl: person?.avatarUrl ?? null,
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      }) as any,
    ] as Extensions,
    shouldRerenderOnTransaction: false,
    // No `content` — Collaboration reads initial content from the Y.Doc,
    // which useCollabDoc has already seeded (or is genuinely empty/new).
  });
  // What the @ menu offers, ready before its first open.
  useMentionData(editor);

  // A page created on this device, opened before the server answered: the
  // server hasn't added its title yet (ensureTitle in hocuspocus-server), so
  // add the same skeleton here. It syncs up like any other edit once the
  // connection is back; the single-title rule drops the server's copy.
  //
  // Only into a document still empty, and only for a page whose content is
  // a title and empty lines: on a database's own page this raced the
  // server's seeding and the block was lost or ended up twice
  //  A page that has real content waits for it.
  useEffect(() => {
    if (!isCreatedHere(page.id)) return;

    const doc = editor.state.doc;
    if (!isBlankDoc(doc)) {
      // Content arrived without a title: add one rather than replace it.
      if (doc.firstChild?.type.name !== "title") {
        editor.commands.insertContentAt(0, {
          type: "title",
          content: page.title ? [{ type: "text", text: page.title }] : [],
        });
      }
      return;
    }
    if (!canWriteSkeleton(page.content)) return;
    editor.commands.setContent(skeletonContent(page.title));
  }, [editor, page.id, page.title, page.content]);

  // The rest of a new page's content (a database block) is put into the
  // shared document by the collab server the first time it loads the page.
  // When it can't — the page's row hadn't reached the database yet — the
  // document stays empty and the page looks blank. Once synced, the
  // server's copy is known to be empty and it won't seed this document
  // again, so writing the content here can't race it or land twice.
  useEffect(() => {
    if (!isCreatedHere(page.id)) return;
    if (canWriteSkeleton(page.content)) return; // the skeleton covers it
    const seed = () => {
      // Empty, or the title-and-empty-line skeleton the server writes for a
      // page whose row it couldn't read yet: the content replaces it,
      // keeping whatever title is on screen.
      const doc = editor.state.doc;
      if (!holdsOnlySkeleton(doc)) return;
      const shown =
        doc.firstChild?.type.name === "title" ? doc.firstChild.textContent : "";
      editor.commands.setContent(withTitle(page.content, shown || page.title));
    };
    if (provider.synced) {
      seed();
      return;
    }
    provider.on("synced", seed);
    return () => {
      provider.off("synced", seed);
    };
  }, [editor, provider, page.id, page.title, page.content]);

  // Editable, suggesting or read-only, by role.
  const { canEditContent, isLoading } = useRoleEditing(editor, page.id);

  // Renamed elsewhere (the sidebar) since it was last open → title block too.
  useSyncDocTitle(editor, page, canEditContent, isLoading);

  useScrollToPendingTarget(editor, page.id);

  // The slash menu's "Page": a link here, the open page stays.
  const { mutateAsync: createPage } = useCreatePage({ quiet: true });
  const { workspaceId } = useCurrentWorkspace();

  useEffect(() => {
    if (!editor || !person || !workspaceId) return;
    editor.commands.syncSlashCommandCtx({
      activePageId: page.id,
      setActivePageId: (id) => refsRef.current?.setActivePageId(id),
      addPageAsync: ({ title, parentId }) => {
        const newPage = makePage({
          title,
          parentId,
          ownerId: person.id,
          workspaceId,
        });
        return createPage(newPage);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, page.id, createPage, workspaceId]);

  // Baseline capture for the db-page structure guard.
  // ── CHANGED: no longer DELETES anything from the doc. ──
  // Deleting trailing paragraphs here mutated the shared Yjs doc at mount,
  // racing sync and destroying real structure (data loss). Any structural
  // normalization a db page needs must happen server-side in onLoadDocument,
  // where it runs once against authoritative content. Here we only READ the
  // synced structure as a baseline — we never write.
  useEffect(() => {
    if (!editor || !isDbPage) return;
    frozenStructureRef.current = structuralTypes(editor.state.doc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // EditorInstance already has isDbPage as a prop (line 125) and the ref (135-136).
  // Sync the paragraph extension's storage to it, per page.
  useEffect(() => {
    if (!editor) return;
    editor.storage.paragraph.isDatabasePage = isDbPage;
    // Lets CSS tell a database's own page apart (database-node.scss).
    editor.view.dom.classList.toggle("is-database-page", isDbPage);
  }, [editor, isDbPage]);

  // ── Autosave — title only. Content persistence is now Yjs/Hocuspocus's
  // job entirely; patching editor.getJSON() back to json-server would be
  // fighting the same data two systems both think they own.
  const latestTitleRef = useRef<string | null>(null);
  const { mutateAsync } = usePatchPage(({ id, patch }) => patchPage(id, patch));

  const saveTitle = useDebouncedCallback(
    () => {
      const title = latestTitleRef.current;
      if (title == null) return;
      latestTitleRef.current = null;
      mutateAsync({ id: page.id, patch: { title, updatedAt: Date.now() } });
    },
    1500,
    { maxWait: 2500 },
  );

  // Leaving the page with a title change still waiting → save it now, so
  // the column isn't left behind (it'd bring the old name back next time).
  useEffect(() => () => saveTitle.flush(), [saveTitle]);

  useEffect(() => {
    if (!editor) return;
    const update = ({
      editor,
      transaction,
    }: {
      editor: Editor;
      transaction: Transaction;
    }) => {
      // A copy's title is theirs to suggest, not the page's name.
      if (isCopy) return;
      const { changed, text } = getTitleChange(editor, transaction);
      if (changed) {
        latestTitleRef.current = text;
        saveTitle();
      }
    };
    editor.on("update", update);
    return () => {
      editor.off("update", update);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Let UI outside this provider (the page menu's Export) reach the editor.
  useEffect(() => {
    setActiveEditor(editor);
    return () => clearActiveEditor(editor);
  }, [editor]);

  return (
    <EditorContext.Provider value={{ editor }}>
      {children}
    </EditorContext.Provider>
  );
}

// ── Outer provider — stable across page navigation, owns refs/context,
// delegates the actual editor lifecycle to EditorInstance below.

export function EditorProvider({ children }: { children: ReactNode }) {
  const { /*activePageId,*/ activePage, isLoading } = useActivePageState();

  const refsRef = useRef<EditorExtensionRefs>({
    setTocContent: () => {},
    setActivePageId: () => {},
  });

  const { extensions } = useEditorExtensions(refsRef);

  const { data: dataSources } = useDataSources();
  const dbPageIds = useMemo(
    () => new Set(((dataSources as DataSource[]) ?? []).map((s) => s.pageId)),
    [dataSources],
  );

  // Someone who can only suggest edits their own copy of the page.
  const copyOf = useCopyOf(activePage?.id);
  const {
    ydoc,
    provider,
    isSynced,
    unavailableOffline,
    stalled,
    issue,
    retry,
  } = useCollabDoc(copyOf === undefined ? null : (activePage ?? null), {
    copyOf,
  });

  useWhyDidYouRender("editor-provider", {
    extensions,
    refsRef,
    dataSources,
    dbPageIds,
  });

  const isDbPage = !!activePage && dbPageIds.has(activePage.id);

  const ready = activePage && !isLoading && provider && isSynced;

  // Syncing = we have a page to show, but its collab doc isn't ready yet.
  // (No active page at all isn't "syncing" — that's an empty/home state.)
  const isSyncing = !!activePage && !ready;

  return (
    <EditorSyncContext.Provider
      value={{ isSyncing, unavailableOffline, stalled, issue, retry }}
    >
      <EditorRefsContext.Provider value={refsRef}>
        <CollabProviderContext.Provider value={provider ?? null}>
          {ready ? (
            <EditorInstance
              key={`${activePage.id}:${copyOf ?? "page"}`}
              page={activePage}
              isDbPage={isDbPage}
              isCopy={!!copyOf}
              ydoc={ydoc}
              provider={provider}
              baseExtensions={extensions}
              refsRef={refsRef}
            >
              {children}
            </EditorInstance>
          ) : (
            // Before a page is synced, provide a null editor so UI that reads
            // useCurrentEditor() renders its empty/loading state instead of
            // crashing. Same context shape, editor just isn't there yet.
            <EditorContext.Provider value={{ editor: null }}>
              {children}
            </EditorContext.Provider>
          )}
        </CollabProviderContext.Provider>
      </EditorRefsContext.Provider>
    </EditorSyncContext.Provider>
  );
}
