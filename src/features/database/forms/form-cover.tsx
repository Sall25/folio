import type { PageCover } from "src/types";
import { hasCover } from "./form-logic";

// A form's cover, as the fill page, the builder and the preview
// draw them. The data is a page's own cover shape (PageCover), so the same
// pickers fill it in.

/** The picture or gradient across the top of a form. */
export function FormCoverBand({
  cover,
}: {
  cover: PageCover | null | undefined;
}) {
  if (!cover || !hasCover(cover)) return null;
  return (
    <div className="form-cover" aria-hidden>
      {cover.coverImage ? (
        <img
          className="form-cover__image"
          src={cover.coverImage}
          alt=""
          style={{ objectPosition: `50% ${cover.positionY ?? 50}%` }}
        />
      ) : (
        <div
          className="form-cover__gradient"
          style={{ background: cover.gradient ?? undefined }}
        />
      )}
    </div>
  );
}
