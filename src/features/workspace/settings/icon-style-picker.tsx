import { useTranslation } from "react-i18next";
import { Bell, Gear, House } from "@phosphor-icons/react";
import { ICON_WEIGHTS, useIconWeight } from "src/components/icons/icon-weight";
import type { IconLook } from "src/components/icons/icon-style";
import "./icon-style-picker.scss";

// What each look is called (iconStyle.* in common.json).
const LABEL: Record<IconLook, string> = {
  thin: "iconStyle.thin",
  light: "iconStyle.light",
  regular: "iconStyle.regular",
  bold: "iconStyle.bold",
  fill: "iconStyle.filled",
  duotone: "iconStyle.duotone",
};

// My settings › Icon style: a card per look, each drawing three icons the way
// the app will. Picking one redraws every Phosphor icon straight away.
export function IconStylePicker() {
  const { t } = useTranslation();
  const [weight, setWeight] = useIconWeight();

  return (
    <div className="icon-style-setting">
      <div className="ws-setting-row__text">
        <span className="ws-setting-row__label">
          {t("settings.mySettings.iconStyle", "Icon style")}
        </span>
        <span className="ws-setting-row__desc">
          {t(
            "settings.mySettings.iconStyleDesc",
            "How icons look across Folio on this device. Page icons with their own look keep it.",
          )}
        </span>
      </div>

      <div
        className="icon-style-grid"
        role="group"
        aria-label={t("settings.mySettings.iconStyle", "Icon style")}
      >
        {ICON_WEIGHTS.map((id) => (
          <button
            key={id}
            type="button"
            className="icon-style-option"
            aria-pressed={weight === id}
            onClick={() => setWeight(id)}
          >
            <span className="icon-style-option__glyphs" aria-hidden="true">
              <House size={22} weight={id} />
              <Bell size={22} weight={id} />
              <Gear size={22} weight={id} />
            </span>
            <span className="icon-style-option__name">{t(LABEL[id])}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
