import { useEffect, useRef } from "react";
import { NodeViewWrapper } from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/core";
import "./form-question-node-view.scss";
import { clearQuestionSlot, setQuestionSlot } from "./form-question-slots";

// A form question in the document. It draws nothing itself: the form
// builder draws the card into this element (form-question-slots.ts).
export default function FormQuestionNodeView({ node }: NodeViewProps) {
  const viewId = node.attrs.viewId as string | null;
  const questionId = node.attrs.questionId as string | null;

  // The element is told to the builder once it exists, and taken back when
  // it goes.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !viewId || !questionId) return;
    setQuestionSlot(viewId, questionId, el);
    return () => clearQuestionSlot(viewId, questionId, el);
  }, [viewId, questionId]);

  return (
    <NodeViewWrapper
      ref={ref}
      className="db-form__slot"
      data-question-id={questionId ?? undefined}
      contentEditable={false}
    />
  );
}
