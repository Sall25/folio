import { useTranslation } from "react-i18next";
import type { DatabaseView, FormSubmitColor, FormView } from "src/types";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  CardGroupLabel,
  CardItemGroup,
} from "src/components/tiptap-ui-primitive/card";
import { Input } from "src/components/tiptap-ui-primitive/input";
import { TextareaAutosize } from "src/components/tiptap-ui-primitive/textarea-auto-size";
import { FORM_SUBMIT_COLORS } from "../../forms/form-logic";
import type { UseDatabaseReturn } from "../../hooks";
import "./form-customize.scss";

/** Customize (a View options panel of a form): the submit button's text and colour, and what people read
 *  after they answer (a title and a message). */
export function FormCustomize({
  view,
  db,
}: {
  view: FormView;
  db: UseDatabaseReturn;
}) {
  const { t } = useTranslation();
  const patch = (next: Partial<FormView>) =>
    db.updateView(view.id, next as Partial<DatabaseView>);
  const submit = view.submit ?? {};
  const confirmation = view.confirmation ?? {};
  const setSubmit = (next: Partial<typeof submit>) =>
    patch({ submit: { ...submit, ...next } });
  const setConfirmation = (next: Partial<typeof confirmation>) =>
    patch({ confirmation: { ...confirmation, ...next } });
  const colorName = (id: FormSubmitColor | undefined) =>
    t(`database.form.customize.colors.${id ?? "default"}`);

  return (
    <div className="form-customize">
        <CardItemGroup className="form-customize__section">
          <CardGroupLabel>{t("database.form.customize.submit")}</CardGroupLabel>
          <div className="form-customize__field">
            <span className="form-customize__caption">
              {t("database.form.customize.text")}
            </span>
            <Input
              key={`submit-${view.id}`}
              defaultValue={submit.label ?? ""}
              placeholder={t("database.form.submit")}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (submit.label ?? ""))
                  setSubmit({ label: v || undefined });
              }}
            />
          </div>
          <div className="form-customize__field">
            <span className="form-customize__caption">
              {t("database.form.customize.color")}
            </span>
            <div
              className="form-customize__colors"
              role="radiogroup"
              aria-label={t("database.form.customize.color")}
            >
              <Button
                variant="ghost"
                className="form-customize__swatch is-default"
                role="radio"
                aria-checked={!submit.color}
                aria-label={colorName(undefined)}
                tooltip={colorName(undefined)}
                onClick={() => setSubmit({ color: undefined })}
              />
              {FORM_SUBMIT_COLORS.map((c) => (
                <Button
                  key={c.id}
                  variant="ghost"
                  className="form-customize__swatch"
                  style={{ background: c.value }}
                  role="radio"
                  aria-checked={submit.color === c.id}
                  aria-label={colorName(c.id)}
                  tooltip={colorName(c.id)}
                  onClick={() => setSubmit({ color: c.id })}
                />
              ))}
            </div>
          </div>
        </CardItemGroup>

        <CardItemGroup className="form-customize__section">
          <CardGroupLabel>
            {t("database.form.customize.confirmation")}
          </CardGroupLabel>
          <div className="form-customize__field">
            <span className="form-customize__caption">
              {t("database.form.customize.confirmTitle")}
            </span>
            <Input
              key={`ctitle-${view.id}`}
              defaultValue={confirmation.title ?? ""}
              placeholder={t("database.form.thanks")}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (confirmation.title ?? ""))
                  setConfirmation({ title: v || undefined });
              }}
            />
          </div>
          <div className="form-customize__field">
            <span className="form-customize__caption">
              {t("database.form.customize.confirmBody")}
            </span>
            <TextareaAutosize
              key={`cbody-${view.id}`}
              minRows={3}
              maxRows={8}
              autoFocusEnd={false}
              defaultValue={confirmation.message ?? ""}
              placeholder={t("database.form.thanksHint")}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (confirmation.message ?? ""))
                  setConfirmation({ message: v || undefined });
              }}
            />
          </div>
        </CardItemGroup>
    </div>
  );
}
