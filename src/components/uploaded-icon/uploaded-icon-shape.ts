/** Marks an icon uploaded "as it is" (not cut to a circle). It travels in the
 *  uploaded file's name, so an icon needs nothing stored beside its URL. */
export const ORIGINAL_ICON_MARK = "icon-original";

export function isOriginalIcon(src: string): boolean {
  return new RegExp(`-${ORIGINAL_ICON_MARK}\\.\\w+(?:[?#]|$)`).test(src);
}
