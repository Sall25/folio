// The "Learn" row on the home page. Each guide opens an article of the help
// center (src/features/help/articles/<lang>/<category>/<slug>.md), by its
// "category/slug". Its card shows a screenshot of that page as its cover
// once `cover` is set (a file in public/help/covers/), with the guide's
// glyph on it; until then a tinted panel with the glyph.
//
// Kept as plain config so guides can be added or reordered without touching
// the home page component.

export type GuideIcon =
  "start" | "blocks" | "databases" | "collaborate" | "button" | "container";

export interface HomeGuide {
  id: string;
  icon: GuideIcon;
  /** i18n key + default (English) title. */
  titleKey: string;
  title: string;
  readMinutes: number;
  /** The help article it opens: "category/slug". */
  help: string;
  /** A screenshot of that page, e.g. "/help/covers/welcome.png"; null shows
   *  the tinted panel. */
  cover: string | null;
}

export const HOME_GUIDES: HomeGuide[] = [
  {
    id: "getting-started",
    icon: "start",
    titleKey: "home.guides.gettingStarted",
    title: "Getting started with Folio",
    readMinutes: 4,
    help: "get-started/welcome",
    cover: null,
  },
  {
    id: "blocks",
    icon: "blocks",
    titleKey: "home.guides.blocks",
    title: "Write with blocks",
    readMinutes: 5,
    help: "pages/slash-menu",
    cover: null,
  },
  {
    id: "databases",
    icon: "databases",
    titleKey: "home.guides.databases",
    title: "Organize anything with databases",
    readMinutes: 8,
    help: "databases/create-a-database",
    cover: null,
  },
  {
    id: "collaborate",
    icon: "collaborate",
    titleKey: "home.guides.collaborate",
    title: "Work together: comments, suggestions and rooms",
    readMinutes: 6,
    help: "comments/comment-on-text",
    cover: null,
  },
  {
    id: "buttons",
    icon: "button",
    titleKey: "home.guides.buttons",
    title: "Buttons",
    readMinutes: 2,
    help: "automation/buttons",
    cover: null,
  },
  {
    id: "containers",
    icon: "container",
    titleKey: "home.guides.containers",
    title: "Containers",
    readMinutes: 2,
    help: "pages/organize-blocks",
    cover: null,
  },
];
