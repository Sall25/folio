// Where you were in each space, so switching back lands you there and not on
// Home. A space is a teamspace (keyed by its id) or a workspace (keyed
// "ws:<id>"). Only pages and chat rooms are remembered; leaving a space from
// its Home forgets, so coming back opens its Home as before.
//
// Kept on this device (localStorage), like the sidebar's other view state.

const STORAGE_KEY = "folio:space-last-path";
const MAX_SPACES = 100;

const PLACE = /^(?:\/t\/[^/]+)?\/(page|chat)\/([^/]+)\/?$/;
const TEAMSPACE = /^\/t\/([^/]+)/;

type Memory = Record<string, string>;

function read(): Memory {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" ? (parsed as Memory) : {};
  } catch {
    return {};
  }
}

function write(memory: Memory) {
  try {
    const keys = Object.keys(memory);
    // Oldest entries first: the object keeps insertion order.
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_SPACES)))
      delete memory[k];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // storage blocked or full: remembering is a convenience
  }
}

/** The space an address belongs to, as a memory key. */
export function spaceKeyOfPath(
  pathname: string,
  workspaceId: string | null,
): string | null {
  const ts = pathname.match(TEAMSPACE);
  if (ts) return ts[1];
  return workspaceId ? `ws:${workspaceId}` : null;
}

export const workspaceSpaceKey = (workspaceId: string) => `ws:${workspaceId}`;

/** The page or room an address points at, when it points at one. */
export function placeOfPath(
  pathname: string,
): { kind: "page" | "chat"; id: string } | null {
  const m = pathname.match(PLACE);
  return m ? { kind: m[1] as "page" | "chat", id: m[2] } : null;
}

export function rememberPath(key: string, pathname: string) {
  const memory = read();
  if (memory[key] === pathname) return;
  delete memory[key]; // re-insert last, so it is the newest
  memory[key] = pathname;
  write(memory);
}

export function forgetSpace(key: string) {
  const memory = read();
  if (!(key in memory)) return;
  delete memory[key];
  write(memory);
}

export function recallPath(key: string): string | null {
  return read()[key] ?? null;
}
