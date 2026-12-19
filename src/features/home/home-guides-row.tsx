import { memo, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  Group,
  Check,
  Database,
  Layers,
  MousePointerClick,
  Play,
  UsersRound,
} from "src/components/icons";
import { useScrollFogMask } from "src/components/tiptap-ui-primitive/scroll-frog";
import type { GuideIcon, HomeGuide } from "./home-guides";
import "./home-recent-row.scss";
import "./home-guides-row.scss";

// Each guide's glyph; the panel behind it takes its tint from the guide's
// position in the row (home-guides-row.scss).
const GLYPH: Record<GuideIcon, ComponentType<{ size?: number }>> = {
  start: Play,
  blocks: Group,
  databases: Database,
  collaborate: UsersRound,
  button: MousePointerClick,
  container: Layers,
};

// The "Learn Folio" guides as a row of cards under the recent pages: a
// screenshot of the help article it opens (or a tinted panel) with the
// guide's glyph, its title, the reading time, and a check once it has been
// opened. Scrolls sideways; the edges fade (scroll-fog-mask).
export const HomeGuidesRow = memo(function HomeGuidesRow({
  guides,
  readIds,
  onOpen,
}: {
  guides: HomeGuide[];
  readIds: string[];
  onOpen: (guide: HomeGuide) => void;
}) {
  const { t } = useTranslation();
  const fogRef = useScrollFogMask();
  if (guides.length === 0) return null;

  return (
    <section className="home-recent" aria-labelledby="home-guides-title">
      <h2 id="home-guides-title" className="home-recent__title">
        <BookOpen size={15} aria-hidden />
        {t("home.learn", "Learn")}
      </h2>

      <div ref={fogRef} className="home-recent__track scroll-fog-mask">
        {guides.map((g, i) => {
          const done = readIds.includes(g.id);
          const Glyph = GLYPH[g.icon];
          return (
            <button
              key={g.id}
              type="button"
              className="home-guide"
              data-tint={i % 6}
              onClick={() => onOpen(g)}
            >
              <span
                className={`home-guide__panel${g.cover ? " has-cover" : ""}`}
                aria-hidden
              >
                {g.cover && (
                  <img
                    className="home-guide__cover"
                    src={g.cover}
                    alt=""
                    loading="lazy"
                  />
                )}
                <span className="home-guide__glyph">
                  <Glyph size={g.cover ? 18 : 30} />
                </span>
              </span>
              <span className="home-guide__body">
                <span className="home-guide__title">
                  {t(g.titleKey, g.title)}
                </span>
                {done && (
                  <span
                    className="home-guide__done"
                    role="img"
                    aria-label={t("home.learnRead", "Read")}
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="home-guide__meta">
                <BookOpen size={14} aria-hidden />
                {t("home.readMinutes", "{{count}} min read", {
                  count: g.readMinutes,
                })}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
});
