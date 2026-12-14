import { useTranslation } from "react-i18next";
import { X } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import type { DatabaseProperty } from "src/types";

// Fields inside the database block: keep the editor from taking their keys
// and clicks.
const keepKeys = {
  onKeyDownCapture: (e: React.SyntheticEvent) => e.stopPropagation(),
  onMouseDown: (e: React.SyntheticEvent) => e.stopPropagation(),
};

/** The choices of a single or multiple choice question, edited in place:
 *  click one to rename it, × to remove it. */
export function FormChoiceList({
  property,
  disabled,
  onChange,
}: {
  property: DatabaseProperty;
  disabled?: boolean;
  onChange: (next: DatabaseProperty) => void;
}) {
  const { t } = useTranslation();
  const config = property.config;
  if (config.type !== "select" && config.type !== "multi_select") return null;
  const multi = config.type === "multi_select";
  const options = config.options;

  const set = (next: typeof options) =>
    onChange({ ...property, config: { ...config, options: next } });

  return (
    <div className="db-form__choices">
      {options.map((o) => (
        <div key={o.id} className="db-form__option">
          <span
            className={`db-form__option-mark${multi ? " is-multi" : ""}`}
            aria-hidden
          />
          <input
            key={`${o.id}-${o.label}`}
            className="db-form__option-input"
            defaultValue={o.label}
            aria-label={t("database.form.option")}
            disabled={disabled}
            {...keepKeys}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (!v) {
                e.target.value = o.label;
                return;
              }
              if (v !== o.label)
                set(options.map((x) => (x.id === o.id ? { ...x, label: v } : x)));
            }}
          />
          {!disabled && options.length > 1 && (
            <Button
              variant="ghost"
              size="small"
              className="db-form__option-remove"
              aria-label={t("database.form.removeOption")}
              tooltip={t("database.form.removeOption")}
              onClick={() => set(options.filter((x) => x.id !== o.id))}
            >
              <X className="tiptap-button-icon" size={14} />
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
