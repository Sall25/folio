import { useTranslation } from "react-i18next";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar/avatar";
import { useActivePageActions } from "src/features/pages/context/active-page-context";
import { PageItemIcon } from "src/features/pages/page-item/page-item-icon";
import { usePagesBase } from "src/hooks/use-pages";
import { usePeople } from "src/hooks/use-people";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import type { Page, Person } from "src/types";
import { Section } from "./section/section";
import { SidebarNavRow } from "./sidebar-nav-row";
import "./drafts-section.scss";

/** Pages waiting for an owner's approval. The database only returns the ones
 *  you may see: your own, or all of them for an owner. */
export function DraftsSection({ onOpen }: { onOpen?: () => void }) {
  const { t } = useTranslation();
  const { workspaceId } = useCurrentWorkspace();
  const { setActivePageId } = useActivePageActions();
  const { data: pages = [] } = usePagesBase((all) =>
    all.filter((p) => p.category === "Drafts"),
  );
  const { data: people = [] } = usePeople();

  // Sub-pages are reviewed with their parent: list the top of each draft.
  const here = (pages as Page[]).filter((p) => p.workspaceId === workspaceId);
  const ids = new Set(here.map((p) => p.id));
  const drafts = here.filter((p) => !p.parentId || !ids.has(p.parentId));
  if (drafts.length === 0) return null;

  return (
    <div className="drafts-section">
      <Section label={t("section.drafts")} persistKey="folio:sidebar-drafts">
        {drafts.map((page) => {
          const author = (people as Person[]).find(
            (p) => p.id === page.ownerId,
          );
          return (
            <div key={page.id} className="drafts-row">
              <SidebarNavRow
                icon={<PageItemIcon cover={page.cover} variant="sidebar" />}
                label={page.title || t("page.newPage")}
                onClick={() => {
                  setActivePageId(page.id);
                  onOpen?.();
                }}
              />
              {author && (
                <div className="drafts-row__author">
                  <Avatar size="xs" name={author.name} src={author.avatarUrl} />
                </div>
              )}
            </div>
          );
        })}
      </Section>
    </div>
  );
}
