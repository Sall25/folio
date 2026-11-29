import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import {
  addFile,
  deleteFile,
  deleteFolder,
  fileText,
  filePaths,
  projectFiles,
  readFiles,
  renameFile,
  renameFolder,
  seedFiles,
} from "./live-code-files";

const project = () => projectFiles(new Y.Doc(), "block1");

describe("a project's files, in the page's document", () => {
  it("gives a block its own, and the same ones twice", () => {
    const doc = new Y.Doc();
    const once = projectFiles(doc, "block1");
    const again = projectFiles(doc, "block1");
    const other = projectFiles(doc, "block2");
    expect(once).toBe(again);
    expect(other).not.toBe(once);
  });

  it("makes a file when one is asked for", () => {
    const files = project();
    const text = fileText(files, "index.html");
    text.insert(0, "<h1>hi</h1>");
    expect(readFiles(files)["index.html"]).toBe("<h1>hi</h1>");
  });

  it("adds one, tidying the name and keeping it free", () => {
    const files = project();
    expect(addFile(files, "/styles//main.css", "a{}")).toBe("styles/main.css");
    expect(addFile(files, "styles/main.css")).toBe("styles/main-2.css");
    expect(readFiles(files)["styles/main.css"]).toBe("a{}");
  });

  it("lists them in order", () => {
    const files = project();
    addFile(files, "index.html");
    addFile(files, "styles/main.css");
    addFile(files, "assets/logo.svg");
    expect(filePaths(files)).toEqual([
      "assets/logo.svg",
      "index.html",
      "styles/main.css",
    ]);
  });

  it("renames, keeping what the file held", () => {
    const files = project();
    addFile(files, "main.css", "body{}");
    expect(renameFile(files, "main.css", "styles/main.css")).toBe(
      "styles/main.css",
    );
    expect(filePaths(files)).toEqual(["styles/main.css"]);
    expect(readFiles(files)["styles/main.css"]).toBe("body{}");
  });

  it("will not rename a file onto another", () => {
    const files = project();
    addFile(files, "a.css", "a");
    addFile(files, "b.css", "b");
    expect(renameFile(files, "a.css", "b.css")).toBe("b-2.css");
    expect(readFiles(files)["b.css"]).toBe("b");
    expect(readFiles(files)["b-2.css"]).toBe("a");
  });

  it("says nothing happened for a file that is not there", () => {
    expect(renameFile(project(), "gone.css", "x.css")).toBeNull();
  });

  it("renames a folder by renaming everything under it", () => {
    const files = project();
    addFile(files, "styles/main.css", "a");
    addFile(files, "styles/deep/grid.css", "b");
    addFile(files, "index.html", "c");
    renameFolder(files, "styles", "css");
    expect(filePaths(files)).toEqual([
      "css/deep/grid.css",
      "css/main.css",
      "index.html",
    ]);
    expect(readFiles(files)["css/deep/grid.css"]).toBe("b");
  });

  it("deletes one, and a folder's worth", () => {
    const files = project();
    addFile(files, "index.html");
    addFile(files, "styles/main.css");
    addFile(files, "styles/grid.css");
    deleteFile(files, "index.html");
    expect(filePaths(files)).toHaveLength(2);
    deleteFolder(files, "styles");
    expect(filePaths(files)).toEqual([]);
  });

  it("makes the three old files into real ones, once", () => {
    const files = project();
    expect(
      seedFiles(files, { html: "<h1>", css: "body{}", js: "" }, false),
    ).toBe(true);
    expect(filePaths(files)).toEqual(["index.html", "script.js", "style.css"]);
    expect(readFiles(files)["style.css"]).toBe("body{}");
    // A second look does not fill it again.
    expect(
      seedFiles(files, { html: "x", css: "y", js: "z" }, false),
    ).toBe(false);
    expect(readFiles(files)["index.html"]).toBe("<h1>");
  });

  it("does not refill a block whose files were deleted on purpose", () => {
    const files = project();
    seedFiles(files, { html: "a", css: "b", js: "c" }, false);
    deleteFile(files, "index.html");
    deleteFile(files, "style.css");
    deleteFile(files, "script.js");
    expect(seedFiles(files, { html: "a", css: "b", js: "c" }, true)).toBe(
      false,
    );
    expect(filePaths(files)).toEqual([]);
  });

  it("merges two people typing in the same file", () => {
    // The reason any of this is in the document rather than in an
    // attribute: an attribute is replaced whole, and the slower keystroke
    // would win.
    const one = new Y.Doc();
    const two = new Y.Doc();
    const mine = projectFiles(one, "b");
    const theirs = projectFiles(two, "b");
    fileText(mine, "index.html").insert(0, "hello");
    Y.applyUpdate(two, Y.encodeStateAsUpdate(one));

    fileText(mine, "index.html").insert(5, " world");
    fileText(theirs, "index.html").insert(0, "oh ");
    Y.applyUpdate(two, Y.encodeStateAsUpdate(one));
    Y.applyUpdate(one, Y.encodeStateAsUpdate(two));

    expect(readFiles(mine)["index.html"]).toBe("oh hello world");
    expect(readFiles(theirs)["index.html"]).toBe(
      readFiles(mine)["index.html"],
    );
  });
});
