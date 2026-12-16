import { useLocalStorage } from "src/hooks/use-local-storage";
import { ICON_LOOKS, isIconLook, type IconLook } from "./icon-style";

// How every Phosphor icon in the app is drawn, chosen in My settings and
// kept on this device. A page icon that carries its own look keeps it.
export const ICON_WEIGHT_KEY = "folio-icon-weight";
export const DEFAULT_ICON_WEIGHT: IconLook = "regular";
export { ICON_LOOKS as ICON_WEIGHTS };

// A stored word it does not know is the default.
export const parseIconWeight = (raw: string): IconLook =>
  isIconLook(raw) ? raw : DEFAULT_ICON_WEIGHT;

// Stored as the plain word, like the appearance setting.
const codec = {
  serialize: (value: IconLook) => value,
  deserialize: parseIconWeight,
};

export function useIconWeight() {
  return useLocalStorage<IconLook>(ICON_WEIGHT_KEY, DEFAULT_ICON_WEIGHT, codec);
}
