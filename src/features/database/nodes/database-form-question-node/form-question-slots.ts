// The elements the form's question nodes put on the page. A question is a
// node of the document (so the editor's grip, its + and its drag-and-drop
// work on it), but its card needs the builder's React context, which a node
// view can't reach (node views are separate React roots). So each node view
// only offers an empty element here, and the builder draws the card into it
// with a portal.

const slots = new Map<string, HTMLElement>();
const listeners = new Set<() => void>();
let version = 0;

const keyOf = (viewId: string, questionId: string) => `${viewId}:${questionId}`;

function notify() {
  version += 1;
  listeners.forEach((l) => l());
}

export function setQuestionSlot(
  viewId: string,
  questionId: string,
  el: HTMLElement,
) {
  const key = keyOf(viewId, questionId);
  if (slots.get(key) === el) return;
  slots.set(key, el);
  notify();
}

/** Only the element that went away is forgotten: when the view is switched,
 *  the new node view may have registered before the old one is gone. */
export function clearQuestionSlot(
  viewId: string,
  questionId: string,
  el: HTMLElement,
) {
  const key = keyOf(viewId, questionId);
  if (slots.get(key) !== el) return;
  slots.delete(key);
  notify();
}

export function getQuestionSlot(
  viewId: string,
  questionId: string,
): HTMLElement | undefined {
  return slots.get(keyOf(viewId, questionId));
}

export function subscribeQuestionSlots(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Changes whenever a slot appears or goes, for useSyncExternalStore. */
export const questionSlotsVersion = () => version;
