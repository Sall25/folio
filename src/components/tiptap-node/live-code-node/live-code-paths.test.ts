import { describe, expect, it } from "vitest";
import {
  cleanPath,
  folderOf,
  freePath,
  inFolder,
  kindOf,
  nameOf,
  resolvePath,
  treeRows,
} from "./live-code-paths";

describe("what a file is", () => {
  it("reads the kind from the name", () => {
    expect(kindOf("index.html")).toBe("html");
    expect(kindOf("styles/MAIN.CSS")).toBe("css");
    expect(kindOf("scripts/app.js")).toBe("js");
    expect(kindOf("data.json")).toBe("json");
    expect(kindOf("assets/logo.PNG")).toBe("image");
    expect(kindOf("notes.txt")).toBe("other");
  });

  it("splits a path into its folder and its name", () => {
    expect(folderOf("styles/main.css")).toBe("styles");
    expect(folderOf("index.html")).toBe("");
    expect(nameOf("a/b/c.css")).toBe("c.css");
  });
});

describe("following a reference", () => {
  it("resolves one written beside the file", () => {
    expect(resolvePath("index.html", "styles/main.css")).toBe(
      "styles/main.css",
    );
    expect(resolvePath("index.html", "./styles/main.css")).toBe(
      "styles/main.css",
    );
  });

  it("resolves one written from inside a folder", () => {
    expect(resolvePath("styles/main.css", "fonts/inter.woff2")).toBe(
      "styles/fonts/inter.woff2",
    );
    expect(resolvePath("styles/main.css", "../assets/logo.png")).toBe(
      "assets/logo.png",
    );
  });

  it("treats a leading slash as the top of the project", () => {
    expect(resolvePath("styles/deep/a.css", "/assets/logo.png")).toBe(
      "assets/logo.png",
    );
  });

  it("leaves what is not ours alone", () => {
    expect(resolvePath("index.html", "https://folio.app/a.css")).toBeNull();
    expect(resolvePath("index.html", "//cdn/a.css")).toBeNull();
    expect(resolvePath("index.html", "data:image/png;base64,xx")).toBeNull();
    expect(resolvePath("index.html", "#anchor")).toBeNull();
    expect(resolvePath("index.html", "  ")).toBeNull();
  });

  it("drops a query or a fragment from the name", () => {
    expect(resolvePath("index.html", "styles/main.css?v=2")).toBe(
      "styles/main.css",
    );
  });

  it("cannot be walked out of the project", () => {
    expect(resolvePath("index.html", "../../../etc/passwd")).toBe(
      "etc/passwd",
    );
  });
});

describe("naming a file", () => {
  it("tidies what was typed", () => {
    expect(cleanPath("/styles//main.css")).toBe("styles/main.css");
    expect(cleanPath("./a/../b.css")).toBe("a/b.css");
    expect(cleanPath("  spaced /  file.css ")).toBe("spaced/file.css");
  });

  it("finds a name nothing else has", () => {
    const taken = ["index.html", "index-2.html"];
    expect(freePath("page.html", taken)).toBe("page.html");
    expect(freePath("index.html", taken)).toBe("index-3.html");
    expect(freePath("styles/main.css", ["styles/main.css"])).toBe(
      "styles/main-2.css",
    );
  });

  it("numbers a name that has no extension", () => {
    expect(freePath("notes", ["notes"])).toBe("notes-2");
  });

  it("finds everything under a folder", () => {
    const paths = ["styles/main.css", "styles/a/b.css", "index.html"];
    expect(inFolder("styles", paths)).toEqual([
      "styles/main.css",
      "styles/a/b.css",
    ]);
  });
});

describe("the tree", () => {
  it("puts folders before loose files, each file under its own", () => {
    const rows = treeRows([
      "index.html",
      "styles/main.css",
      "styles/grid.css",
      "scripts/app.js",
    ]);
    expect(rows.map((r) => `${r.kind}:${r.path}`)).toEqual([
      "folder:scripts",
      "file:scripts/app.js",
      "folder:styles",
      "file:styles/grid.css",
      "file:styles/main.css",
      "file:index.html",
    ]);
  });

  it("draws every folder on the way down to a nested file", () => {
    const rows = treeRows(["a/b/c/deep.css"]);
    expect(rows.map((r) => [r.kind, r.name, r.depth])).toEqual([
      ["folder", "a", 0],
      ["folder", "b", 1],
      ["folder", "c", 2],
      ["file", "deep.css", 3],
    ]);
  });

  it("names a folder once, however many files are in it", () => {
    const rows = treeRows(["x/one.css", "x/two.css"]);
    expect(rows.filter((r) => r.kind === "folder")).toHaveLength(1);
  });

  it("has nothing to draw for nothing", () => {
    expect(treeRows([])).toEqual([]);
  });
});
