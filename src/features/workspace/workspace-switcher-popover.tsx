import { UploadedIcon } from "src/components/uploaded-icon/uploaded-icon";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-location";
import {
  ArrowLeft,
  Check,
  Plus,
  Settings,
  Mail,
  ArrowUpCircle,
  UserPlus,
} from "src/components/icons";
import { useCurrentWorkspace, useMyWorkspaces } from "src/hooks/use-workspaces";
import {
  useCreateWorkspace,
  useSwitchWorkspace,
} from "src/hooks/use-workspace-switch";
import { useCurrentPerson } from "src/hooks/use-session";
import { usePeople } from "src/hooks/use-people";
import { useGroups } from "src/hooks/use-groups";
import { useCurrentSpace } from "src/hooks/use-current-space";
import { useGoToSpace } from "src/hooks/use-space-memory";
import { useWorkspaceSettings as useWorkspaceSettingsModal } from "./context/workspace-settings-context";
import { useQueryClient } from "@tanstack/react-query";
import { requestSignOut } from "src/features/auth/sign-out";
import "./workspace-switcher-popover.scss";
import {
  effectiveMemberCount,
  type Group,
  type Person,
  type Workspace,
} from "src/types";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { PageItemIcon } from "../pages/page-item/page-item-icon";
import { Card } from "src/components/tiptap-ui-primitive/card";

function Row({
  icon,
  label,
  onClick,
  accent,
  disabled,
  title,
  trailing,
}: {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  accent?: boolean;
  disabled?: boolean;
  title?: string;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`ws-switch__row${accent ? " is-accent" : ""}${
        disabled ? " is-disabled" : ""
      }`}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      title={title}
    >
      <span className="ws-switch__row-icon">{icon}</span>
      <span className="ws-switch__row-label">{label}</span>
      {trailing && <span className="ws-switch__row-trailing">{trailing}</span>}
    </button>
  );
}

// Shared with the Teamspaces panel.
export function WorkspaceGlyph({ ws, size }: { ws: Workspace; size: number }) {
  if (ws.icon) {
    if (ws.iconTarget === "Emoji") {
      return <span style={{ fontSize: size, lineHeight: 1 }}>{ws.icon}</span>;
    }
    if (ws.iconTarget === "Upload") {
      return <UploadedIcon src={ws.icon} size={size} />;
    }
    return (
      <DynamicIcon
        name={ws.icon}
        style={{
          width: size,
          height: size,
          color: ws.iconColor ?? "currentColor",
        }}
      />
    );
  }
  return <>{(ws.name || "?").charAt(0).toUpperCase()}</>;
}

// Workspace switcher: your owned workspaces, account actions, log out.
// Teamspaces now live in their own sidebar panel.
export function WorkspaceSwitcherPopover({
  anchorRef,
  open,
  onClose,
  placement = "below",
}: {
  anchorRef: React.RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  /** "above" opens upward from the anchor's top edge (switcher in the footer). */
  placement?: "below" | "above";
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const goToSpace = useGoToSpace();
  const { workspace } = useCurrentWorkspace();
  // Your own workspaces and the ones you've joined.
  const { workspaces: myWorkspaces } = useMyWorkspaces();
  const { person } = useCurrentPerson();
  const { data: people = [] } = usePeople();
  const { data: groups = [] } = useGroups();
  const space = useCurrentSpace();
  const { onOpenChange, setActiveId } = useWorkspaceSettingsModal();

  const switchWorkspace = useSwitchWorkspace();
  const queryClient = useQueryClient();
  const createWorkspace = useCreateWorkspace();

  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
  } | null>(null);

  useEffect(() => {
    if (!open || !anchorRef.current) return;
    const r = anchorRef.current.getBoundingClientRect();
    // Measuring the anchor's box is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPos(
      placement === "above"
        ? { bottom: window.innerHeight - r.top + 6, left: r.left }
        : { top: r.bottom + 6, left: r.left },
    );
  }, [open, anchorRef, placement]);

  useEffect(() => {
    if (!open) return;

    // Ignore the click that opened us — the listener attaches during the same
    // event that toggled `open`, and could otherwise close immediately.
    let armed = false;
    const arm = window.setTimeout(() => {
      armed = true;
    }, 0);

    const onDown = (e: MouseEvent) => {
      if (!armed) return;
      if (
        ref.current &&
        !ref.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(arm);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, anchorRef]);

  if (!open || !pos) return null;

  const inTeamspace = space.kind === "teamspace";
  const busy = switchWorkspace.isPending || createWorkspace.isPending;

  const openSettings = () => {
    setActiveId("settings");
    onOpenChange(true);
    onClose();
  };

  const openInvite = () => {
    setActiveId("people");
    onOpenChange(true);
    onClose();
  };

  // Switching to ANOTHER workspace changes membership (RPC + cache reset).
  // Picking your CURRENT workspace while inside a teamspace just leaves the
  // teamspace — a URL change, no RPC.
  const handleWorkspace = (targetId: string) => {
    if (targetId === workspace?.id) {
      if (inTeamspace) goToSpace(null);
      onClose();
      return;
    }
    switchWorkspace.mutate(targetId, {
      onSuccess: () => {
        goToSpace(null, targetId);
        onClose();
      },
    });
  };

  const handleCreate = () => {
    createWorkspace.mutate(t("workspace.newDefaultName", "New workspace"), {
      onSuccess: () => {
        navigate({ to: "/" });
        onClose();
      },
    });
  };

  // Shared sign-out: same as the user menu (local fallback when offline,
  // asks first if something hasn't synced yet).
  const logout = async () => {
    onClose();
    try {
      await requestSignOut(queryClient);
    } catch (e) {
      console.error("sign-out failed:", e);
    }
  };

  const header =
    space.kind === "teamspace" ? (
      <div className="ws-switch__header">
        <span className="ws-switch__ws-icon">
          {space.page ? (
            <PageItemIcon
              cover={space.page.cover}
              styles={{ width: 18, height: 18, fontSize: 18 }}
            />
          ) : null}
        </span>
        <div className="ws-switch__ws-text">
          <span className="ws-switch__ws-name">
            {space.page?.title || t("teamspaces.untitled")}
          </span>
          <span className="ws-switch__ws-meta">
            {t("workspace.teamspace", "Teamspace")}
            {space.teamspace && (
              <>
                {" · "}
                {t("workspace.memberCount", {
                  count: effectiveMemberCount(
                    space.teamspace,
                    groups as Group[],
                  ),
                })}
              </>
            )}
          </span>
        </div>
      </div>
    ) : (
      <div className="ws-switch__header">
        <span className="ws-switch__ws-icon">
          {workspace ? <WorkspaceGlyph ws={workspace} size={18} /> : "?"}
        </span>
        <div className="ws-switch__ws-text">
          <span className="ws-switch__ws-name">{workspace?.name ?? ""}</span>
          <span className="ws-switch__ws-meta">
            {t("workspace.plan.free", "Free Plan")} ·{" "}
            {t("workspace.memberCount", {
              count: (people as Person[]).length,
            })}
          </span>
        </div>
      </div>
    );

  return createPortal(
    <Card
      ref={ref}
      className="ws-switch"
      style={{ top: pos.top, bottom: pos.bottom, left: pos.left }}
      role="menu"
    >
      {header}

      <div className="ws-switch__divider" />

      {inTeamspace ? (
        <Row
          icon={<ArrowLeft size={16} />}
          label={t("workspace.backTo", {
            name: workspace?.name ?? "",
            defaultValue: "Back to {{name}}",
          })}
          onClick={() => {
            goToSpace(null);
            onClose();
          }}
        />
      ) : (
        <>
          <Row
            icon={<ArrowUpCircle size={16} />}
            label={t("workspace.upgrade", "Upgrade")}
            accent
            onClick={onClose}
          />
          <Row
            icon={<Mail size={16} />}
            label={t("workspace.inviteMembers", "Invite members")}
            onClick={openInvite}
          />
        </>
      )}
      <Row
        icon={<Settings size={16} />}
        label={t("workspace.settings", "Settings")}
        onClick={openSettings}
      />
      <Row
        icon={<UserPlus size={16} />}
        label={t("workspace.addAccount", "Add account")}
        disabled
        title={t("workspace.comingSoon", "Coming soon")}
      />

      <div className="ws-switch__divider" />

      {person?.email && <div className="ws-switch__email">{person.email}</div>}

      <div className="ws-switch__section-label">
        {t("workspace.sectionWorkspaces", "Workspaces")}
      </div>
      {myWorkspaces.map((ws) => (
        <Row
          key={ws.id}
          icon={
            <span className="ws-switch__list-icon">
              <WorkspaceGlyph ws={ws} size={16} />
            </span>
          }
          label={ws.name}
          trailing={
            !inTeamspace && ws.id === workspace?.id ? (
              <Check size={15} />
            ) : undefined
          }
          disabled={busy}
          onClick={() => handleWorkspace(ws.id)}
        />
      ))}

      <Row
        icon={<Plus size={16} />}
        label={
          createWorkspace.isPending
            ? t("workspace.creating", "Creating…")
            : t("workspace.new", "New workspace")
        }
        accent
        disabled={busy}
        onClick={handleCreate}
      />

      <div className="ws-switch__divider" />

      <Row
        icon={<span style={{ width: 16 }} />}
        label={t("workspace.logout", "Log out")}
        onClick={logout}
      />
    </Card>,
    document.body,
  );
}
