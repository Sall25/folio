import { useTranslation } from "react-i18next";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { ROW_HEIGHT, rowTop } from "../../hooks/use-timeline-layout";
import "./timeline-card-body.scss";

// Three example cards on a timeline that has never held a page, so an empty
// one shows what it is for. They are the real bar's own markup, drawn by hand
// while the block is still a draft; opening one makes the database and the
// three pages (the node view does that, onOpen) and then opens that page.

/** Each card's first day, in days from today, and how many days it spans. */
export const SAMPLE_CARDS = [
  { from: -5, days: 5 },
  { from: -3, days: 5 },
  { from: -1, days: 5 },
] as const;

interface TimelineSampleBarsProps {
  /** Where the middle of today is, in px. */
  todayLeft: number;
  /** How wide a day is. */
  cellWidth: number;
  /** A card was clicked: its place among the three. */
  onOpen: (index: number) => void;
}

export function TimelineSampleBars({
  todayLeft,
  cellWidth,
  onOpen,
}: TimelineSampleBarsProps) {
  const { t } = useTranslation();
  const todayStart = todayLeft - cellWidth / 2;

  return (
    <>
      {SAMPLE_CARDS.map((sample, index) => (
        <div
          key={sample.from}
          className="db-tl-bar-box"
          contentEditable={false}
          onClick={() => onOpen(index)}
          style={{
            position: "absolute",
            top: rowTop(index) - 2.2,
            left: todayStart + sample.from * cellWidth,
            width: sample.days * cellWidth,
            height: ROW_HEIGHT + 4,
          }}
        >
          <div
            className="db-tl-bar"
            style={{
              position: "absolute",
              inset: 0,
              height: "100%",
              border: "1.5px solid var(--tt-border-color)",
            }}
          >
            <Button
              variant="ghost"
              className="db-tl-bar__content"
              tabIndex={-1}
            >
              <span className="db-tl-bar__icon">
                <DynamicIcon name={undefined} size={16} />
              </span>
              <span className="tiptap-button-text db-tl-bar__title">
                {t("database.timeline.sampleCard", { n: index + 1 })}
              </span>
            </Button>
          </div>
        </div>
      ))}
    </>
  );
}
