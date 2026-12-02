// The sidebar's icons, from Lucide: Home, Inbox, Chats, Teamspaces,
// Search, the default page icon, and the top row's chevron, collapse,
// compose and plus. 16px by default.
//   <SbHomeIcon />
//   <SbPageIcon size={15} />

import { sized } from "src/components/icons/sized";
import {
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  House,
  Inbox,
  MessageSquareText,
  Plus,
  Search,
  SquarePen,
  UsersRound,
} from "lucide-react";

const at = (Icon: Parameters<typeof sized>[0]) => sized(Icon, 16);

export const SbHomeIcon = at(House);
export const SbInboxIcon = at(Inbox);
export const SbChatsIcon = at(MessageSquareText);
export const SbSearchIcon = at(Search);
export const SbTeamsIcon = at(UsersRound);
export const SbPageIcon = at(FileText);
export const SbChevronDownIcon = at(ChevronDown);
export const SbCollapseIcon = at(ChevronsLeft);
export const SbExpandIcon = at(ChevronsRight);
export const SbComposeIcon = at(SquarePen);
export const SbPlusIcon = at(Plus);
export const SbChevronRightIcon = at(ChevronRight);
