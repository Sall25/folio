import { useTranslation } from "react-i18next";
import { Plus, X } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { Separator } from "src/components/tiptap-ui-primitive/separator";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { PROPERTY_TYPE_ICONS } from "src/types/property-type-meta";
import type { DatabaseProperty, PropertyType } from "src/types";
import { formTypeKey } from "../../forms/form-logic";
import "./form-question-options.scss";

/** A round + that adds a question: under the last one, or (`between`) in the
 *  gap above one, shown while the pointer is in that gap. It puts an empty
 *  card where the new question will be and "Select type" below it; a choice
 *  fills the card in as that question, closing the panel takes the card away. */
export function FormAddQuestion({
  between,
  open,
  onOpenChange,
  types,
  unasked,
  onPickType,
  onPickProperty,
}: {
  between?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  types: PropertyType[];
  /** Properties of the database no question asks yet. */
  unasked: DatabaseProperty[];
  onPickType: (type: PropertyType) => void;
  onPickProperty: (id: DatabaseProperty["id"]) => void;
}) {
  const { t } = useTranslation();

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <div
        className={between && !open ? "db-form__gap" : "db-form__add-zone"}
      >
        {open ? (
          <PopoverAnchor asChild>
            <div className="db-form__card db-form__placeholder" />
          </PopoverAnchor>
        ) : (
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              className={between ? "db-form__add is-between" : "db-form__add"}
              aria-label={t("database.form.addQuestion")}
              tooltip={t("database.form.addQuestion")}
            >
              <Plus className="tiptap-button-icon" size={18} />
            </Button>
          </PopoverTrigger>
        )}
      </div>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={8}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <Card className="db-form-opts db-form-opts--pick">
          <CardBody>
            <div className="db-form-opts__head">
              <span className="db-form-opts__title">
                {t("database.form.selectType")}
              </span>
              <Button
                variant="ghost"
                size="small"
                className="db-form-opts__close"
                aria-label={t("database.form.opts.close")}
                onClick={() => onOpenChange(false)}
              >
                <X className="tiptap-button-icon" size={14} />
              </Button>
            </div>
            {types.map((type) => (
              <Button
                key={type}
                variant="ghost"
                className="db-form-pick__row"
                onClick={() => onPickType(type)}
              >
                <span className="db-form-pick__icon">
                  <DynamicIcon name={PROPERTY_TYPE_ICONS[type]} size={16} />
                </span>
                <span className="tiptap-button-text">
                  {t(formTypeKey(type))}
                </span>
              </Button>
            ))}
            {unasked.length > 0 && (
              <>
                <Separator orientation="horizontal" />
                <span className="db-form-opts__label">
                  {t("database.form.fromProperties")}
                </span>
                {unasked.map((p) => (
                  <Button
                    key={p.id}
                    variant="ghost"
                    className="db-form-pick__row"
                    onClick={() => onPickProperty(p.id)}
                  >
                    <span className="db-form-pick__icon">
                      <DynamicIcon
                        name={PROPERTY_TYPE_ICONS[p.config.type]}
                        size={16}
                      />
                    </span>
                    <span className="tiptap-button-text">{p.name}</span>
                  </Button>
                ))}
              </>
            )}
          </CardBody>
        </Card>
      </PopoverContent>
    </Popover>
  );
}
