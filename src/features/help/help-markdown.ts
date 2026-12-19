import { Marked, type Tokens } from "marked";

// Help articles are Markdown files with a few lines of front matter:
//
//   ---
//   title: Form view
//   description: Turn a database into a form people fill in.
//   order: 9
//   new: true
//   related: databases/properties, sharing/share-a-page
//   card: /help/gifs/form-view.gif
//   cover: /help/covers/form-view.png
//   ---
//
// A GIF goes in the text as an image. Until the file exists, its address is
// `gif:` and the page shows a labelled placeholder in its place:
//
//   ![Creating a form view](gif:)                  ← placeholder
//   ![Creating a form view](/help/gifs/form.gif)   ← the real GIF
//
// GIF files live in public/help/gifs/. `cover` is the screenshot on the
// article's card in its category (public/help/covers/); until it's set the
// card shows a labelled placeholder.

export interface FrontMatter {
  title: string;
  description: string;
  order: number;
  isNew: boolean;
  related: string[];
  /** The GIF on the article's card (guides), or null for a placeholder. */
  card: string | null;
  /** The screenshot on the article's card in its category, or null. */
  cover: string | null;
}

export interface ParsedArticle {
  meta: FrontMatter;
  body: string;
}

const FENCE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

/** Splits a file into its front matter and its Markdown. */
export function parseArticle(
  raw: string,
  fallbackTitle: string,
): ParsedArticle {
  const match = raw.match(FENCE);
  const fields: Record<string, string> = {};
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const at = line.indexOf(":");
      if (at <= 0) continue;
      fields[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  }
  const body = match ? raw.slice(match[0].length) : raw;
  const order = Number(fields.order);
  return {
    meta: {
      title: fields.title || fallbackTitle,
      description: fields.description ?? "",
      order: Number.isFinite(order) ? order : 999,
      isNew: fields.new === "true",
      related: (fields.related ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      card: fields.card || null,
      cover: fields.cover || null,
    },
    body,
  };
}

/** An id for a heading, from its text: "Share it" → "share-it". */
export function slugify(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

export interface Heading {
  id: string;
  text: string;
}

/** The article's sections (its ## headings), for "On this page". */
export function articleHeadings(body: string): Heading[] {
  return new Marked()
    .lexer(body)
    .filter((t): t is Tokens.Heading => t.type === "heading" && t.depth === 2)
    .map((t) => ({ id: slugify(t.text), text: t.text }));
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );

/** A GIF, or its placeholder while the address is still `gif:`. */
export function gifHtml(src: string | null, label: string): string {
  const alt = escapeHtml(label);
  if (!src || src === "gif:") {
    return `<figure class="help-gif help-gif--empty" role="img" aria-label="${alt}"><span class="help-gif__label">GIF · ${alt}</span></figure>`;
  }
  return `<figure class="help-gif"><img src="${escapeHtml(src)}" alt="${alt}" loading="lazy"></figure>`;
}

const marked = new Marked({
  gfm: true,
  renderer: {
    heading({ tokens, depth, text }) {
      const inner = this.parser.parseInline(tokens);
      return depth === 2
        ? `<h2 id="${slugify(text)}">${inner}</h2>`
        : `<h${depth}>${inner}</h${depth}>`;
    },
    // A GIF on its own line is a figure, not part of a paragraph.
    paragraph({ tokens }) {
      const inner = this.parser.parseInline(tokens);
      return tokens.length === 1 && tokens[0].type === "image"
        ? inner
        : `<p>${inner}</p>\n`;
    },
    image({ href, text }) {
      return gifHtml(href, text);
    },
    link({ href, tokens }) {
      const inner = this.parser.parseInline(tokens);
      const outside = /^https?:\/\//.test(href);
      return outside
        ? `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer">${inner}</a>`
        : `<a href="${escapeHtml(href)}">${inner}</a>`;
    },
  },
});

/** The article as HTML. Articles are files in this repository, not user
 *  input, so the HTML is shown as it is. */
export function renderArticle(body: string): string {
  return marked.parse(body, { async: false });
}

/** The article's words without Markdown, for search. */
export function plainText(body: string): string {
  return body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
