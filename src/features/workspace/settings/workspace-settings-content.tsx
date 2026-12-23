import { UploadedIcon } from "src/components/uploaded-icon/uploaded-icon";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "src/components/tiptap-ui-primitive/input";
import { Separator } from "src/components/tiptap-ui-primitive/separator";
import {
  useCurrentWorkspace,
  useManageWorkspace,
} from "src/hooks/use-workspaces";
import { useCurrentPerson } from "src/hooks/use-session";
import type {
  Theme,
  WorkspaceLanguage,
  InviteLanding,
  SwitchLanding,
  WorkspaceSettings,
} from "src/types";
import "./workspace-settings-content.scss";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { IconPickerPopover } from "src/features/pages/cover";
import { useRecentPages } from "src/hooks/use-pages";
import { AccentSwatches } from "src/components/accent-swatches/accent-swatches";
import { canBeWorkspaceBanner } from "src/lib/banner-page";

export function SettingRow({
  label,
  description,
  stacked = false,
  children,
}: {
  label: string;
  description?: string;
  /** Control below the text instead of beside it (wide controls). */
  stacked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`ws-setting-row${stacked ? " ws-setting-row--stacked" : ""}`}
    >
      <div className="ws-setting-row__text">
        <span className="ws-setting-row__label">{label}</span>
        {description && (
          <span className="ws-setting-row__desc">{description}</span>
        )}
      </div>
      <div className="ws-setting-row__control">{children}</div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className={`ws-toggle${checked ? " is-on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="ws-toggle__thumb" />
    </button>
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <select
      className="ws-select"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function WorkspaceIconField({
  icon,
  iconColor,
  iconTarget,
  disabled,
  onSelect,
  onRemove,
}: {
  icon: string | null;
  iconColor: string | null;
  iconTarget: string | null;
  disabled: boolean;
  onSelect: (name: string, color?: string, target?: string) => void;
  onRemove: () => void;
}) {
  const trigger = (
    <Button
      type="button"
      variant="ghost"
      disabled={disabled}
      style={{
        width: 36,
        height: 36,
        padding: 0,
        border: "1px solid var(--tt-border-color)",
        borderRadius: "var(--tt-radius-md)",
      }}
    >
      {icon ? (
        iconTarget === "Emoji" ? (
          <span style={{ fontSize: 20, lineHeight: 1 }}>{icon}</span>
        ) : iconTarget === "Upload" ? (
          <UploadedIcon src={icon} size={24} />
        ) : (
          <DynamicIcon
            name={icon}
            style={{
              width: 20,
              height: 20,
              color: iconColor ?? "currentColor",
            }}
          />
        )
      ) : (
        <span style={{ fontSize: 12, opacity: 0.6 }}>—</span>
      )}
    </Button>
  );

  if (disabled) return trigger;

  return (
    <IconPickerPopover
      onSelect={(name, color, target) => onSelect(name, color, target)}
      onRemove={icon ? onRemove : undefined}
      side="left"
    >
      {trigger}
    </IconPickerPopover>
  );
}

export function WorkspaceSettingsContent() {
  const { t, i18n } = useTranslation();
  const { renameAsync, setIconAsync, setSettingAsync } = useManageWorkspace();
  const { person } = useCurrentPerson();

  const isOwner = person?.role === "owner";

  const [nameDraft, setNameDraft] = useState<string | null>(null);

  const { workspace } = useCurrentWorkspace();

  const { data } = useRecentPages();
  const allPages = useMemo(() => data ?? [], [data]);
  const bannerOptions = useMemo(
    () => allPages.filter((p) => canBeWorkspaceBanner(p, workspace?.id)),
    [allPages, workspace?.id],
  );

  if (!workspace) {
    return (
      <div className="ws-settings-content__empty">
        {t("settings.workspace.loading", "Loading workspace…")}
      </div>
    );
  }

  const s = workspace.settings;
  const commitName = () => {
    const next = (nameDraft ?? workspace.name).trim();
    setNameDraft(null);
    if (next && next !== workspace.name) renameAsync(workspace.id, next);
  };

  const set = <K extends keyof WorkspaceSettings>(
    key: K,
    value: WorkspaceSettings[K],
  ) => {
    if (!isOwner) return;
    setSettingAsync(workspace.id, key, value);
  };

  return (
    <div className="ws-settings-content">
      {!isOwner && (
        <div className="ws-settings-content__notice">
          {t(
            "settings.workspace.readOnly",
            "Only the workspace owner can change these settings.",
          )}
        </div>
      )}

      <SettingRow
        label={t("settings.workspace.icon", "Icon")}
        description={t(
          "settings.workspace.iconDesc",
          "Shown next to your workspace name in the sidebar.",
        )}
      >
        <WorkspaceIconField
          icon={workspace.icon}
          iconColor={workspace.iconColor}
          iconTarget={workspace.iconTarget}
          disabled={!isOwner}
          onSelect={(name, color, target) =>
            setIconAsync(workspace.id, name, color, target)
          }
          onRemove={() => setIconAsync(workspace.id, null)}
        />
      </SettingRow>

      <SettingRow
        label={t("settings.workspace.name", "Name")}
        description={t(
          "settings.workspace.nameDesc",
          "The name of your workspace, shown in the sidebar.",
        )}
      >
        <Input
          value={nameDraft ?? workspace.name}
          disabled={!isOwner}
          onChange={(e) => setNameDraft(e.currentTarget.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </SettingRow>

      <SettingRow
        label={t("settings.workspace.banner", "Home Banner")}
        description={t(
          "settings.workspace.bannerDesc",
          "A page shown at the top of everyone's Home: its cover, first lines and pages.",
        )}
      >
        <Select<string>
          value={s.bannerPageId ?? ""}
          disabled={!isOwner}
          onChange={(v) => set("bannerPageId", v || null)}
          options={[
            { value: "", label: t("settings.workspace.noBanner", "No banner") },
            ...bannerOptions.map((p) => ({
              value: p.id,
              label: p.title || t("page.untitled"),
            })),
          ]}
        />
      </SettingRow>
      <SettingRow
        stacked
        label={t("settings.workspace.accent", "Accent colour")}
        description={t(
          "settings.workspace.accentDesc",
          "Used for the banner, New page, tabs and links in this workspace.",
        )}
      >
        <AccentSwatches
          value={s.accentColor ?? null}
          onChange={(c) => set("accentColor", c)}
          autoLabel={t("settings.workspace.accentAuto", "Folio purple")}
          disabled={!isOwner}
        />
      </SettingRow>

      <Separator orientation="horizontal" />

      <SettingRow
        label={t("settings.workspace.theme", "Default theme")}
        description={t(
          "settings.workspace.themeDesc",
          "The theme for this workspace.",
        )}
      >
        <Select<Theme>
          value={s.defaultTheme}
          disabled={!isOwner}
          onChange={(v) => set("defaultTheme", v)}
          options={[
            { value: "system", label: t("settings.theme.system", "System") },
            { value: "light", label: t("settings.theme.light", "Light") },
            { value: "dark", label: t("settings.theme.dark", "Dark") },
          ]}
        />
      </SettingRow>

      <SettingRow
        label={t("settings.workspace.language", "Language")}
        description={t(
          "settings.workspace.languageDesc",
          "The default language for this workspace.",
        )}
      >
        <Select<WorkspaceLanguage>
          value={s.language}
          disabled={!isOwner}
          onChange={(v) => {
            i18n.changeLanguage(v);
            set("language", v);
          }}
          options={[
            { value: "en", label: "English" },
            { value: "fr", label: "Français" },
            { value: "pt-BR", label: "Português (Brasil)" },
          ]}
        />
      </SettingRow>

      <Separator orientation="horizontal" />

      <SettingRow
        label={t("settings.workspace.landingInvite", "Invited members land on")}
        description={t(
          "settings.workspace.landingInviteDesc",
          "The first page someone sees when they join by invite.",
        )}
      >
        <Select<InviteLanding>
          value={s.landingOnInvite}
          disabled={!isOwner}
          onChange={(v) => set("landingOnInvite", v)}
          options={[
            {
              value: "welcome",
              label: t("settings.landing.welcome", "Welcome page"),
            },
            {
              value: "top-page",
              label: t("settings.landing.topPage", "Top page in sidebar"),
            },
            {
              value: "library",
              label: t("settings.landing.library", "Library"),
            },
          ]}
        />
      </SettingRow>

      <SettingRow
        label={t(
          "settings.workspace.landingSwitch",
          "On switching to this workspace",
        )}
        description={t(
          "settings.workspace.landingSwitchDesc",
          "Where you land when you switch into this workspace.",
        )}
      >
        <Select<SwitchLanding>
          value={s.landingOnSwitch}
          disabled={!isOwner}
          onChange={(v) => set("landingOnSwitch", v)}
          options={[
            {
              value: "last-visited",
              label: t("settings.landing.lastVisited", "Last visited page"),
            },
            {
              value: "top-page",
              label: t("settings.landing.topPage", "Top page in sidebar"),
            },
            {
              value: "library",
              label: t("settings.landing.library", "Library"),
            },
          ]}
        />
      </SettingRow>

      <Separator orientation="horizontal" />

      <SettingRow
        label={t("settings.workspace.peopleDirectory", "People directory")}
        description={t(
          "settings.workspace.peopleDirectoryDesc",
          "Enable the people directory and profile pages for this workspace.",
        )}
      >
        <Toggle
          checked={s.peopleDirectoryEnabled}
          disabled={!isOwner}
          onChange={(v) => set("peopleDirectoryEnabled", v)}
        />
      </SettingRow>

      <SettingRow
        label={t(
          "settings.workspace.recentActivity",
          "Show recent activity on profiles",
        )}
        description={t(
          "settings.workspace.recentActivityDesc",
          "Show people's recently created and edited pages, and their recent comments.",
        )}
      >
        <Toggle
          checked={s.showRecentActivityOnProfiles}
          disabled={!isOwner || !s.peopleDirectoryEnabled}
          onChange={(v) => set("showRecentActivityOnProfiles", v)}
        />
      </SettingRow>

      <SettingRow
        label={t("settings.workspace.hoverCards", "Hover cards")}
        description={t(
          "settings.workspace.hoverCardsDesc",
          "Show a person's profile info when you hover over their name.",
        )}
      >
        <Toggle
          checked={s.hoverCardsEnabled}
          disabled={!isOwner || !s.peopleDirectoryEnabled}
          onChange={(v) => set("hoverCardsEnabled", v)}
        />
      </SettingRow>

      <SettingRow
        label={t("settings.workspace.sharedApproval")}
        description={t("settings.workspace.sharedApprovalDesc")}
      >
        <Toggle
          checked={!!s.sharedNeedsApproval}
          disabled={!isOwner}
          onChange={(v) => set("sharedNeedsApproval", v)}
        />
      </SettingRow>
    </div>
  );
}
