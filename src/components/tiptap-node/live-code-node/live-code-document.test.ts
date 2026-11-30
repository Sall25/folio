import { describe, expect, it } from "vitest";
import {
  liveCodeDocument,
  liveCodeProjectDocument,
  type ProjectFiles,
} from "./live-code-document";
import { resolvePath } from "./live-code-paths";

describe("liveCodeDocument", () => {
  it("puts a fragment's HTML, CSS and JS in one page", () => {
    const doc = liveCodeDocument("<p>Hi</p>", "p{color:red}", "console.log(1)", "c1");
    expect(doc).toContain("<p>Hi</p>");
    expect(doc).toContain("<style>p{color:red}</style>");
    expect(doc).toContain("<script>console.log(1)</script>");
    expect(doc).toContain('"c1"');
  });

  it("fills in a whole page's link to style.css and script.js", () => {
    const page = `<!DOCTYPE html>
<html>
  <head>
   <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <button>Click me</button>
    <script src="script.js"></script>
  </body>
</html>`;
    const doc = liveCodeDocument(page, "button{color:red}", "alert(1)", "c");
    expect(doc).not.toContain('href="style.css"');
    expect(doc).not.toContain('src="script.js"');
    expect(doc).toMatch(/<head>\s*<script>[\s\S]*folio-live-code[\s\S]*<style>button\{color:red\}<\/style>/);
    expect(doc).toContain("<script>alert(1)</script>");
    expect(doc.match(/<html>/g)).toHaveLength(1);
  });

  it("adds the CSS to a whole page that doesn't link it", () => {
    const doc = liveCodeDocument("<html><head><title>x</title></head><body>b</body></html>", "b{}", "", "c");
    expect(doc).toMatch(/<style>b\{\}<\/style><\/head>/);
  });

  it("can't be closed early by code that writes </script> or </style>", () => {
    const doc = liveCodeDocument("", "a{}</style><b>x</b>", 'var s = "</script><i>";', "c");
    expect(doc).not.toContain("</style><b>");
    expect(doc).not.toContain("</script><i>");
  });
});

describe("a project of files", () => {
  const files = (
    entries: Record<string, { text?: string; url?: string }>,
  ): ProjectFiles => new Map(Object.entries(entries));

  const page = (files: ProjectFiles, entry = "index.html") =>
    liveCodeProjectDocument(files, entry, "ch", resolvePath);

  it("puts a stylesheet where it was linked", () => {
    const out = page(
      files({
        "index.html": { text:
            '<!doctype html><html><head><link rel="stylesheet" href="styles/main.css"></head><body>hi</body></html>' },
        "styles/main.css": { text: "body { color: red }" },
      }),
    );
    expect(out).toContain("<style data-from=\"styles/main.css\">");
    expect(out).toContain("body { color: red }");
    expect(out).not.toContain("<link");
  });

  it("follows a stylesheet's own pictures, from where it lives", () => {
    const out = page(
      files({
        "index.html": { text:
            '<!doctype html><html><head><link rel="stylesheet" href="styles/main.css"></head><body></body></html>' },
        "styles/main.css": {
          text: ".a { background: url('../assets/bg.png') }",
        },
        "assets/bg.png": { url: "https://files.folio/bg.png" },
      }),
    );
    expect(out).toContain('url("https://files.folio/bg.png")');
  });

  it("puts a script where it was loaded, and keeps it a module", () => {
    const out = page(
      files({
        "index.html": { text:
            '<!doctype html><html><body><script type="module" src="scripts/app.js"></script></body></html>' },
        "scripts/app.js": { text: "console.log(1)" },
      }),
    );
    expect(out).toContain('<script type="module" data-from="scripts/app.js">');
    expect(out).toContain("console.log(1)");
  });

  it("points a picture at the file itself", () => {
    const out = page(
      files({
        "index.html": { text:
            '<!doctype html><html><body><img src="assets/logo.png"></body></html>' },
        "assets/logo.png": { url: "https://files.folio/logo.png" },
      }),
    );
    expect(out).toContain('src="https://files.folio/logo.png"');
  });

  it("leaves alone what the project does not hold", () => {
    const out = page(
      files({
        "index.html": { text:
            '<!doctype html><html><head><link rel="stylesheet" href="https://cdn/x.css"></head><body><img src="missing.png"></body></html>' },
      }),
    );
    expect(out).toContain('href="https://cdn/x.css"');
    expect(out).toContain('src="missing.png"');
  });

  it("leaves a link that is not a stylesheet", () => {
    const out = page(
      files({
        "index.html": { text:
            '<!doctype html><html><head><link rel="icon" href="assets/fav.png"></head><body></body></html>' },
        "assets/fav.png": { url: "https://files.folio/fav.png" },
      }),
    );
    expect(out).toContain('<link rel="icon"');
  });

  it("gives the console bridge to the page", () => {
    const out = page(
      files({ "index.html": { text: "<!doctype html><html><head></head><body></body></html>" } }),
    );
    expect(out).toContain("folio-live-code");
  });

  it("wraps a page that is only a fragment", () => {
    const out = page(files({ "index.html": { text: "<h1>hi</h1>" } }));
    expect(out).toContain("<!doctype html>");
    expect(out).toContain("<h1>hi</h1>");
  });

  it("runs whichever page is being looked at", () => {
    const out = page(
      files({
        "index.html": { text: "<h1>home</h1>" },
        "about.html": { text: "<h1>about</h1>" },
      }),
      "about.html",
    );
    expect(out).toContain("about");
    expect(out).not.toContain("home");
  });

  it("has something to show for a page that is not there", () => {
    expect(() => page(files({}), "gone.html")).not.toThrow();
  });
});
