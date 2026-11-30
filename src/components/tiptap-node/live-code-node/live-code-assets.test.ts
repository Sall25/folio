import { describe, expect, it } from "vitest";
import {
  allPaths,
  assetAt,
  assetPath,
  isAssetPath,
  isPicture,
  renamedAsset,
  renamedAssetFolder,
  withAsset,
  withoutAsset,
  withoutAssetFolder,
} from "./live-code-assets";

const asset = (path: string) => ({ path, url: `https://x/${path}` });

describe("where a dropped picture goes", () => {
  it("keeps its own name, in the assets folder", () => {
    expect(assetPath("thumb-1.jpg", [])).toBe("assets/thumb-1.jpg");
  });

  it("drops the folders it came from on the way in", () => {
    expect(assetPath("C:/Users/moi/Images/logo.png", [])).toBe(
      "assets/logo.png",
    );
  });

  it("numbers a name already taken, by a picture or by a file", () => {
    const taken = ["assets/logo.png", "index.html"];
    expect(assetPath("logo.png", taken)).toBe("assets/logo-2.png");
  });

  it("goes where it was dropped when that is a folder", () => {
    expect(assetPath("hero.webp", [], "images/covers")).toBe(
      "images/covers/hero.webp",
    );
  });

  it("falls back to a name when there is nothing to go on", () => {
    expect(assetPath("", [])).toBe("assets/image");
  });

  it("takes pictures and nothing else", () => {
    const file = (type: string) => new File([""], "x", { type });
    expect(isPicture(file("image/png"))).toBe(true);
    expect(isPicture(file("image/svg+xml"))).toBe(true);
    expect(isPicture(file("application/zip"))).toBe(false);
    expect(isPicture(file(""))).toBe(false);
  });
});

describe("the list of pictures", () => {
  it("adds one, and replaces it at the same path", () => {
    const one = withAsset([], asset("assets/a.png"));
    expect(one).toHaveLength(1);
    const again = withAsset(one, { path: "assets/a.png", url: "https://y" });
    expect(again).toHaveLength(1);
    expect(assetAt(again, "assets/a.png")?.url).toBe("https://y");
  });

  it("says which paths are pictures", () => {
    const held = [asset("assets/a.png")];
    expect(isAssetPath(held, "assets/a.png")).toBe(true);
    expect(isAssetPath(held, "index.html")).toBe(false);
  });

  it("removes one", () => {
    expect(withoutAsset([asset("assets/a.png")], "assets/a.png")).toEqual([]);
  });

  it("renames one, keeping where it was uploaded", () => {
    const held = [asset("assets/a.png")];
    const next = renamedAsset(held, "assets/a.png", "assets/hero.png");
    expect(next[0]).toEqual({ path: "assets/hero.png", url: "https://x/assets/a.png" });
  });

  it("will not rename one onto another picture or onto a file", () => {
    const held = [asset("assets/a.png"), asset("assets/b.png")];
    expect(renamedAsset(held, "assets/a.png", "assets/b.png")[0].path).toBe(
      "assets/b-2.png",
    );
    expect(
      renamedAsset(held, "assets/a.png", "index.html", ["index.html"])[0].path,
    ).toBe("index-2.html");
  });

  it("leaves a picture that is not there alone", () => {
    const held = [asset("assets/a.png")];
    expect(renamedAsset(held, "gone.png", "x.png")).toEqual(held);
  });

  it("renames a folder by renaming everything under it", () => {
    const held = [asset("assets/a.png"), asset("assets/deep/b.png"), asset("x.png")];
    const next = renamedAssetFolder(held, "assets", "images");
    expect(next.map((a) => a.path)).toEqual([
      "images/a.png",
      "images/deep/b.png",
      "x.png",
    ]);
  });

  it("deletes a folder's worth", () => {
    const held = [asset("assets/a.png"), asset("assets/deep/b.png"), asset("x.png")];
    expect(withoutAssetFolder(held, "assets").map((a) => a.path)).toEqual([
      "x.png",
    ]);
  });
});

describe("files and pictures, as one list", () => {
  it("sorts them together, without saying anything twice", () => {
    expect(
      allPaths(
        ["index.html", "styles/main.css"],
        [asset("assets/logo.png"), asset("index.html")],
      ),
    ).toEqual(["assets/logo.png", "index.html", "styles/main.css"]);
  });
});
