import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useMyWorkspaceInvites } from "src/hooks/use-workspace-members";
import { useMyInvites } from "src/hooks/use-teamspace-members";

/** An invitation waiting for an answer, worded in the reader's language. */
export interface PendingInvitation {
  /** Unique across both kinds. */
  id: string;
  kind: "workspace" | "teamspace";
  title: string;
  message: string;
  createdAt: number;
}

/**
 * The invitations (to a workspace, to a teamspace) waiting for an answer.
 *
 * They are not notifications: they have no workspace they belong to, nobody
 * can read them away, and they stay until they are accepted or declined — so
 * the badges count them with everything else, wherever you are, and the
 * inbox and the bell give them their buttons (WorkspaceInvites,
 * TeamspaceInvites).
 */
export function usePendingInvitations(): PendingInvitation[] {
  const { t } = useTranslation();
  const { data: workspaceInvites = [] } = useMyWorkspaceInvites();
  const { invites: teamspaceInvites } = useMyInvites();

  return useMemo(
    () => [
      ...workspaceInvites.map((inv) => ({
        id: `workspace:${inv.id}`,
        kind: "workspace" as const,
        title: t("inbox.invite.title", {
          workspace: inv.workspaceName ?? t("inbox.invite.aWorkspace"),
        }),
        message: t(`inbox.invite.from_${inv.role}`, {
          name: inv.inviterName ?? t("inbox.invite.someone"),
        }),
        createdAt: inv.createdAt,
      })),
      ...teamspaceInvites.map((inv) => ({
        id: `teamspace:${inv.id}`,
        kind: "teamspace" as const,
        title: t("inbox.teamspaceInvite.title", {
          teamspace: inv.teamspaceName || t("inbox.teamspaceInvite.aTeamspace"),
        }),
        message: t("inbox.teamspaceInvite.from", {
          name: inv.inviterName ?? t("inbox.invite.someone"),
        }),
        createdAt: inv.createdAt,
      })),
    ],
    [t, workspaceInvites, teamspaceInvites],
  );
}
