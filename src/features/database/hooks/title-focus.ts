// A database block that was just made by typing its title in the empty-state
// table (data-source-picker): the real table takes over, and its title field
// should pick up the caret where the typing left off.
const pending = new Set<string>();

export function requestTitleFocus(databaseId: string) {
  pending.add(databaseId);
}

/** True once, for the database that asked. */
export function takeTitleFocus(databaseId: string): boolean {
  return pending.delete(databaseId);
}
