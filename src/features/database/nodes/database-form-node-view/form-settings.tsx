import { useTranslation } from "react-i18next";
import type { DatabaseView, FormAudience, FormView, Group } from "src/types";
import { useGroups } from "src/hooks/use-groups";
import { useCurrentPerson } from "src/hooks/use-session";
import { safeRedirect } from "../../forms/form-logic";
import type { UseDatabaseReturn } from "../../hooks";
import { MenuRow } from "../../components/menu-row";
import "./form-settings.scss";

/** epoch ms ⇄ the value of an <input type="datetime-local">. */
function toLocalInput(ms: number | null | undefined): string {
  if (ms == null) return "";
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A form view's settings: who can answer (in Share form), and when it
 *  takes answers (in View options). Both when no section is given. */
export function FormSettings({
  view,
  db,
  section,
}: {
  view: FormView;
  db: UseDatabaseReturn;
  section?: "who" | "answers";
}) {
  const { t } = useTranslation();
  const groups = (useGroups().data ?? []) as Group[];
  const patch = (next: Partial<FormView>) =>
    db.updateView(view.id, next as Partial<DatabaseView>);
  const setAudience = (audience: FormAudience) => patch({ audience });
  const picked = view.audience?.kind === "groups" ? view.audience.groupIds : [];
  const { person } = useCurrentPerson();
  const confirmation = view.confirmation ?? {};
  const setConfirmation = (next: Partial<typeof confirmation>) =>
    patch({ confirmation: { ...confirmation, ...next } });
  const notified = !!person && (view.notify ?? []).includes(person.id);

  return (
    <div className="form-settings">
      {section !== "answers" && (
        <>
          <span className="form-settings__title">
            {t("database.form.whoCanAnswer")}
          </span>
          <MenuRow
            label={t("database.form.everyoneInWorkspace")}
            selected={!view.audience || view.audience.kind === "workspace"}
            onClick={() => setAudience({ kind: "workspace" })}
          />
          <MenuRow
            label={t("database.form.anyoneWithLink")}
            selected={view.audience?.kind === "link"}
            onClick={() => setAudience({ kind: "link" })}
          />
          <MenuRow
            label={t("database.form.someGroups")}
            selected={view.audience?.kind === "groups"}
            onClick={() => setAudience({ kind: "groups", groupIds: picked })}
          />
          {view.audience?.kind === "link" && (
            <span className="form-settings__note">
              {t("database.form.linkNote")}
            </span>
          )}
          {view.audience?.kind === "groups" && (
            <div className="form-settings__groups">
              {groups.length === 0 && (
                <span className="form-settings__note">
                  {t("database.form.noGroups")}
                </span>
              )}
              {groups.map((g) => {
                const on = picked.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    className="form-settings__chip"
                    aria-pressed={on}
                    data-on={on || undefined}
                    onClick={() =>
                      setAudience({
                        kind: "groups",
                        groupIds: on
                          ? picked.filter((id) => id !== g.id)
                          : [...picked, g.id],
                      })
                    }
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {section !== "who" && (
        <>
          <span className="form-settings__title">
            {t("database.form.answersTitle")}
          </span>
          <MenuRow
            label={t("database.form.accepting")}
            toggle
            checked={!view.closed}
            onToggle={() => patch({ closed: !view.closed })}
          />
          <MenuRow
            label={t("database.form.onePerPerson")}
            toggle
            checked={view.onePerPerson !== false}
            onToggle={() =>
              patch({ onePerPerson: view.onePerPerson === false })
            }
          />
          <label className="form-settings__field">
            <span>{t("database.form.closesAt")}</span>
            <input
              type="datetime-local"
              className="form-settings__date"
              value={toLocalInput(view.closesAt)}
              onChange={(e) =>
                patch({
                  closesAt: e.target.value
                    ? new Date(e.target.value).getTime()
                    : null,
                })
              }
            />
          </label>
          <span className="form-settings__note">
            {t("database.form.privacyNote")}
          </span>

          <span className="form-settings__title">
            {t("database.form.afterTitle")}
          </span>
          <label className="form-settings__block">
            <span>{t("database.form.confirmMessage")}</span>
            <textarea
              key={`msg-${view.id}`}
              className="form-settings__input"
              rows={2}
              defaultValue={confirmation.message ?? ""}
              placeholder={t("database.form.thanks")}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v !== (confirmation.message ?? ""))
                  setConfirmation({ message: v || undefined });
              }}
            />
          </label>
          <MenuRow
            label={t("database.form.allowAnother")}
            toggle
            checked={!!confirmation.allowAnother}
            onToggle={() =>
              setConfirmation({ allowAnother: !confirmation.allowAnother })
            }
          />
          <label className="form-settings__block">
            <span>{t("database.form.redirectTo")}</span>
            <input
              key={`redirect-${view.id}`}
              className="form-settings__input"
              type="url"
              inputMode="url"
              defaultValue={confirmation.redirectUrl ?? ""}
              placeholder="https://"
              onBlur={(e) => {
                const v = e.target.value.trim();
                // Only an http or https address is kept.
                const next = v === "" ? undefined : (safeRedirect(v) ?? undefined);
                if (next !== confirmation.redirectUrl)
                  setConfirmation({ redirectUrl: next });
                if (v !== "" && !next) e.target.value = "";
              }}
            />
          </label>

          {person && (
            <>
              <span className="form-settings__title">
                {t("database.form.notifyTitle")}
              </span>
              <MenuRow
                label={t("database.form.notifyMe")}
                toggle
                checked={notified}
                onToggle={() =>
                  patch({
                    notify: notified
                      ? (view.notify ?? []).filter((id) => id !== person.id)
                      : [...(view.notify ?? []), person.id],
                  })
                }
              />
              <span className="form-settings__note">
                {t("database.form.notifyNote")}
              </span>
            </>
          )}
        </>
      )}
    </div>
  );
}
