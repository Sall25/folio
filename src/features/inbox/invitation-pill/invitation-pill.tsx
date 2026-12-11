import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-location";
import { Mail, X } from "src/components/icons";
import {
  useAcceptWorkspaceInvite,
  useMyWorkspaceInvites,
} from "src/hooks/use-workspace-members";
import { useAcceptInvite, useMyInvites } from "src/hooks/use-teamspace-members";
import { useToast } from "src/features/shell/toast";
import "./invitation-pill.scss";

// Invitations hidden from the toolbar for this session. They stay in the
// inbox and the bell until they are accepted or declined.
const hidden = new Set<string>();

interface Shown {
  key: string;
  kind: "workspace" | "teamspace";
  id: string;
  space: string;
  inviter: string;
}

/**
 * An invitation waiting for an answer, in the toolbar: "Awa invited you to
 * Folio Team" and a Join button. Whatever workspace you are in, since an
 * invitation matters more than where you happen to be. `compact` (tablet,
 * phone) keeps only the button.
 */
export function InvitationPill({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { show } = useToast();
  const { data: workspaceInvites = [] } = useMyWorkspaceInvites();
  const { invites: teamspaceInvites } = useMyInvites();
  const acceptWorkspace = useAcceptWorkspaceInvite();
  const acceptTeamspace = useAcceptInvite();
  const [, bump] = useState(0);

  const someone = t("inbox.invite.someone");
  const all: Shown[] = [
    ...workspaceInvites.map((inv) => ({
      key: `workspace:${inv.id}`,
      kind: "workspace" as const,
      id: inv.id,
      space: inv.workspaceName ?? t("inbox.invite.aWorkspace"),
      inviter: inv.inviterName ?? someone,
    })),
    ...teamspaceInvites.map((inv) => ({
      key: `teamspace:${inv.id}`,
      kind: "teamspace" as const,
      id: inv.id,
      space: inv.teamspaceName || t("inbox.teamspaceInvite.aTeamspace"),
      inviter: inv.inviterName ?? someone,
    })),
  ];
  const shown = all.find((inv) => !hidden.has(inv.key));
  if (!shown) return null;

  const busy = acceptWorkspace.isPending || acceptTeamspace.isPending;
  const failed = (e: unknown) =>
    show(e instanceof Error ? e.message : t("inbox.invite.failed"), "error");

  const join = () => {
    if (shown.kind === "workspace") {
      acceptWorkspace.mutate(shown.id, {
        onSuccess: () => {
          navigate({ to: "/" });
          show(t("inbox.invite.joined", { workspace: shown.space }), "success");
        },
        onError: failed,
      });
    } else {
      acceptTeamspace.mutate(shown.id, {
        onSuccess: (teamspaceId) => {
          navigate({ to: `/t/${teamspaceId}` });
          show(
            t("inbox.teamspaceInvite.joined", { teamspace: shown.space }),
            "success",
          );
        },
        onError: failed,
      });
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        className="invitation-pill__join invitation-pill__join--compact"
        disabled={busy}
        onClick={join}
        title={t("invitationPill.message", {
          name: shown.inviter,
          space: shown.space,
        })}
      >
        {t("invitationPill.joinSpace", { space: shown.space })}
      </button>
    );
  }

  return (
    <div className="invitation-pill" role="group">
      <span className="invitation-pill__icon" aria-hidden="true">
        <Mail size={14} />
      </span>
      <span className="invitation-pill__text">
        <Trans
          i18nKey="invitationPill.messageRich"
          values={{ name: shown.inviter, space: shown.space }}
          components={{ b: <b /> }}
        />
      </span>
      <button
        type="button"
        className="invitation-pill__join"
        disabled={busy}
        onClick={join}
      >
        {t("invitationPill.join")}
      </button>
      <button
        type="button"
        className="invitation-pill__hide"
        aria-label={t("invitationPill.hide")}
        title={t("invitationPill.hide")}
        onClick={() => {
          hidden.add(shown.key);
          bump((n) => n + 1);
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}
