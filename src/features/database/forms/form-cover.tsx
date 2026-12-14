import type { PageCover } from "src/types";
import { hasCover, hasIcon } from "./form-logic";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { UploadedIcon } from "src/components/uploaded-icon/uploaded-icon";

// A form's cover and icon, as the fill page, the builder and the preview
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

/** The form's icon: an emoji, a named icon in its colour, or a picture. */
export function FormIcon({
  cover,
  size = 72,
}: {
  cover: PageCover | null | undefined;
  size?: number;
}) {
  if (!cover || !hasIcon(cover)) return null;
  const name = cover.iconName!;
  const colour =
    !cover.color || cover.color === "var(--tt-text-color)"
      ? "var(--tt-text-primary)"
      : cover.color;
  return (
    <span className="form-icon" style={{ fontSize: size }} aria-hidden>
      {cover.target === "Emoji" ? (
        name
      ) : cover.target === "Upload" ? (
        <UploadedIcon src={name} size={size} />
      ) : (
        <DynamicIcon name={name} size={size} style={{ color: colour }} />
      )}
    </span>
  );
}
