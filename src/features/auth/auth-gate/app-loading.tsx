import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LOAD_STAGES, useLoadedStages } from "src/lib/load-progress";

// The bar's floor: where the boot screen in index.html leaves it, so the
// hand-off from "HTML is loading" to the app's own bar doesn't jump.
const START = 0.08;
// How far into the current step the bar creeps while waiting on it, so it
// never looks stuck, but never claims a step is done before it is.
const CREEP_MAX = 0.85;

/**
 * The loading screen while the app starts: a progress bar in place of the
 * ring, so it reads as work being done. It fills by the start-up steps
 * actually finished (src/lib/load-progress.ts) and creeps within the step in
 * progress; the label names that step. Never moves backwards.
 */
export function AppLoading() {
  const { t } = useTranslation();
  const loaded = useLoadedStages();
  const done = LOAD_STAGES.filter((s) => loaded.has(s)).length;
  const current = LOAD_STAGES.find((s) => !loaded.has(s));

  // Creep inside the current step; it belongs to the step it was made for,
  // so a finished step never shows the previous one's creep (no step back).
  const [creep, setCreep] = useState({ step: 0, by: 0 });
  useEffect(() => {
    const id = window.setInterval(
      () =>
        setCreep((c) => {
          const by = c.step === done ? c.by : 0;
          return { step: done, by: by + (CREEP_MAX - by) * 0.12 };
        }),
      250,
    );
    return () => window.clearInterval(id);
  }, [done]);
  const inStep = creep.step === done ? creep.by : 0;

  const shown = Math.max(
    START,
    Math.min(1, (done + (current ? inStep : 0)) / LOAD_STAGES.length),
  );

  return (
    <div className="auth-gate-loading" role="status">
      <div
        className="auth-gate-loading__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(shown * 100)}
        aria-label={t("appLoading.title")}
      >
        <div
          className="auth-gate-loading__fill"
          style={{ width: `${shown * 100}%` }}
        />
        <div className="auth-gate-loading__label">
          {t(`appLoading.${current ?? "workspace"}`)}
        </div>
      </div>
    </div>
  );
}
