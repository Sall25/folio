import { describe, expect, it } from "vitest";
import { firstImageSrc } from "./first-image";

// A card with no cover shows the first image of its page (gallery, board).

const img = (src: string) => ({ type: "image", attrs: { src } });
const p = (text: string) => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});

describe("a card's cover from its page", () => {
  it("is the first image, in document order", () => {
    const doc = {
      type: "doc",
      content: [p("intro"), img("https://x/a.png"), img("https://x/b.png")],
    };
    expect(firstImageSrc(doc)).toBe("https://x/a.png");
  });

  it("finds an image inside columns or other blocks before a later one", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "columns",
          content: [{ type: "column", content: [img("https://x/in.png")] }],
        },
        img("https://x/after.png"),
      ],
    };
    expect(firstImageSrc(doc)).toBe("https://x/in.png");
  });

  it("skips images still uploading, and pages without any", () => {
    expect(
      firstImageSrc({
        type: "doc",
        content: [img("blob:http://localhost/1"), img("https://x/c.png")],
      }),
    ).toBe("https://x/c.png");
    expect(
      firstImageSrc({ type: "doc", content: [p("text only")] }),
    ).toBeNull();
    expect(firstImageSrc(null)).toBeNull();
  });

  const video = (src: string, poster: string | null = null) => ({
    type: "video",
    attrs: { src, poster },
  });

  it("is a video's thumbnail when no image comes first", () => {
    const doc = {
      type: "doc",
      content: [
        p("intro"),
        video(
          "https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view",
          "https://x/poster.png",
        ),
        img("https://x/later.png"),
      ],
    };
    expect(firstImageSrc(doc)).toBe("https://x/poster.png");
  });

  it("is whichever of an image and a video comes first", () => {
    const yt = video("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(
      firstImageSrc({ type: "doc", content: [img("https://x/a.png"), yt] }),
    ).toBe("https://x/a.png");
    expect(
      firstImageSrc({ type: "doc", content: [yt, img("https://x/a.png")] }),
    ).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  });

  it("passes over a video with no still", () => {
    const doc = {
      type: "doc",
      content: [
        video("https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view"),
        video("https://x/clip.mp4"),
        img("https://x/after.png"),
      ],
    };
    expect(firstImageSrc(doc)).toBe("https://x/after.png");
  });
});
