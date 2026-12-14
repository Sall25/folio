import { lazy, Suspense } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import "./form-embed-node-view.scss";

// The fill page is only loaded for pages that hold a form.
const FormPage = lazy(() =>
  import("../../forms/form-page").then((m) => ({ default: m.FormPage })),
);

export function FormEmbedNodeView({ node }: NodeViewProps) {
  const { sourceId, viewId } = node.attrs as {
    sourceId: string | null;
    viewId: string | null;
  };

  return (
    <NodeViewWrapper className="form-embed" contentEditable={false}>
      {sourceId && viewId && (
        <Suspense fallback={null}>
          <FormPage sourceId={sourceId} viewId={viewId} inline />
        </Suspense>
      )}
    </NodeViewWrapper>
  );
}
