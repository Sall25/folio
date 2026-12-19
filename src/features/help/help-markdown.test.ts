import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  articleHeadings,
  parseArticle,
  plainText,
  renderArticle,
  slugify,
} from "./help-markdown";

describe("parseArticle", () => {
  it("reads the front matter and keeps the body", () => {
    const { meta, body } = parseArticle(
      "---\ntitle: Form view\ndescription: A form.\norder: 3\nnew: true\nrelated: a/b, c/d\n---\n\nHello",
      "x",
    );
    expect(meta).toEqual({
      title: "Form view",
      description: "A form.",
      order: 3,
      isNew: true,
      related: ["a/b", "c/d"],
      card: null,
      cover: null,
    });
    expect(body.trim()).toBe("Hello");
  });

  it("falls back when there is no front matter", () => {
    const { meta, body } = parseArticle("Just text", "slug");
    expect(meta.title).toBe("slug");
    expect(meta.order).toBe(999);
    expect(body).toBe("Just text");
  });
});

describe("renderArticle", () => {
  it("shows a placeholder for a GIF without a file, outside a paragraph", () => {
    const html = renderArticle("![Making a form](gif:)");
    expect(html).toContain("help-gif--empty");
    expect(html).toContain("Making a form");
    expect(html).not.toContain("<p>");
  });

  it("shows the GIF once it has an address", () => {
    const html = renderArticle("![Making a form](/help/gifs/form.gif)");
    expect(html).toContain('<img src="/help/gifs/form.gif"');
  });

  it("gives ## headings the ids the table of contents uses", () => {
    const md = "## Share it\n\ntext\n\n## Réglages";
    expect(renderArticle(md)).toContain('<h2 id="share-it">');
    expect(articleHeadings(md)).toEqual([
      { id: "share-it", text: "Share it" },
      { id: "reglages", text: "Réglages" },
    ]);
  });

  it("opens outside links in a new tab, and keeps help links in place", () => {
    const html = renderArticle(
      "[GitHub](https://github.com) and [Forms](#/help/databases/form-view)",
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('<a href="#/help/databases/form-view">');
  });
});

describe("slugify and plainText", () => {
  it("makes ids from any text", () => {
    expect(slugify("Lire les réponses !")).toBe("lire-les-reponses");
    expect(slugify("???")).toBe("section");
  });

  it("drops Markdown for search", () => {
    expect(plainText("## Title\n\nSee [the form](#/x) ![gif](gif:)")).toBe(
      "Title See the form",
    );
  });
});

// The articles themselves: both languages, and no link to an article that
// doesn't exist.
describe("articles", () => {
  const root = join(__dirname, "articles");
  const read = (lang: string) => {
    const out = new Map<string, string>();
    for (const cat of readdirSync(join(root, lang))) {
      for (const file of readdirSync(join(root, lang, cat))) {
        if (!file.endsWith(".md")) continue;
        const key = `${cat}/${file.slice(0, -3)}`;
        out.set(key, readFileSync(join(root, lang, cat, file), "utf8"));
      }
    }
    return out;
  };
  const en = read("en");
  const fr = read("fr");

  it("exist in English and French", () => {
    expect([...en.keys()].sort()).toEqual([...fr.keys()].sort());
  });

  it("have a title and a description", () => {
    for (const [key, raw] of [...en, ...fr]) {
      const { meta } = parseArticle(raw, "");
      expect(meta.title, key).not.toBe("");
      expect(meta.description, key).not.toBe("");
    }
  });

  it("only link to articles that exist", () => {
    for (const [key, raw] of [...en, ...fr]) {
      const { meta, body } = parseArticle(raw, "");
      const links = [...body.matchAll(/\(#\/help\/([^)\s]+)\)/g)].map(
        (m) => m[1],
      );
      for (const target of [...links, ...meta.related]) {
        const isCategory = !target.includes("/");
        if (isCategory) continue;
        expect(en.has(target), `${key} → ${target}`).toBe(true);
      }
    }
  });
});
