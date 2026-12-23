import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { reviewDraft } from "src/api/pages";
import { FileIcon } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { CardGroupLabel } from "src/components/tiptap-ui-primitive/card";
import { useActivePageActions } from "src/features/pages/context/active-page-context";
import { useToast } from "src/features/shell/toast/toast-context";
import { usePagesBase } from "src/hooks/use-pages";
import { useCurrentPerson } from "src/hooks/use-session";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import { queryKeys } from "src/lib/queryKeys";
import type { ID, Page } from "src/types";
import { SidebarNavRow } from "./sidebar-nav-row";

/** Pages waiting for an owner's approval. The database only returns the ones
 *  you may see: your own, or all of them for an owner. */
export function DraftsSection({ onOpen }: { onOpen?: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { show } = useToast();
  const { person } = useCurrentPerson();
  const { workspaceId } = useCurrentWorkspace();
  const { setActivePageId } = useActivePageActions();
  const { data: pages = [] } = usePagesBase((all) =>
    all.filter((p) => p.category === "Drafts"),
  );

  const review = useMutation({
    mutationFn: ({ id, approve }: { id: ID; approve: boolean }) =>
      reviewDraft(id, approve),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.pages.all }),
    onError: (error: Error) => show(error.message, "error"),
  });

  // Sub-pages are reviewed with their parent: list the top of each draft.
  const here = (pages as Page[]).filter((p) => p.workspaceId === workspaceId);
  const ids = new Set(here.map((p) => p.id));
  const drafts = here.filter((p) => !p.parentId || !ids.has(p.parentId));
  if (drafts.length === 0) return null;

  const isOwner = person?.role === "owner";

  return (
    <div>
      <CardGroupLabel>{t("section.drafts")}</CardGroupLabel>
      {drafts.map((page) => (
        <div key={page.id}>
          <SidebarNavRow
            icon={<FileIcon />}
            label={page.title || t("page.newPage")}
            onClick={() => {
              setActivePageId(page.id);
              onOpen?.();
            }}
          />
          {isOwner && (
            <div style={{ display: "flex", gap: 4, paddingLeft: 28 }}>
              {[true, false].map((approve) => (
                <Button
                  key={String(approve)}
                  variant="ghost"
                  disabled={review.isPending}
                  onClick={() => review.mutate({ id: page.id, approve })}
                >
                  <span className="tiptap-button-text">
                    {t(approve ? "drafts.approve" : "drafts.reject")}
                  </span>
                </Button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
