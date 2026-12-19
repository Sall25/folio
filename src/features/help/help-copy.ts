import type { HelpLang } from "./help-content";

// The help center's own words, French and English. Article text lives in
// the articles' Markdown files.

export interface HelpCopy {
  nav: {
    label: string;
    help: string;
    download: string;
    /** The header's button when signed in. */
    openApp: string;
    menu: string;
    close: string;
  };
  hero: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchNone: string;
  popular: string;
  browse: string;
  guides: string;
  allGuides: string;
  whatsNew: string;
  newBadge: string;
  stuck: {
    title: string;
    body: string;
    /** The body when there's no Discord link. */
    bodyNoDiscord: string;
    discord: string;
    issue: string;
  };
  sidebar: {
    label: string;
    helpCenter: string;
    learn: string;
    community: string;
    topics: string;
  };
  article: {
    breadcrumb: string;
    onThisPage: string;
    edit: string;
    helpful: string;
    yes: string;
    no: string;
    thanks: string;
    tellUs: string;
    related: string;
    previous: string;
    next: string;
    notFound: string;
    back: string;
    articles_one: string;
    articles_other: string;
  };
  footer: string;
}

export const HELP_COPY: Record<HelpLang, HelpCopy> = {
  en: {
    nav: {
      label: "Main",
      help: "Help",
      download: "Download",
      openApp: "Back to Folio",
      menu: "Open the menu",
      close: "Close the menu",
    },
    hero: "Hi, how can we help you?",
    searchLabel: "Search the help center",
    searchPlaceholder: "Search for anything…",
    searchNone: "No article matches. Try other words.",
    popular: "Popular topics",
    browse: "Browse by feature",
    guides: "Learn by doing",
    allGuides: "All guides",
    whatsNew: "What's new",
    newBadge: "New",
    stuck: {
      title: "Still stuck?",
      body: "Ask the community on Discord, or open an issue on GitHub if something looks broken.",
      bodyNoDiscord:
        "Open an issue on GitHub to ask a question, or if something looks broken.",
      discord: "Ask on Discord",
      issue: "Open an issue",
    },
    sidebar: {
      label: "Help topics",
      helpCenter: "Help Center",
      learn: "Learn by doing",
      community: "Community",
      topics: "Topics",
    },
    article: {
      breadcrumb: "Breadcrumb",
      onThisPage: "On this page",
      edit: "Edit this page",
      helpful: "Was this page helpful?",
      yes: "Yes",
      no: "No",
      thanks: "Thanks for letting us know.",
      tellUs: "Tell us what's missing",
      related: "Related",
      previous: "Previous",
      next: "Next",
      notFound: "This article doesn't exist, or it moved.",
      back: "Back to the Help Center",
      articles_one: "article",
      articles_other: "articles",
    },
    footer: "Open source, built in public.",
  },
  fr: {
    nav: {
      label: "Principal",
      help: "Aide",
      download: "Télécharger",
      openApp: "Retour à Folio",
      menu: "Ouvrir le menu",
      close: "Fermer le menu",
    },
    hero: "Bonjour, comment pouvons-nous vous aider ?",
    searchLabel: "Chercher dans le centre d'aide",
    searchPlaceholder: "Cherchez n'importe quoi…",
    searchNone: "Aucun article ne correspond. Essayez d'autres mots.",
    popular: "Sujets populaires",
    browse: "Parcourir par fonctionnalité",
    guides: "Apprendre en pratiquant",
    allGuides: "Tous les guides",
    whatsNew: "Nouveautés",
    newBadge: "Nouveau",
    stuck: {
      title: "Toujours bloqué ?",
      body: "Demandez à la communauté sur Discord, ou ouvrez une issue sur GitHub si quelque chose semble cassé.",
      bodyNoDiscord:
        "Ouvrez une issue sur GitHub pour poser une question, ou si quelque chose semble cassé.",
      discord: "Demander sur Discord",
      issue: "Ouvrir une issue",
    },
    sidebar: {
      label: "Sujets d'aide",
      helpCenter: "Centre d'aide",
      learn: "Apprendre en pratiquant",
      community: "Communauté",
      topics: "Sujets",
    },
    article: {
      breadcrumb: "Fil d'Ariane",
      onThisPage: "Sur cette page",
      edit: "Modifier cette page",
      helpful: "Cette page vous a-t-elle aidé ?",
      yes: "Oui",
      no: "Non",
      thanks: "Merci pour votre retour.",
      tellUs: "Dites-nous ce qui manque",
      related: "Voir aussi",
      previous: "Précédent",
      next: "Suivant",
      notFound: "Cet article n'existe pas, ou il a été déplacé.",
      back: "Retour au centre d'aide",
      articles_one: "article",
      articles_other: "articles",
    },
    footer: "Open source, construit en public.",
  },
};
