// The new-page starter's icons (template, database views, the row
// chevron), from Lucide. 16px by default.

import { sized } from "src/components/icons/sized";
import {
  Share2,
  Calendar,
  ChartGantt,
  ChevronRight,
  GalleryThumbnails,
  LayoutTemplate,
  List,
  SquareKanban,
  Table,
} from "lucide-react";

const at = (Icon: Parameters<typeof sized>[0]) => sized(Icon, 16);

export const PsTemplateIcon = at(LayoutTemplate);
export const PsTableIcon = at(Table);
export const PsBoardIcon = at(SquareKanban);
export const PsListIcon = at(List);
export const PsGalleryIcon = at(GalleryThumbnails);
export const PsCalendarIcon = at(Calendar);
export const PsTimelineIcon = at(ChartGantt);
export const PsChevronRightIcon = at(ChevronRight);
export const PsGraphIcon = at(Share2);
