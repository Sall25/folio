import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  SbChevronRightIcon,
  SbComposeIcon,
  SbPageIcon,
  SbTeamsIcon,
} from "src/components/tiptap-icons/sidebar-icons";
import "./teamspace-actions-sheet.scss";

function Action({
  icon,
  label,
  hint,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="ts-sheet__action" onClick={onClick}>
      <span className="ts-sheet__action-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="ts-sheet__action-text">
        <span className="ts-sheet__action-label">{label}</span>
        <span className="ts-sheet__action-hint">{hint}</span>
      </span>
      <SbChevronRightIcon
        size={18}
        className="ts-sheet__action-chevron"
        aria-hidden
      />
    </button>
  );
}

// On a phone, tapping a teamspace in the sidebar closes the sidebar and
// opens this sheet: what do you want to do with it — open its page, go into
// the space, or add a page to it. The row's hover buttons (+ and →) have no
// place on a touch screen.
export function TeamspaceActionsSheet({
  title,
  canCreate,
  onClose,
  onOpenPage,
  onOpenSpace,
  onNewPage,
}: {
  title: string;
  canCreate: boolean;
  onClose: () => void;
  onOpenPage: () => void;
  onOpenSpace: () => void;
  onNewPage: () => void;
}) {
  const { t } = useTranslation();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  return createPortal(
    <div className="ts-sheet-backdrop" role="presentation" onClick={onClose}>
      <div
        className="ts-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ts-sheet__grab" aria-hidden="true" />
        <div className="ts-sheet__title">{title}</div>

        <Action
          icon={<SbPageIcon size={22} />}
          label={t("teamspaceSheet.openPage")}
          hint={t("teamspaceSheet.openPageHint")}
          onClick={run(onOpenPage)}
        />
        <Action
          icon={<SbTeamsIcon size={22} />}
          label={t("teamspaceSheet.openSpace")}
          hint={t("teamspaceSheet.openSpaceHint")}
          onClick={run(onOpenSpace)}
        />
        {canCreate && (
          <Action
            icon={<SbComposeIcon size={22} />}
            label={t("teamspaceSheet.newPage")}
            hint={t("teamspaceSheet.newPageHint")}
            onClick={run(onNewPage)}
          />
        )}

        <button type="button" className="ts-sheet__cancel" onClick={onClose}>
          {t("actions.cancel")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
