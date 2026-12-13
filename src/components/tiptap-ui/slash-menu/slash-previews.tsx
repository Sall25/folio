import type { ReactNode } from "react";
import type { TFunction } from "i18next";

// The little picture in a slash item's preview card: the block as it looks
// once inserted, drawn with plain markup (no editor). Items without one get
// the description alone. Colours come from the card's own `.slash-preview__art`
// (a light page, whatever the theme — like a sheet of paper).

const bars = (widths: number[]) =>
  widths.map((w, i) => (
    <i key={i} className="sp-bar" style={{ width: `${w}%` }} />
  ));

/** Item id → its picture. `t` is for the sample words. */
export function slashPreviewFor(id: string, t: TFunction): ReactNode | null {
  const sample = t("slash.preview.text");
  const head = t("slash.preview.heading");
  const items = [
    t("slash.preview.item1"),
    t("slash.preview.item2"),
    t("slash.preview.item3"),
  ];

  switch (id) {
    case "p":
      return <p className="sp-text">{sample}</p>;
    case "h1":
      return <div className="sp-h sp-h1">{head}</div>;
    case "h2":
      return <div className="sp-h sp-h2">{head}</div>;
    case "h3":
    case "h4":
    case "h5":
    case "h6":
      return <div className="sp-h sp-h3">{head}</div>;
    case "bulletList":
      return (
        <ul className="sp-list">
          {items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      );
    case "orderedList":
      return (
        <ol className="sp-list">
          {items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
      );
    case "taskList":
      return (
        <div className="sp-todos">
          {items.map((x, i) => (
            <div key={x} className="sp-todo" data-done={i === 0 || undefined}>
              <span className="sp-check" />
              {x}
            </div>
          ))}
        </div>
      );
    case "toggle-heading-1":
    case "toggle-heading-2":
    case "toggle-heading-3":
    case "appendix":
      return (
        <div className="sp-toggle">
          <div className="sp-toggle__head">
            <span className="sp-caret" />
            <span className="sp-h sp-h3">{head}</span>
          </div>
          <div className="sp-toggle__body">{bars([80, 55])}</div>
        </div>
      );
    case "quote":
      return (
        <div className="sp-quote">
          <p className="sp-text">{t("slash.preview.quote")}</p>
        </div>
      );
    case "callout":
      return (
        <div className="sp-callout">
          <span className="sp-callout__icon">💡</span>
          <p className="sp-text">{t("slash.preview.callout")}</p>
        </div>
      );
    case "separator":
      return (
        <div className="sp-stack">
          {bars([85])}
          <hr className="sp-hr" />
          {bars([70])}
        </div>
      );
    case "codeBlock":
      return (
        <pre className="sp-code">
          <span className="sp-code__kw">const</span> x = <b>42</b>;{"\n"}
          <span className="sp-code__kw">return</span> x * 2;
        </pre>
      );
    case "table":
      return (
        <div className="sp-table">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} data-head={i < 3 || undefined} />
          ))}
        </div>
      );
    case "column2":
    case "column3":
    case "column4": {
      const n = Number(id.slice(-1));
      return (
        <div className="sp-cols">
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className="sp-col">
              {bars([90, 70, 80])}
            </div>
          ))}
        </div>
      );
    }
    case "image":
      return (
        <div className="sp-image">
          <span className="sp-image__sun" />
          <span className="sp-image__hill" />
        </div>
      );
    case "bookmark":
      return (
        <div className="sp-bookmark">
          <div className="sp-bookmark__text">
            <b>{t("slash.preview.bookmarkTitle")}</b>
            {bars([90, 60])}
            <small>example.com</small>
          </div>
          <div className="sp-bookmark__img" />
        </div>
      );
    case "page-1":
    case "link":
      return (
        <div className="sp-page">
          <span className="sp-page__icon">📄</span>
          <span>{t("slash.preview.page")}</span>
        </div>
      );
    case "mention":
      return (
        <p className="sp-text">
          {t("slash.preview.mentionBefore")}{" "}
          <span className="sp-chip">@{t("slash.preview.person")}</span>
        </p>
      );
    case "mathBlock":
      return <div className="sp-math">E = mc²</div>;
    case "toc":
      return (
        <div className="sp-toc">
          <span>{head}</span>
          <span>{items[0]}</span>
          <span>{items[1]}</span>
        </div>
      );
    case "button":
      return <div className="sp-button">{t("slash.preview.button")}</div>;
    default:
      return null;
  }
}
