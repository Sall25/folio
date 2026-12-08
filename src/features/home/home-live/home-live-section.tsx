import { memo, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-location";
import type { Page } from "src/types";
import { ArrowRight, ExternalLink, Radio } from "src/components/icons";
import { LIVE_SESSION_MAX_AGE_MS } from "src/api/live-sessions";
import { useLiveSessions } from "src/hooks/use-live-sessions";
import { spacePagePath } from "src/hooks/use-current-space";
import { formatClock } from "src/components/tiptap-node/live-activity-node/live-types";
import "../home-recent-row.scss";
import "./home-live-section.scss";

// Home: live sessions going on right now, on pages you can open. A session
// shows here by itself when its host goes live and leaves when they end it
// (see 062_live_sessions.sql). With none going, a card that says so.
// `pages` is the page list Home already filtered for the current space.
export const HomeLiveSection = memo(function HomeLiveSection({
  pages,
}: {
  pages: Page[];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: sessions = [] } = useLiveSessions();

  // The clock the "live for" times read from.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (sessions.length === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [sessions.length]);

  const live = useMemo(
    () =>
      sessions
        .filter((s) => now - s.startedAt < LIVE_SESSION_MAX_AGE_MS)
        .map((s) => ({
          session: s,
          page: pages.find((p) => p.id === s.pageId && p.deletedAt == null),
        }))
        .filter(
          (row): row is { session: (typeof sessions)[number]; page: Page } =>
            !!row.page,
        ),
    [sessions, pages, now],
  );

  return (
    <section className="home-recent" aria-labelledby="home-live-title">
      <h2 id="home-live-title" className="home-recent__title">
        <Radio size={15} aria-hidden />
        {t("home.live.title", "Live now")}
      </h2>

      {live.length === 0 ? (
        <div className="home-live home-live--empty">
          <Radio size={40} strokeWidth={1.4} aria-hidden />
          <p>
            {t(
              "home.live.empty",
              "Live sessions on pages you can open show up here while they're going on.",
            )}
          </p>
        </div>
      ) : (
        <div className="home-live__list">
          {live.map(({ session, page }) => {
            const open = () =>
              navigate({ to: spacePagePath(page.teamspaceId ?? null, page.id) });
            const name = session.title || page.title || t("page.untitled");
            return (
              <article className="home-live" key={session.id}>
                <div className="home-live__main">
                  <div className="home-live__row">
                    <span className="home-live__pill">
                      <i />
                      {t("liveActivity.live", "LIVE")}
                    </span>
                    <span className="home-live__time">
                      {formatClock(now - session.startedAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="home-live__title"
                    onClick={open}
                  >
                    {name}
                  </button>
                  <p className="home-live__meta">
                    {session.hostName
                      ? t("home.live.hostedBy", "{{name}} · {{page}}", {
                          name: session.hostName,
                          page: page.title || t("page.untitled"),
                        })
                      : page.title || t("page.untitled")}
                  </p>
                </div>
                <div className="home-live__actions">
                  {session.streamUrl && (
                    <a
                      className="home-live__link"
                      href={session.streamUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink size={14} aria-hidden />
                      {t("liveActivity.openStream", "Open stream")}
                    </a>
                  )}
                  <button
                    type="button"
                    className="home-live__join"
                    onClick={open}
                  >
                    {t("home.live.join", "Join")}
                    <ArrowRight size={14} aria-hidden />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
});
