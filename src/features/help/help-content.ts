import type { ComponentType } from "react";
import {
  BookOpen,
  Database,
  FileText,
  Github,
  Keyboard,
  LayoutTemplate,
  MessageSquare,
  MessagesSquare,
  Monitor,
  MousePointerClick,
  Palette,
  Radio,
  Search,
  Users,
} from "src/components/icons";
import { parseArticle, plainText, type FrontMatter } from "./help-markdown";

// The help center's content. Categories are listed here; articles are the
// Markdown files under articles/<lang>/<category>/<slug>.md (see
// help-markdown.ts for their front matter). An article written in only one
// language is shown in that language to everyone.

export type HelpLang = "en" | "fr";

type Text = Record<HelpLang, string>;

export interface HelpCategory {
  id: string;
  icon: ComponentType<{ size?: number }>;
  title: Text;
  description: Text;
  /** The GIF on its "Popular topics" card; null shows a placeholder. */
  gif: string | null;
  gifLabel: Text;
}

/** Category ids the sidebar lists, in order. "guides" is listed apart. */
export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: "get-started",
    icon: BookOpen,
    title: { en: "Get started", fr: "Bien démarrer" },
    description: {
      en: "New to Folio? Make your first page, invite people, find your way around.",
      fr: "Nouveau sur Folio ? Créez votre première page, invitez du monde, repérez-vous.",
    },
    gif: null,
    gifLabel: { en: "Your first page", fr: "Votre première page" },
  },
  {
    id: "pages",
    icon: FileText,
    title: { en: "Pages & the editor", fr: "Pages et éditeur" },
    description: {
      en: "Write with blocks: headings, lists, callouts, toggles, columns and more.",
      fr: "Écrivez avec des blocs : titres, listes, encadrés, déroulants, colonnes…",
    },
    gif: null,
    gifLabel: { en: "The slash menu", fr: "Le menu slash" },
  },
  {
    id: "databases",
    icon: Database,
    title: { en: "Build databases", fr: "Bases de données" },
    description: {
      en: "Tables, boards, timelines, graphs and forms, all from the same rows.",
      fr: "Tableaux, kanbans, frises, graphes et formulaires, à partir des mêmes lignes.",
    },
    gif: null,
    gifLabel: { en: "Switching database views", fr: "Changer de vue" },
  },
  {
    id: "automation",
    icon: MousePointerClick,
    title: { en: "Buttons & automation", fr: "Boutons et automatisations" },
    description: {
      en: "Buttons that run steps, and formulas that run them on their own.",
      fr: "Des boutons qui lancent des étapes, et des formules qui les lancent seules.",
    },
    gif: null,
    gifLabel: { en: "A button block", fr: "Un bloc bouton" },
  },
  {
    id: "templates",
    icon: LayoutTemplate,
    title: { en: "Templates", fr: "Modèles" },
    description: {
      en: "Start from a page someone already built, or save your own.",
      fr: "Partez d'une page déjà construite, ou enregistrez la vôtre.",
    },
    gif: null,
    gifLabel: { en: "Using a template", fr: "Utiliser un modèle" },
  },
  {
    id: "sharing",
    icon: Users,
    title: { en: "Teamspaces & sharing", fr: "Espaces d'équipe et partage" },
    description: {
      en: "Who sees what: workspaces, teamspaces, page access and links.",
      fr: "Qui voit quoi : espaces de travail, espaces d'équipe, accès et liens.",
    },
    gif: null,
    gifLabel: { en: "Sharing a page", fr: "Partager une page" },
  },
  {
    id: "comments",
    icon: MessageSquare,
    title: { en: "Comments", fr: "Commentaires" },
    description: {
      en: "Comment on any words, mention people, resolve threads.",
      fr: "Commentez n'importe quel passage, mentionnez, résolvez.",
    },
    gif: null,
    gifLabel: { en: "Commenting on text", fr: "Commenter un passage" },
  },
  {
    id: "chat",
    icon: MessagesSquare,
    title: { en: "Chat & rooms", fr: "Discussions et salons" },
    description: {
      en: "Rooms and DMs next to your pages, with calls and study sessions.",
      fr: "Salons et messages privés à côté de vos pages, avec appels et sessions d'étude.",
    },
    gif: null,
    gifLabel: { en: "Discussing a block in a room", fr: "Discuter d'un bloc" },
  },
  {
    id: "live",
    icon: Radio,
    title: { en: "Live activities", fr: "Activités en direct" },
    description: {
      en: "Stream to a page, with chat beside it.",
      fr: "Diffusez sur une page, avec la discussion à côté.",
    },
    gif: null,
    gifLabel: { en: "Going live on a page", fr: "Passer en direct" },
  },
  {
    id: "navigation",
    icon: Search,
    title: { en: "Search & navigation", fr: "Recherche et navigation" },
    description: {
      en: "Find any page fast, and move around with the keyboard.",
      fr: "Trouvez une page en un instant, et naviguez au clavier.",
    },
    gif: null,
    gifLabel: { en: "Searching with Ctrl+P", fr: "Chercher avec Ctrl+P" },
  },
  {
    id: "appearance",
    icon: Palette,
    title: { en: "Themes & appearance", fr: "Thèmes et apparence" },
    description: {
      en: "Light, dark, themes and the look of your icons.",
      fr: "Clair, sombre, thèmes et style des icônes.",
    },
    gif: null,
    gifLabel: { en: "Picking a theme", fr: "Choisir un thème" },
  },
  {
    id: "desktop",
    icon: Monitor,
    title: { en: "Desktop app & offline", fr: "Application et hors ligne" },
    description: {
      en: "Install Folio on your computer and keep working without a connection.",
      fr: "Installez Folio sur votre ordinateur et travaillez sans connexion.",
    },
    gif: null,
    gifLabel: { en: "Working offline", fr: "Travailler hors ligne" },
  },
  {
    id: "shortcuts",
    icon: Keyboard,
    title: { en: "Keyboard shortcuts", fr: "Raccourcis clavier" },
    description: {
      en: "The keys that save the most time.",
      fr: "Les touches qui font gagner le plus de temps.",
    },
    gif: null,
    gifLabel: { en: "Keyboard shortcuts", fr: "Raccourcis clavier" },
  },
  {
    id: "contribute",
    icon: Github,
    title: { en: "Contribute to Folio", fr: "Contribuer à Folio" },
    description: {
      en: "Folio is open source: report a bug, fix one, translate, write docs.",
      fr: "Folio est open source : signalez un bug, corrigez-en, traduisez, documentez.",
    },
    gif: null,
    gifLabel: { en: "Opening a pull request", fr: "Proposer une modification" },
  },
];

/** The category of step-by-step guides ("Learn by doing"). */
export const GUIDES_ID = "guides";

/** The cards under "Popular topics", in order. */
export const POPULAR = [
  "get-started",
  "databases",
  "templates",
  "sharing",
  "chat",
  "desktop",
];

/** The chips under the search bar: articles, as "category/slug". */
export const QUICK_LINKS = [
  "databases/form-view",
  "templates/use-a-template",
  "sharing/share-a-page",
  "desktop/work-offline",
  "shortcuts/keyboard-shortcuts",
];

export interface HelpArticle extends FrontMatter {
  lang: HelpLang;
  category: string;
  slug: string;
  /** "category/slug". */
  key: string;
  body: string;
  text: string;
  /** The file, from the repository's root (for "Edit this page"). */
  file: string;
}

const FILES = import.meta.glob("./articles/*/*/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

function load(): HelpArticle[] {
  const out: HelpArticle[] = [];
  for (const [path, raw] of Object.entries(FILES)) {
    const m = path.match(/^\.\/articles\/(en|fr)\/([^/]+)\/([^/]+)\.md$/);
    if (!m) continue;
    const [, lang, category, slug] = m;
    const { meta, body } = parseArticle(raw, slug);
    out.push({
      ...meta,
      lang: lang as HelpLang,
      category,
      slug,
      key: `${category}/${slug}`,
      body,
      text: plainText(body),
      file: `src/features/help/articles/${lang}/${category}/${slug}.md`,
    });
  }
  return out;
}

const ALL = load();

const byOrder = (a: HelpArticle, b: HelpArticle) =>
  a.order - b.order || a.title.localeCompare(b.title);

/** Every article in a language: its own version, else the other one. */
export function articlesIn(lang: HelpLang): HelpArticle[] {
  const keys = new Set(ALL.map((a) => a.key));
  const list: HelpArticle[] = [];
  for (const key of keys) {
    const own = ALL.find((a) => a.key === key && a.lang === lang);
    const other = ALL.find((a) => a.key === key && a.lang !== lang);
    const a = own ?? other;
    if (a) list.push(a);
  }
  return list.sort(byOrder);
}

export function articlesOf(list: HelpArticle[], category: string) {
  return list.filter((a) => a.category === category);
}

export function findArticle(list: HelpArticle[], key: string) {
  return list.find((a) => a.key === key) ?? null;
}

export function findCategory(id: string) {
  return HELP_CATEGORIES.find((c) => c.id === id) ?? null;
}

const GUIDES_TITLE: Text = {
  en: "Learn by doing",
  fr: "Apprendre en pratiquant",
};

/** A category's name, guides included. */
export function categoryTitle(id: string, lang: HelpLang): string {
  if (id === GUIDES_ID) return GUIDES_TITLE[lang];
  return findCategory(id)?.title[lang] ?? id;
}

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Articles that hold every word of the query, best first. */
export function searchArticles(
  list: HelpArticle[],
  query: string,
  limit = 8,
): HelpArticle[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { a: HelpArticle; score: number }[] = [];
  for (const a of list) {
    const title = fold(a.title);
    const desc = fold(a.description);
    const text = fold(a.text);
    let score = 0;
    let all = true;
    for (const w of words) {
      const inTitle = title.includes(w);
      const inDesc = desc.includes(w);
      const inText = text.includes(w);
      if (!inTitle && !inDesc && !inText) {
        all = false;
        break;
      }
      score += (inTitle ? 6 : 0) + (inDesc ? 2 : 0) + (inText ? 1 : 0);
    }
    if (all) scored.push({ a, score });
  }
  return scored
    .sort((x, y) => y.score - x.score || byOrder(x.a, y.a))
    .slice(0, limit)
    .map((s) => s.a);
}

// ── Routes ──────────────────────────────────────────────────────────────
// #/                          the help center's home
// #/help/<category>           a category
// #/help/<category>/<slug>    an article

export type HelpRoute =
  | { kind: "home" }
  | { kind: "category"; category: string }
  | { kind: "article"; category: string; slug: string };

export function parseHelpRoute(hash: string): HelpRoute {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] !== "help" || !parts[1]) return { kind: "home" };
  return parts[2]
    ? { kind: "article", category: parts[1], slug: parts[2] }
    : { kind: "category", category: parts[1] };
}

export const helpHref = (category?: string, slug?: string) =>
  !category ? "#/" : slug ? `#/help/${category}/${slug}` : `#/help/${category}`;
