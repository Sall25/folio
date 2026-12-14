// The grip's menu and the + next to it live outside the form builder's React
// tree (the menu is in a portal, the + belongs to the editor), so they ask
// the builder for things with DOM events, as "New question" in View options
// does (new-question-event.ts). Each names the form view and the question.

const EVENT = "folio:form-question";

export type FormQuestionAction =
  | { kind: "duplicate"; viewId: string; questionId: string }
  | { kind: "delete"; viewId: string; questionId: string }
  /** A new question next to this one (above with Alt). */
  | { kind: "insert"; viewId: string; questionId: string; above: boolean };

export function requestQuestionAction(action: FormQuestionAction) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: action }));
}

export function onQuestionAction(
  viewId: string,
  run: (action: FormQuestionAction) => void,
): () => void {
  const listener = (e: Event) => {
    const action = (e as CustomEvent<FormQuestionAction>).detail;
    if (action?.viewId === viewId) run(action);
  };
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
