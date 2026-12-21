/* eslint-disable @typescript-eslint/no-explicit-any */
import "dotenv/config";
import { Server } from "@hocuspocus/server";
import { SQLite } from "@hocuspocus/extension-sqlite";
import { TiptapTransformer } from "@hocuspocus/transformer";
import { jwtVerify, createRemoteJWKSet, createLocalJWKSet } from "jose";
import * as Y from "yjs";
import { randomUUID } from "node:crypto";
import { seedExtensions } from "./seed-schema";
import { dedupeOwnDatabases, restoreOwnDatabases } from "./dedupe-databases";
import { findUserMentions } from "./page-mentions";
import { docTarget, pageDocName, type CopyRecord } from "./page-copies";

// Guarantee the doc has a title as its first child. The client used to insert
// this; now the server owns it, so every page is seeded with a title present.
function ensureTitle(content: any) {
  // No content at all → a minimal doc: title + empty paragraph.
  if (!content || !content.content || content.content.length === 0) {
    return {
      type: "doc",
      content: [
        { type: "title", content: [] },
        { type: "paragraph", content: [] },
      ],
    };
  }
  // Has content but the first node isn't a title → prepend an empty title.
  if (content.content[0]?.type !== "title") {
    return {
      ...content,
      content: [{ type: "title", content: [] }, ...content.content],
    };
  }
  // Already has a title first → leave as-is.
  return content;
}

/**
 * Ensure the default Tiptap fragment starts with a title node.
 * Existing Yjs nodes are preserved.
 *
 * Returns true if a title was inserted.
 */
function ensureYdocTitle(document: Y.Doc): boolean {
  const fragment = document.getXmlFragment("default");
  const first = fragment.get(0);

  if (first instanceof Y.XmlElement && first.nodeName === "title") {
    return false;
  }

  document.transact(() => {
    fragment.insert(0, [new Y.XmlElement("title")]);
  });

  return true;
}

// A doc is "meaningful" if it has a doc node with at least one child that
// carries content beyond an empty title/paragraph skeleton. This is the LAST
// line of defense against writing an empty doc over real Supabase content.
function isMeaningfulContent(content: unknown): boolean {
  if (!content || typeof content !== "object") return false;
  const doc = content as { type?: string; content?: unknown[] };
  if (doc.type !== "doc" || !Array.isArray(doc.content)) return false;
  // At least one node that isn't an empty title and isn't an empty paragraph.
  return doc.content.some((node) => {
    const n = node as { type?: string; content?: unknown[] };
    const isEmpty = !n.content || n.content.length === 0;
    if ((n.type === "title" || n.type === "paragraph") && isEmpty) return false;
    return true;
  });
}

// Separate Node process from the Vite app — run with `npx tsx index.ts` from
// THIS folder (so dotenv finds ./.env). Needs its own env vars:
//   SUPABASE_URL=https://<ref>.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY=<service_role secret — the long eyJ... JWT>
//   PORT=1234                    (optional)

const SUPABASE_URL = process.env.SUPABASE_URL;
if (!SUPABASE_URL) {
  throw new Error("Missing SUPABASE_URL env var.");
}

const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SERVICE_ROLE) {
  throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY env var.");
}

const REST = `${SUPABASE_URL}/rest/v1`;

// Verify session tokens LOCALLY against Supabase's published PUBLIC keys
// (JWKS). Tokens are signed ES256; the server only needs the public half. jose
// fetches the JWKS once and caches it, so this is not a per-connection network
// call in the normal case.
const JWKS = createRemoteJWKSet(
  new URL(`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`),
  {
    // The default is 5s: one slow answer from Supabase closed every
    // connection that had to wait on it. Signing keys rarely change, so the
    // copy is kept for an hour rather than ten minutes.
    timeoutDuration: 10_000,
    cacheMaxAge: 60 * 60 * 1000,
  },
);
// Warm it now, so the first connection doesn't pay for the fetch.
void JWKS.reload().catch((err) =>
  console.warn("[jwks] first fetch failed, will retry on demand:", err?.code),
);

/** jwtVerify against Supabase's keys. When the keys can't be refreshed (the
 *  fetch timed out) but a copy is held, that copy still verifies the
 *  signature: a token is no less valid because Supabase was slow to answer. */
async function verifyToken(token: string) {
  try {
    return await jwtVerify(token, JWKS);
  } catch (err) {
    const code = String((err as { code?: string })?.code ?? "");
    const held = JWKS.jwks();
    if (
      held &&
      code.startsWith("ERR_JWKS") &&
      code !== "ERR_JWKS_NO_MATCHING_KEY"
    ) {
      return await jwtVerify(token, createLocalJWKSet(held));
    }
    throw err;
  }
}

// ── Supabase REST helper (service role — bypasses RLS) ───────────────────────
// The server reads pages/teamspaces/membership to DECIDE access, so it must see
// rows regardless of the connecting user's RLS. Service-role key: server-only,
// never shipped to the client, never logged.
async function sb<T>(pathAndQuery: string): Promise<T | null> {
  const res = await fetch(`${REST}${pathAndQuery}`, {
    headers: {
      apikey: SERVICE_ROLE!,
      Authorization: `Bearer ${SERVICE_ROLE!}`,
    },
    // Without one, a connection gone stale (sleep, a network change) holds
    // the request for minutes, and everything waiting on it with it.
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    // Not a "no": the database failed to answer. Say so in the logs instead
    // of handing back null, which callers read as "nothing there".
    console.warn(`[sb] ${res.status} on ${pathAndQuery.split("?")[0]}`);
    return null;
  }
  return res.json() as Promise<T>;
}

/** Like sb(), but a failure throws instead of reading as "nothing there".
 *  For access decisions: a database that didn't answer is not a denial. */
async function sbStrict<T>(pathAndQuery: string): Promise<T> {
  const res = await fetch(`${REST}${pathAndQuery}`, {
    headers: {
      apikey: SERVICE_ROLE!,
      Authorization: `Bearer ${SERVICE_ROLE!}`,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Supabase ${res.status} on ${pathAndQuery.split("?")[0]}`);
  }
  return res.json() as Promise<T>;
}

/** The database didn't answer (timeout, dropped connection, 5xx), as against
 *  answering "no". */
function isTransient(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | null;
  return (
    e?.name === "TimeoutError" ||
    e?.name === "AbortError" ||
    e instanceof TypeError ||
    /^Supabase 5\d\d/.test(e?.message ?? "")
  );
}

/** sbStrict, except that a 4xx reads as "nothing there" (as sb does). Only a
 *  database that failed to answer throws — for loading a document, where
 *  "nothing there" would be seeded over and kept. */
async function sbOrTransient<T>(pathAndQuery: string): Promise<T | null> {
  try {
    return await sbStrict<T>(pathAndQuery);
  } catch (err) {
    if (isTransient(err)) throw err;
    console.warn(`[sb] ${String(err)}`);
    return null;
  }
}

interface PageRecord {
  id: string;
  content?: unknown;
}

/** The page's row, waiting a little for one being inserted right now. */
async function loadPageRecord(
  pageId: string,
  tries = 6,
  waitMs = 400,
): Promise<PageRecord | null> {
  for (let i = 0; i < tries; i++) {
    const rows = await sbOrTransient<PageRecord[]>(
      `/pages?id=eq.${encodeURIComponent(pageId)}&select=id,content`,
    );
    if (rows?.[0]) return rows[0];
    if (i < tries - 1) await new Promise((r) => setTimeout(r, waitMs));
  }
  return null;
}

// ── Durable Yjs state ────────────────────────────────────────────────────────
// pages.content (JSON) keeps the TEXT but not the Yjs identity of each piece
// of it. Re-seeding from JSON after SQLite is wiped creates the same text
// with brand-new ids, and any client still holding the old doc (an open tab,
// or an offline copy with unsent edits) merges BOTH → duplicated content.
// So the binary Yjs state is stored too, in its own table (public.page_ydocs,
// service-role only — kept off `pages` so the app's `select *` never downloads
// it), and a wiped server reloads the exact same doc. JSON stays for search,
// previews and first-time seeding.

interface YdocRecord {
  state: string | null; // bytea, returned by PostgREST as "\x<hex>"
}

function bytesFromBytea(value: string | null | undefined): Uint8Array | null {
  if (!value || !value.startsWith("\\x")) return null;
  const hex = value.slice(2);
  if (hex.length === 0) return null;
  return new Uint8Array(Buffer.from(hex, "hex"));
}

const byteaFromBytes = (bytes: Uint8Array) =>
  `\\x${Buffer.from(bytes).toString("hex")}`;

async function loadYdocState(pageId: string): Promise<Uint8Array | null> {
  const rows = await sbOrTransient<YdocRecord[]>(
    `/page_ydocs?page_id=eq.${encodeURIComponent(pageId)}&select=state`,
  );
  return bytesFromBytea(rows?.[0]?.state);
}

async function storeYdocState(
  pageId: string,
  state: Uint8Array,
): Promise<void> {
  const res = await fetch(`${REST}/page_ydocs?on_conflict=page_id`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE!,
      Authorization: `Bearer ${SERVICE_ROLE!}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      page_id: pageId,
      state: byteaFromBytes(state),
      updated_at: new Date().toISOString(),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`page_ydocs upsert ${res.status}: ${body}`);
  }
}

type CollabAccess = "edit" | "suggest" | "view";

interface AuthContext {
  personId: string;
  access: CollabAccess;
}

// ── Copies (suggestions) ─────────────────────────────────────────────────────
// See page-copies.ts and migration 073. A copy's binary state and JSON live
// in public.page_copies; the row is made when the copy is, with the page as
// it was then (base_state / base_content).

async function loadCopyRecord(
  pageId: string,
  ownerId: string,
): Promise<CopyRecord | null> {
  const rows = await sbOrTransient<CopyRecord[]>(
    `/page_copies?page_id=eq.${encodeURIComponent(
      pageId,
    )}&person_id=eq.${encodeURIComponent(ownerId)}&select=state,base_state`,
  );
  return rows?.[0] ?? null;
}

async function writeCopyRow(
  method: "POST" | "PATCH",
  pageId: string,
  ownerId: string,
  body: Record<string, unknown>,
): Promise<void> {
  const where = `page_id=eq.${encodeURIComponent(
    pageId,
  )}&person_id=eq.${encodeURIComponent(ownerId)}`;
  const res = await fetch(
    method === "POST"
      ? `${REST}/page_copies?on_conflict=page_id,person_id`
      : `${REST}/page_copies?${where}`,
    {
      method,
      headers: {
        apikey: SERVICE_ROLE!,
        Authorization: `Bearer ${SERVICE_ROLE!}`,
        "Content-Type": "application/json",
        // POST makes the row once: a second fork never replaces the base.
        Prefer:
          method === "POST"
            ? "resolution=ignore-duplicates,return=minimal"
            : "return=minimal",
      },
      body: JSON.stringify(
        method === "POST"
          ? { page_id: pageId, person_id: ownerId, ...body }
          : body,
      ),
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!res.ok) {
    throw new Error(`page_copies ${method} ${res.status}: ${await res.text()}`);
  }
}

/** The page's current Yjs state, as the server holds it: through a direct
 *  connection, so it comes from memory or SQLite when either has it (newer
 *  than page_ydocs), loaded and seeded the usual way otherwise. */
async function currentPageState(pageId: string): Promise<Uint8Array> {
  const direct = await server.hocuspocus.openDirectConnection(
    pageDocName(pageId),
    // Not a person: the server itself, reading the page.
    { personId: "server", access: "view" },
  );
  try {
    if (!direct.document) throw new Error(`page ${pageId} didn't load`);
    return Y.encodeStateAsUpdate(direct.document);
  } finally {
    await direct.disconnect();
  }
}

/** Fills an empty copy: from its saved state, or, the first time, from the
 *  page (and records that as its base). */
async function loadCopyDocument(
  pageId: string,
  ownerId: string,
  document: Y.Doc,
  openedBy: string | null,
): Promise<void> {
  if (document.getXmlFragment("default").length > 0) return; // SQLite had it
  const record = await loadCopyRecord(pageId, ownerId);
  const saved =
    bytesFromBytea(record?.state) ?? bytesFromBytea(record?.base_state);
  if (saved) {
    Y.applyUpdate(document, saved);
    return;
  }
  // Only its owner makes a copy: a reviewer opening one that doesn't exist
  // gets nothing.
  if (openedBy !== ownerId) throw new Error("No such copy.");
  const base = await currentPageState(pageId);
  Y.applyUpdate(document, base);
  await writeCopyRow("POST", pageId, ownerId, {
    base_state: byteaFromBytes(base),
    base_content: TiptapTransformer.fromYdoc(document, "default"),
  });
}

/** Tells everyone with the page open that its copies changed (one was
 *  sent, or saved): the app refetches its list of suggested versions. A
 *  ping, carrying nothing but the page's id. */
function notifyCopiesChanged(pageId: string) {
  const page = server.hocuspocus.documents.get(pageDocName(pageId));
  page?.broadcastStateless(JSON.stringify({ type: "copies-changed", pageId }));
}

async function storeCopyDocument(
  pageId: string,
  ownerId: string,
  document: Y.Doc,
): Promise<void> {
  await writeCopyRow("PATCH", pageId, ownerId, {
    state: byteaFromBytes(Y.encodeStateAsUpdate(document)),
    content: TiptapTransformer.fromYdoc(document, "default"),
    updated_at: new Date().toISOString(),
  });
  notifyCopiesChanged(pageId);
}

// ── Version history ──────────────────────────────────────────────────────────
// A page's versions (migration 077) are snapshots of it, taken here as it is
// saved: one every SNAPSHOT_EVERY while someone edits, so a page has a
// history whether or not anyone ever opens it. Each remembers who edited
// since the one before.

const SNAPSHOT_EVERY = 30 * 60 * 1000;
/** When each page's last version was taken (read once from the table). */
const lastSnapshotAt = new Map<string, number>();
/** Who changed each page since its last version. */
const editorsSince = new Map<string, Set<string>>();

function noteEditor(pageId: string, personId: string | null | undefined) {
  if (!personId || personId === "server") return;
  let set = editorsSince.get(pageId);
  if (!set) editorsSince.set(pageId, (set = new Set()));
  set.add(personId);
}

/** The text of the page's title block, if it has one. */
function titleOf(content: unknown): string {
  const first = (content as { content?: { type?: string }[] } | null)
    ?.content?.[0] as
    { type?: string; content?: { text?: string }[] } | undefined;
  if (first?.type !== "title") return "";
  return (first.content ?? []).map((n) => n.text ?? "").join("");
}

async function maybeSnapshot(
  pageId: string,
  content: unknown,
  actorId: string | null,
): Promise<void> {
  const editors = editorsSince.get(pageId);
  if (!editors || editors.size === 0) return;
  let last = lastSnapshotAt.get(pageId);
  if (last === undefined) {
    const rows = await sb<{ created_at: number | string }[]>(
      `/versions?page_id=eq.${encodeURIComponent(
        pageId,
      )}&select=created_at&order=created_at.desc&limit=1`,
    );
    if (rows === null) return; // the database didn't answer: try next save
    last = Number(rows[0]?.created_at ?? 0);
    lastSnapshotAt.set(pageId, last);
  }
  const now = Date.now();
  if (now - last < SNAPSHOT_EVERY) return;

  const who = [...editors];
  editors.clear();
  lastSnapshotAt.set(pageId, now);
  try {
    const res = await fetch(`${REST}/versions`, {
      method: "POST",
      headers: {
        apikey: SERVICE_ROLE!,
        Authorization: `Bearer ${SERVICE_ROLE!}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        id: randomUUID(),
        page_id: pageId,
        title: titleOf(content),
        content,
        created_at: now,
        created_by:
          actorId && actorId !== "server" ? actorId : (who[0] ?? null),
        editors: who,
        kind: "auto",
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`versions ${res.status}: ${await res.text()}`);
  } catch (err) {
    // Not taken: the next save tries again, with the same editors.
    lastSnapshotAt.set(pageId, last);
    who.forEach((id) => editors.add(id));
    console.error(`[versions] snapshot failed for ${pageId}:`, err);
  }
}

// ── Mention notifications ────────────────────────────────────────────────────
// A person mentioned in a page is told by the SERVER, when the doc is saved,
// whoever has the page open. (The writer's browser used to send it, so it was
// lost if that tab closed first, and the mentioned person saw it only once
// they opened the page themselves.)
//
// Only mentions ADDED while the doc is loaded notify: the chips already in it
// when it loaded are remembered, so a page from before this shipped doesn't
// notify everyone it ever mentioned on its first edit. Per chip, once: the
// notification's dedup key is the one the browser uses too, so the two never
// double up.
const knownMentionChips = new Map<string, Set<string>>();

async function notifyNewMentions(
  documentName: string,
  pageId: string,
  document: Y.Doc,
  actorId: string | null,
) {
  const known = knownMentionChips.get(documentName);
  if (!known) return; // not snapshotted (afterLoadDocument): don't guess
  const fresh = findUserMentions(document.getXmlFragment("default")).filter(
    (m) => !known.has(m.nodeId),
  );
  if (fresh.length === 0) return;
  fresh.forEach((m) => known.add(m.nodeId));

  const pageRows = await sb<{ title: string | null }[]>(
    `/pages?id=eq.${encodeURIComponent(pageId)}&select=title`,
  );
  const pageTitle = pageRows?.[0]?.title?.trim() || null;
  let actorName: string | null = null;
  if (actorId) {
    const people = await sb<{ name: string | null }[]>(
      `/people?id=eq.${encodeURIComponent(actorId)}&select=name`,
    );
    actorName = people?.[0]?.name ?? null;
  }
  const where = pageTitle ?? "a page";

  for (const m of fresh) {
    try {
      // Only someone who can open the page can be told about it.
      const access = await sbStrict<string | null>(
        `/rpc/collab_page_access?p_id=${encodeURIComponent(
          pageId,
        )}&person=${encodeURIComponent(m.personId)}`,
      );
      if (access !== "edit" && access !== "view") continue;

      const res = await fetch(`${REST}/notifications`, {
        method: "POST",
        headers: {
          apikey: SERVICE_ROLE!,
          Authorization: `Bearer ${SERVICE_ROLE!}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          id: randomUUID(),
          recipient_id: m.personId,
          actor_id: actorId,
          type: "user-mention",
          title: actorName
            ? `${actorName} mentioned you in ${where}`
            : `You were mentioned in ${where}`,
          message: m.context || `You were mentioned in ${where}.`,
          read: false,
          source_page_id: pageId,
          source_page_title: pageTitle,
          target_node_id: m.nodeId,
          mention_id: m.personId,
          mention_label: m.label,
          dedup_key: `user-mention:${m.personId}:${m.nodeId}`,
          created_at: Date.now(),
        }),
        signal: AbortSignal.timeout(15000),
      });
      // 409: already sent (by the browser, or an earlier save). Fine.
      if (!res.ok && res.status !== 409) {
        console.error(
          `[mentions] insert ${res.status} for ${m.personId} on ${pageId}: ${await res.text()}`,
        );
        // Not sent: forget the chip so the next save tries again.
        known.delete(m.nodeId);
      }
    } catch (err) {
      console.error(`[mentions] failed for ${m.personId} on ${pageId}:`, err);
      known.delete(m.nodeId);
    }
  }
}

const server = new Server<AuthContext>({
  port: Number(process.env.PORT ?? 1234),

  extensions: [
    new SQLite({
      database: "folio-hocuspocus.sqlite",
    }),
  ],

  // Hydrate a document the server doesn't hold, before any client edits it.
  // Race-free: by the time the client's Collaboration extension and TitleNode
  // see it, it's already correct. Order:
  //   1. SQLite had it (this container's copy) → nothing to do.
  //   2. The durable Yjs state in Supabase → load it, SAME ids as the copies
  //      clients hold, so reconnecting tabs / offline edits merge cleanly.
  //   3. Neither (a page never opened since this shipped) → seed from JSON
  //      once; onStoreDocument then saves its Yjs state for next time.
  async onLoadDocument({ documentName, document, context }) {
    const target = docTarget(documentName);
    if (target.kind === "copy") {
      try {
        await loadCopyDocument(
          target.pageId,
          target.ownerId,
          document,
          context?.personId ?? null,
        );
      } catch (err) {
        console.error(
          `[onLoadDocument] copy load failed for ${documentName}:`,
          err,
        );
        // An empty copy must not be handed out: it would be saved as theirs.
        throw err;
      }
      return;
    }

    // Only hydrate when SQLite doesn't already have the document.
    if (document.isEmpty("default")) {
      const pageId = documentName.startsWith("page:")
        ? documentName.slice("page:".length)
        : documentName;

      try {
        const state = await loadYdocState(pageId);

        if (state) {
          Y.applyUpdate(document, state);
        }
      } catch (err) {
        console.error(
          `[onLoadDocument] ydoc load failed for ${documentName}:`,
          err,
        );
        // The database not answering is not "no saved state": seeding from
        // the JSON now would give the page new ids and, held in memory, would
        // stay until the server restarted. Fail the load; the client retries.
        if (isTransient(err)) throw err;
      }

      // If SQLite and Supabase both had no usable Yjs content,
      // seed the document from the page's JSON content.
      if (document.isEmpty("default")) {
        const page = await loadPageRecord(pageId);

        if (!page) {
          console.warn(
            `[onLoadDocument] no page row for ${documentName} yet; leaving it empty to seed later`,
          );
          return;
        }

        let content = (page.content as any) ?? null;
        content = ensureTitle(content);

        try {
          const seededYdoc = TiptapTransformer.toYdoc(
            content,
            "default",
            seedExtensions as any,
          );

          document.merge(seededYdoc);
        } catch (err) {
          console.error(
            `[onLoadDocument] seed failed for ${documentName}:`,
            err,
          );
        }
      }
    }

    // Always normalize after hydration or seeding.
    // This also covers documents already present in SQLite.
    const inserted = ensureYdocTitle(document);

    if (inserted) {
      console.warn(
        `[onLoadDocument] inserted missing title for ${documentName}`,
      );
    }
  },

  // A database's own page carries its block exactly once: take out copies
  // left by two first versions merging, and put back one a client's first
  // version replaced (dedupe-databases.ts). Runs after every load, whichever
  // way the doc came in; both changes sync to clients as ordinary edits.
  async afterLoadDocument({ documentName, document }) {
    // A copy is someone's draft of the page: none of the page's upkeep
    // (refill, mention notifications, database blocks) applies to it.
    if (docTarget(documentName).kind === "copy") return;
    const pageId = documentName.startsWith("page:")
      ? documentName.slice("page:".length)
      : documentName;
    // A page whose saved copy is only a skeleton while its row holds real
    // content (the copy was made while the database couldn't be reached, or a
    // client wrote its first version before the row was read): seed it from
    // the row. A skeleton is never written back (see onStoreDocument), so the
    // row is still the truth.
    try {
      const current = TiptapTransformer.fromYdoc(document, "default");
      if (!isMeaningfulContent(current)) {
        const rows = await sb<PageRecord[]>(
          `/pages?id=eq.${encodeURIComponent(pageId)}&select=id,content`,
        );
        const saved = rows?.[0]?.content as unknown;
        if (isMeaningfulContent(saved)) {
          const seeded = TiptapTransformer.toYdoc(
            ensureTitle(saved),
            "default",
            seedExtensions as any,
          );
          document.transact(() => {
            const fragment = document.getXmlFragment("default");
            fragment.delete(0, fragment.length);
          });
          Y.applyUpdate(document, Y.encodeStateAsUpdate(seeded));
          console.warn(
            `[afterLoadDocument] refilled ${documentName} from its saved content`,
          );
        }
      }
    } catch (err) {
      console.error(
        `[afterLoadDocument] refill failed for ${documentName}:`,
        err,
      );
    }
    // The chips already here don't notify anyone (see notifyNewMentions).
    try {
      knownMentionChips.set(
        documentName,
        new Set(
          findUserMentions(document.getXmlFragment("default")).map(
            (m) => m.nodeId,
          ),
        ),
      );
    } catch (err) {
      console.error(`[mentions] snapshot failed for ${documentName}:`, err);
    }
    try {
      const sources = await sb<{ id: string }[]>(
        `/data_sources?page_id=eq.${encodeURIComponent(pageId)}&select=id`,
      );
      const own = new Set((sources ?? []).map((s) => s.id));
      const removed = dedupeOwnDatabases(document, own);
      if (removed > 0) {
        console.warn(
          `[afterLoadDocument] removed ${removed} duplicate database block(s) from ${documentName}`,
        );
      }

      // And put back one the page lost before the client stopped writing
      // its own first version over the page's content.
      if (own.size > 0) {
        const rows = await sb<PageRecord[]>(
          `/pages?id=eq.${encodeURIComponent(pageId)}&select=id,content`,
        );
        const added = restoreOwnDatabases(document, own, rows?.[0]?.content);
        if (added > 0) {
          console.warn(
            `[afterLoadDocument] restored ${added} missing database block(s) in ${documentName}`,
          );
        }
      }
    } catch (err) {
      console.error(
        `[afterLoadDocument] dedupe failed for ${documentName}:`,
        err,
      );
    }
  },

  // Hocuspocus v3: the per-connection settings are `connectionConfig`
  // (v2 called this `connection`).
  async onAuthenticate({ token, documentName, connectionConfig }) {
    if (!token) {
      throw new Error("Not authenticated.");
    }

    // Verify the Supabase session token locally (ES256 signature + exp).
    let personId: string;
    try {
      const { payload } = await verifyToken(token);
      if (!payload.sub) {
        throw new Error("Token has no subject.");
      }
      // `sub` is the Supabase auth user id === people.id.
      personId = payload.sub;
    } catch (err) {
      console.error("[onAuthenticate] JWT verify failed:", err);
      // The keys couldn't be fetched (timeout, network): that's the backend,
      // not a bad token. An expired or forged token is a real "not
      // authenticated".
      const code = String((err as { code?: string })?.code ?? "");
      if (code.startsWith("ERR_JWKS") && code !== "ERR_JWKS_NO_MATCHING_KEY") {
        throw new Error("Backend unavailable.");
      }
      throw new Error("Not authenticated.");
    }

    const target = docTarget(documentName);
    const pageId = target.pageId;

    // The DB decides the access LEVEL with the same rules as page RLS:
    // owner / teamspace member / edit role → 'edit'; suggest role →
    // 'suggest'; view or comment role, public view → 'view'; otherwise null
    // (no access).
    let access: string | null;
    try {
      access = await sbStrict<string | null>(
        `/rpc/collab_page_access?p_id=${encodeURIComponent(
          pageId,
        )}&person=${encodeURIComponent(personId)}`,
      );
    } catch (err) {
      // The database didn't answer: that is NOT "you have no access", and the
      // client must not be told it is.
      console.error("[onAuthenticate] access check failed:", err);
      throw new Error("Backend unavailable.");
    }

    if (access !== "edit" && access !== "suggest" && access !== "view") {
      console.warn(
        `[onAuthenticate] denied ${personId} on ${pageId} (access=${String(access)})`,
      );
      throw new Error("Not authorized for this page.");
    }

    if (target.kind === "copy") {
      // A copy: its owner writes it (they can suggest, or edit); the people
      // who can edit the page read it, to review it; nobody else opens it.
      const owner = personId === target.ownerId;
      if (owner && (access === "suggest" || access === "edit")) {
        return { personId, access: access as CollabAccess };
      }
      if (access === "edit") {
        // Only a copy sent for review: a draft is its owner's alone.
        let status: string | null = null;
        try {
          const rows = await sbStrict<{ status: string }[]>(
            `/page_copies?page_id=eq.${encodeURIComponent(
              target.pageId,
            )}&person_id=eq.${encodeURIComponent(
              target.ownerId,
            )}&select=status`,
          );
          status = rows[0]?.status ?? null;
        } catch (err) {
          console.error("[onAuthenticate] copy status check failed:", err);
          throw new Error("Backend unavailable.");
        }
        if (status === "sent") {
          connectionConfig.readOnly = true;
          return { personId, access: access as CollabAccess };
        }
      }
      console.warn(
        `[onAuthenticate] denied ${personId} on ${documentName} (access=${String(access)})`,
      );
      throw new Error("Not authorized for this page.");
    }

    // Below edit: the connection still receives live updates and awareness
    // (cursors), but the server ignores document changes it sends. Someone
    // who can suggest writes in their own copy (see page-copies.ts), never
    // in the page.
    if (access === "view" || access === "suggest") {
      connectionConfig.readOnly = true;
    }

    // Available in later hooks via context.
    return { personId, access: access as CollabAccess };
  },

  // Who changes a page, for its next version.
  async onChange({ documentName, context }) {
    const target = docTarget(documentName);
    if (target.kind === "page") noteEditor(target.pageId, context?.personId);
  },

  // A copy's owner sent it for review (the app says so on the copy's
  // connection): tell the people who have the page open.
  async onStateless({ documentName, payload }) {
    const target = docTarget(documentName);
    if (target.kind !== "copy") return;
    try {
      const message = JSON.parse(payload) as { type?: string };
      if (message.type === "copy-sent") notifyCopiesChanged(target.pageId);
    } catch {
      // Not ours.
    }
  },

  // Persist the live document content back to Supabase. This is the DURABLE
  // save: the Yjs doc lives in Hocuspocus's SQLite, but that SQLite is
  // ephemeral (wiped on every redeploy/restart). Writing content here makes
  // Supabase the source of truth again, so a lost SQLite re-seeds from CURRENT
  // content (via onLoadDocument) instead of stale creation-time content.
  // The doc left memory: forget its mention chips.
  async afterUnloadDocument({ documentName }) {
    knownMentionChips.delete(documentName);
  },

  async onStoreDocument({ documentName, document, lastContext }) {
    const target = docTarget(documentName);
    if (target.kind === "copy") {
      try {
        await storeCopyDocument(target.pageId, target.ownerId, document);
      } catch (err) {
        console.error(
          `[onStoreDocument] copy store failed for ${documentName}:`,
          err,
        );
      }
      return;
    }
    const pageId = target.pageId;

    // Convert the live Yjs doc → JSON, using the SAME schema the seed uses.
    let content: unknown;
    try {
      content = TiptapTransformer.fromYdoc(document, "default");
    } catch (err) {
      console.error(
        `[onStoreDocument] fromYdoc failed for ${documentName}:`,
        err,
      );
      return; // don't write garbage — keep the last good Supabase content
    }

    // Guard: never persist an empty/skeleton doc over real content.
    if (!isMeaningfulContent(content)) {
      console.warn(
        `[onStoreDocument] refusing to write empty content for ${documentName}`,
      );
      return;
    }

    // The durable Yjs state (same guard as the JSON: an empty doc — e.g. a
    // failed seed — must never replace a real one). Independent of the JSON
    // write below: either failing doesn't block the other.
    try {
      await storeYdocState(pageId, Y.encodeStateAsUpdate(document));
    } catch (err) {
      console.error(
        `[onStoreDocument] ydoc store failed for ${documentName}:`,
        err,
      );
    }

    // Tell the people newly mentioned. Never blocks or fails the save.
    void notifyNewMentions(
      documentName,
      pageId,
      document,
      lastContext?.personId ?? null,
    ).catch((err) => console.error(`[mentions] ${documentName}:`, err));

    try {
      const res = await fetch(
        `${REST}/pages?id=eq.${encodeURIComponent(pageId)}`,
        {
          method: "PATCH",
          headers: {
            apikey: SERVICE_ROLE!,
            Authorization: `Bearer ${SERVICE_ROLE!}`,
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          },
          body: JSON.stringify({
            content,
            updated_at: Date.now(),
          }),
          signal: AbortSignal.timeout(15000),
        },
      );

      // fetch does NOT throw on 4xx/5xx — check res.ok so failures aren't
      // silently treated as success.
      if (!res.ok) {
        const body = await res.text();
        console.error(
          `[onStoreDocument] PATCH ${res.status} ${res.statusText} for ${documentName}: ${body}`,
        );
        return;
      }

      console.log(
        `[onStoreDocument] PATCH ${res.status} OK for ${documentName}`,
      );

      // Time for a version? Never blocks or fails the save.
      void maybeSnapshot(pageId, content, lastContext?.personId ?? null).catch(
        (err) => console.error(`[versions] ${documentName}:`, err),
      );
    } catch (err) {
      // Only network-level throws reach here (DNS, connection refused, etc).
      console.error(`[onStoreDocument] PATCH threw for ${documentName}:`, err);
    }
  },
});

server.listen();
