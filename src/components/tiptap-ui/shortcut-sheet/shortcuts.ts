// Every shortcut the sheet lists, in English, French and Brazilian Portuguese. Only shortcuts the
// app really binds (TipTap's defaults, Folio's own nodes and global keys).
//
// Keys: "Mod" is Ctrl (⌘ on a Mac), "Alt" is Alt (⌥). A `typed` entry is
// Markdown typed at the start of a line, shown as code.

export type Lang = "en" | "fr" | "pt-BR";
type Text = Record<Lang, string>;

export interface Shortcut {
  label: Text;
  keys?: string[];
  typed?: string;
}

export interface ShortcutSection {
  id: string;
  title: Text;
  items: Shortcut[];
}

const s = (en: string, fr: string, ptBR: string): Text => ({
  en,
  fr,
  "pt-BR": ptBR,
});

export const SHORTCUT_SECTIONS: ShortcutSection[] = [
  {
    id: "general",
    title: s("General", "Général", "Geral"),
    items: [
      {
        label: s(
          "Keyboard shortcuts",
          "Raccourcis clavier",
          "Atalhos de teclado",
        ),
        keys: ["Mod", "/"],
      },
      {
        label: s("Quick open", "Ouverture rapide", "Abertura rápida"),
        keys: ["Mod", "P"],
      },
      {
        label: s(
          "Find in pages",
          "Rechercher dans les pages",
          "Buscar nas páginas",
        ),
        keys: ["Mod", "Shift", "F"],
      },
      { label: s("Undo", "Annuler", "Desfazer"), keys: ["Mod", "Z"] },
      { label: s("Redo", "Rétablir", "Refazer"), keys: ["Mod", "Shift", "Z"] },
      {
        label: s(
          "Paste as plain text",
          "Coller en texte brut",
          "Colar como texto simples",
        ),
        keys: ["Mod", "Shift", "V"],
      },
    ],
  },
  {
    id: "text",
    title: s("Text", "Texte", "Texto"),
    items: [
      { label: s("Bold", "Gras", "Negrito"), keys: ["Mod", "B"] },
      { label: s("Italic", "Italique", "Itálico"), keys: ["Mod", "I"] },
      { label: s("Underline", "Souligné", "Sublinhado"), keys: ["Mod", "U"] },
      {
        label: s("Strikethrough", "Barré", "Tachado"),
        keys: ["Mod", "Shift", "S"],
      },
      {
        label: s("Inline code", "Code en ligne", "Código em linha"),
        keys: ["Mod", "E"],
      },
      {
        label: s("Highlight", "Surligner", "Destacar"),
        keys: ["Mod", "Shift", "H"],
      },
      {
        label: s("Superscript", "Exposant", "Sobrescrito"),
        keys: ["Mod", "."],
      },
      { label: s("Subscript", "Indice", "Subscrito"), keys: ["Mod", ","] },
      {
        label: s("Line break", "Saut de ligne", "Quebra de linha"),
        keys: ["Shift", "Enter"],
      },
      {
        label: s("Align left", "Aligner à gauche", "Alinhar à esquerda"),
        keys: ["Mod", "Shift", "L"],
      },
      {
        label: s("Center", "Centrer", "Centralizar"),
        keys: ["Mod", "Shift", "E"],
      },
      {
        label: s("Align right", "Aligner à droite", "Alinhar à direita"),
        keys: ["Mod", "Shift", "R"],
      },
    ],
  },
  {
    id: "blocks",
    title: s("Blocks", "Blocs", "Blocos"),
    items: [
      { label: s("Text", "Texte", "Texto"), keys: ["Mod", "Alt", "0"] },
      {
        label: s("Heading 1–3", "Titre 1 à 3", "Título 1–3"),
        keys: ["Mod", "Alt", "1–3"],
      },
      {
        label: s("Bullet list", "Liste à puces", "Lista com marcadores"),
        keys: ["Mod", "Shift", "8"],
      },
      {
        label: s("Numbered list", "Liste numérotée", "Lista numerada"),
        keys: ["Mod", "Shift", "7"],
      },
      {
        label: s("To-do list", "Liste de tâches", "Lista de tarefas"),
        keys: ["Mod", "Shift", "9"],
      },
      { label: s("Quote", "Citation", "Citação"), keys: ["Mod", "Shift", "B"] },
      {
        label: s("Code block", "Bloc de code", "Bloco de código"),
        keys: ["Mod", "Alt", "C"],
      },
      {
        label: s(
          "Indent a list item",
          "Décaler un élément à droite",
          "Aumentar recuo do item",
        ),
        keys: ["Tab"],
      },
      {
        label: s(
          "Outdent a list item",
          "Décaler un élément à gauche",
          "Diminuir recuo do item",
        ),
        keys: ["Shift", "Tab"],
      },
      {
        label: s("Insert a block", "Insérer un bloc", "Inserir um bloco"),
        typed: "/",
      },
      {
        label: s(
          "Mention a person, page or date",
          "Mentionner une personne, une page ou une date",
          "Mencionar uma pessoa, página ou data",
        ),
        typed: "@",
      },
      { label: s("Emoji", "Emoji", "Emoji"), typed: ":" },
    ],
  },
  {
    id: "markdown",
    title: s(
      "Markdown as you type",
      "Markdown à la frappe",
      "Markdown enquanto você digita",
    ),
    items: [
      {
        label: s("Heading 1, 2, 3", "Titre 1, 2, 3", "Título 1, 2, 3"),
        typed: "# ## ###",
      },
      {
        label: s("Bullet list", "Liste à puces", "Lista com marcadores"),
        typed: "- ",
      },
      {
        label: s("Numbered list", "Liste numérotée", "Lista numerada"),
        typed: "1. ",
      },
      { label: s("To-do", "Tâche", "Tarefa"), typed: "[] " },
      { label: s("Quote", "Citation", "Citação"), typed: "> " },
      {
        label: s("Code block", "Bloc de code", "Bloco de código"),
        typed: "```",
      },
      { label: s("Separator", "Séparateur", "Separador"), typed: "---" },
      {
        label: s("Inline equation", "Équation en ligne", "Equação em linha"),
        typed: "$x^2$",
      },
      {
        label: s("Block equation", "Équation en bloc", "Equação em bloco"),
        typed: "$$ ",
      },
      {
        label: s(
          "Bold, italic, code",
          "Gras, italique, code",
          "Negrito, itálico, código",
        ),
        typed: "**b** _i_ `c`",
      },
    ],
  },
  {
    id: "moving",
    title: s("Moving blocks", "Déplacer des blocs", "Mover blocos"),
    items: [
      {
        label: s(
          "Open the block menu",
          "Ouvrir le menu du bloc",
          "Abrir o menu do bloco",
        ),
        typed: "⋮⋮",
      },
      {
        label: s(
          "Select several blocks: Shift+click their handles",
          "Sélectionner plusieurs blocs : Maj+clic sur leurs poignées",
          "Selecionar vários blocos: Shift+clique nas alças",
        ),
        keys: ["Shift", "Click"],
      },
      {
        label: s(
          "Delete the selected block",
          "Supprimer le bloc sélectionné",
          "Excluir o bloco selecionado",
        ),
        keys: ["Backspace"],
      },
      {
        label: s(
          "Move a tab left / right",
          "Déplacer un onglet",
          "Mover uma aba para a esquerda / direita",
        ),
        keys: ["Alt", "← →"],
      },
      {
        label: s(
          "Leave a callout",
          "Sortir d'un encadré",
          "Sair de um destaque",
        ),
        keys: ["Mod", "Enter"],
      },
    ],
  },
];
