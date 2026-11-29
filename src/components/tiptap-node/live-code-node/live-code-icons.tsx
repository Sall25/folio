import { createIcon } from "src/components/icons";
import { kindOf } from "./live-code-paths";

// What each kind of file looks like.
//
// A colour, and nothing more, for everything that is code: the languages
// have no glyph worth the room at this size — theirs are lettering rather
// than pictures, and a column of tiny words is harder to read than a
// column of names. A picture is the exception, because it is the one kind
// that is not code at all and the one whose row opens something other
// than an editor.

const Image = createIcon("LiveCodeImageFile", "image");

/** The mark for a path, coloured by what it holds. */
export function FileIcon({
  path,
  size = 15,
  className,
}: {
  path: string;
  size?: number;
  className?: string;
}) {
  const kind = kindOf(path);
  const marks = `live-code-kind live-code-kind--${kind}${
    className ? ` ${className}` : ""
  }`;

  if (kind === "image")
    return <Image size={size} aria-hidden className={marks} />;

  return <span className={`${marks} live-code-kind--dot`} aria-hidden />;
}
