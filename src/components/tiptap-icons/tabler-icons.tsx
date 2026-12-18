// The sidebar's icons under the names its call sites already use, drawn by
// Phosphor. Phosphor is a 256 grid with a live area about three quarters of
// the box, so each is sized by its call site (see features/shell/sidebar/
// sidebar-icon.ts) and takes no stroke width.
//   <TbHome size={20} />

import {
  ArrowRight,
  Books,
  CaretDoubleLeft,
  CaretDoubleRight,
  CaretUpDown,
  ChatsCircle,
  DotsThree,
  FileText,
  House,
  MagnifyingGlass,
  NotePencil,
  Plus,
  PushPin,
  PushPinSlash,
  Shapes,
  Trash,
  Tray,
  X,
} from "@phosphor-icons/react";
import { fromPhosphor } from "src/components/icons/phosphor-adapter";
import { CaretDown, CaretRight } from "src/components/icons/caret-right-icon";

export const TbArrowRight = fromPhosphor(ArrowRight);
export const TbBooks = fromPhosphor(Books);
export const TbChevronDown = CaretDown;
export const TbChevronRight = CaretRight;
export const TbChevronsLeft = fromPhosphor(CaretDoubleLeft);
export const TbChevronsRight = fromPhosphor(CaretDoubleRight);
export const TbDots = fromPhosphor(DotsThree);
export const TbEdit = fromPhosphor(NotePencil);
export const TbFileText = fromPhosphor(FileText);
export const TbHome = fromPhosphor(House);
export const TbInbox = fromPhosphor(Tray);
export const TbMessages = fromPhosphor(ChatsCircle);
export const TbPin = fromPhosphor(PushPin);
export const TbPinnedOff = fromPhosphor(PushPinSlash);
export const TbPlus = fromPhosphor(Plus);
export const TbSearch = fromPhosphor(MagnifyingGlass);
export const TbSelector = fromPhosphor(CaretUpDown);
export const TbTemplate = fromPhosphor(Shapes);
export const TbTrash = fromPhosphor(Trash);
export const TbX = fromPhosphor(X);
