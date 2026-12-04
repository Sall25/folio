import { memo } from "react";
import { useTranslation } from "react-i18next";
import type { Page } from "src/types";
import { Clock } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { useScrollFogMask } from "src/components/tiptap-ui-primitive/scroll-frog";
import { usePeopleById } from "src/hooks/use-people";
import { useCurrentPerson } from "src/hooks/use-session";
import { PageItemIcon } from "../pages/page-item/page-item-icon";
import { homeWhen } from "./home-time";
import "./home-recent-row.scss";

const editedAt = (p: Page) => p.updatedAt ?? p.createdAt;

// Home's recent pages as one row of cards that scrolls sideways. Each card:
// the page's cover (or a quiet panel when it has none) with its icon on it,
// the title on two lines, and who touched it last and when. The row fades
// out at an edge that has more to show (scroll-fog-mask).
export const HomeRecentRow = memo(function HomeRecentRow({
  pages,
  onOpen,
}: {
  pages: Page[];
  onOpen: (page: Page) => void;
}) {
  const { t, i18n } = useTranslation();
  const { person: me } = useCurrentPerson();
  const fogRef = useScrollFogMask();
  const people = usePeopleById(pages.map((p) => p.editedBy ?? p.ownerId));

  if (pages.length === 0) return null;

  return (
    <section className="home-recent" aria-labelledby="home-recent-title">
      <h2 id="home-recent-title" className="home-recent__title">
        <Clock size={15} aria-hidden />
        {t("home.recent")}
      </h2>

      <div ref={fogRef} className="home-recent__track scroll-fog-mask">
        {pages.map((p) => {
          const { coverImage, gradient, color } = p.cover;
          const hasCover = !!coverImage || !!gradient || !!color;
          const editorId = p.editedBy ?? p.ownerId;
          const isMe = editorId === me?.id;
          const editor = isMe || !editorId ? null : people.get(editorId);
          const editorName = isMe ? t("home.you") : (editor?.name ?? "—");
          return (
            <button
              key={p.id}
              type="button"
              className="home-recent__card"
              onClick={() => onOpen(p)}
            >
              <span
                className={`home-recent__cover${hasCover ? " has-cover" : ""}`}
                style={
                  !coverImage && (gradient || color)
                    ? { background: gradient ?? color ?? undefined }
                    : undefined
                }
              >
                {coverImage && (
                  <img
                    src={coverImage}
                    alt=""
                    loading="lazy"
                    style={{
                      objectPosition: `center ${p.cover.positionY ?? 50}%`,
                    }}
                  />
                )}
                <span className="home-recent__icon">
                  <PageItemIcon
                    cover={p.cover}
                    styles={{ width: 20, height: 20, fontSize: 17 }}
                  />
                </span>
              </span>
              <span className="home-recent__name">
                {p.title || t("page.untitled")}
              </span>
              <span className="home-recent__meta">
                <Avatar
                  name={editorName}
                  src={isMe ? me?.avatarUrl : editor?.avatarUrl}
                  size="xs"
                  showTooltip={false}
                />
                <span>{homeWhen(editedAt(p), t, i18n.language)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
});
