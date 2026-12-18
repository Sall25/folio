// The sidebar's icons, all Phosphor. 16px by default; the sidebar sets its own
// sizes (features/shell/sidebar/sidebar-icon.ts).
//   <SbHomeIcon />
//   <SbPageIcon size={15} />

import {
  ChatCircleText,
  FileText,
  MagnifyingGlass,
  Plus,
  SidebarSimple,
  Tray,
  Users,
} from "@phosphor-icons/react";
import { forwardRef } from "react";
import type { Icon as PhosphorIcon, IconProps } from "@phosphor-icons/react";
import { sized } from "src/components/icons/sized";
import { fromPhosphor } from "src/components/icons/phosphor-adapter";
import { CaretDown, CaretRight } from "src/components/icons/caret-right-icon";
import { FilePlus, House as FolioHouse } from "src/components/icons/folio";

const at = (Icon: Parameters<typeof sized>[0]) => sized(Icon, 16);
// The same panel with its divider on the right: the sidebar, open.
const SidebarSimpleRight: PhosphorIcon = forwardRef<SVGSVGElement, IconProps>(
  function SidebarSimpleRight(props, ref) {
    return <SidebarSimple {...props} mirrored ref={ref} />;
  },
);

const ph = (Glyph: Parameters<typeof fromPhosphor>[0]) =>
  at(fromPhosphor(Glyph));

// Folio's own, filled: the filled home mark and the outlined new-page mark (icons/folio/svg).
export const SbHomeIcon = at(FolioHouse);
export const SbInboxIcon = ph(Tray);
export const SbChatsIcon = ph(ChatCircleText);
export const SbSearchIcon = ph(MagnifyingGlass);
export const SbTeamsIcon = ph(Users);
export const SbPageIcon = ph(FileText);
export const SbChevronDownIcon = at(CaretDown);
export const SbCollapseIcon = ph(SidebarSimple);
export const SbExpandIcon = ph(SidebarSimpleRight);
export const SbComposeIcon = at(FilePlus);
export const SbPlusIcon = ph(Plus);
export const SbChevronRightIcon = at(CaretRight);
