// The sidebar's icons, all Phosphor. 16px by default; the sidebar sets its own
// sizes (features/shell/sidebar/sidebar-icon.ts).
//   <SbHomeIcon />
//   <SbPageIcon size={15} />

import {
  CaretDown,
  CaretRight,
  ChatCircleText,
  FileText,
  House,
  MagnifyingGlass,
  NotePencil,
  Plus,
  SidebarSimple,
  Tray,
  Users,
} from "@phosphor-icons/react";
import { forwardRef } from "react";
import type { Icon as PhosphorIcon, IconProps } from "@phosphor-icons/react";
import { sized } from "src/components/icons/sized";
import { fromPhosphor } from "src/components/icons/phosphor-adapter";

const at = (Icon: Parameters<typeof sized>[0]) => sized(Icon, 16);
// The same panel with its divider on the right: the sidebar, open.
const SidebarSimpleRight: PhosphorIcon = forwardRef<SVGSVGElement, IconProps>(
  function SidebarSimpleRight(props, ref) {
    return <SidebarSimple {...props} mirrored ref={ref} />;
  },
);

const ph = (Glyph: Parameters<typeof fromPhosphor>[0]) =>
  at(fromPhosphor(Glyph));

// Home is the one filled glyph: a solid house reads as "start here".
const HouseFilled: PhosphorIcon = forwardRef<SVGSVGElement, IconProps>(
  function HouseFilled(props, ref) {
    return <House {...props} weight="fill" ref={ref} />;
  },
);

export const SbHomeIcon = ph(HouseFilled);
export const SbInboxIcon = ph(Tray);
export const SbChatsIcon = ph(ChatCircleText);
export const SbSearchIcon = ph(MagnifyingGlass);
export const SbTeamsIcon = ph(Users);
export const SbPageIcon = ph(FileText);
export const SbChevronDownIcon = ph(CaretDown);
export const SbCollapseIcon = ph(SidebarSimple);
export const SbExpandIcon = ph(SidebarSimpleRight);
export const SbComposeIcon = ph(NotePencil);
export const SbPlusIcon = ph(Plus);
export const SbChevronRightIcon = ph(CaretRight);
