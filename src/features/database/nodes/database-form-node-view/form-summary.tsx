import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { ID } from "src/types";
import { getFormSummary, type FormSummary } from "src/api/forms";
import "./form-summary.scss";

const percent = (count: number, of: number) =>
  of > 0 ? Math.round((count / of) * 100) : 0;

/** How a form was answered: for each question, who answered and how the
 *  choices split. Read by the server, for people who can edit the database. */
export function FormSummaryPanel({
  sourceId,
  viewId,
}: {
  sourceId: ID;
  viewId: ID;
}) {
  const { t } = useTranslation();
  const summary = useQuery({
    queryKey: ["form-summary", sourceId, viewId],
    queryFn: () => getFormSummary(sourceId, viewId),
    staleTime: 0,
    gcTime: 0,
    networkMode: "always",
  });

  if (summary.isPending)
    return <p className="form-summary__note">{t("database.form.loading")}</p>;
  if (summary.isError || !summary.data)
    return (
      <p className="form-summary__note">{t("database.form.summaryFailed")}</p>
    );

  const { total, questions } = summary.data;
  if (total === 0)
    return (
      <p className="form-summary__note">{t("database.form.summaryEmpty")}</p>
    );

  return (
    <div className="form-summary">
      <p className="form-summary__total">
        {t("database.form.summaryTotal", { count: total })}
      </p>
      {questions.map((q) => (
        <section key={q.propertyId} className="form-summary__question">
          <h3 className="form-summary__name">{q.name}</h3>
          <span className="form-summary__answered">
            {t("database.form.summaryAnswered", {
              answered: q.answered,
              total,
            })}
          </span>
          {q.options?.map((o) => (
            <div key={o.id} className="form-summary__row">
              <span className="form-summary__label">
                {q.type === "checkbox"
                  ? t(
                      o.id === "true"
                        ? "database.form.checked"
                        : "database.form.unchecked",
                    )
                  : o.label}
              </span>
              <span className="form-summary__bar" aria-hidden>
                <span
                  className="form-summary__fill"
                  style={{ width: `${percent(o.count, total)}%` }}
                />
              </span>
              <span className="form-summary__count">
                {o.count} · {percent(o.count, total)}%
              </span>
            </div>
          ))}
          {q.stats && <NumberStats stats={q.stats} />}
        </section>
      ))}
    </div>
  );
}

function NumberStats({
  stats,
}: {
  stats: NonNullable<FormSummary["questions"][number]["stats"]>;
}) {
  const { t } = useTranslation();
  const fmt = (n: number) =>
    new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(n);
  return (
    <div className="form-summary__stats">
      <span>
        {t("database.form.statMin")} <b>{fmt(stats.min)}</b>
      </span>
      <span>
        {t("database.form.statAvg")} <b>{fmt(stats.avg)}</b>
      </span>
      <span>
        {t("database.form.statMax")} <b>{fmt(stats.max)}</b>
      </span>
    </div>
  );
}
