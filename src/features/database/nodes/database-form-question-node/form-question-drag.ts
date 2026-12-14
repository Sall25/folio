// The question being dragged by the editor's grip. A form's cards are
// reordered by the form builder (it drops them by where the pointer is among
// the cards), not by ProseMirror's own drop, which would copy the node.

export const questionDrag: { viewId: string | null; questionId: string | null } =
  { viewId: null, questionId: null };

export function startQuestionDrag(viewId: string, questionId: string) {
  questionDrag.viewId = viewId;
  questionDrag.questionId = questionId;
}

export function endQuestionDrag() {
  questionDrag.viewId = null;
  questionDrag.questionId = null;
}
