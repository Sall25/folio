import { createElement, forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";
import {
  type Icon as PhosphorIcon,
  type IconWeight,
  ArrowCounterClockwise as PhArrowCounterClockwise,
  ArrowDown as PhArrowDown,
  ArrowLeft as PhArrowLeft,
  ArrowRight as PhArrowRight,
  ArrowSquareOut as PhArrowSquareOut,
  ArrowUp as PhArrowUp,
  ArrowUpRight as PhArrowUpRight,
  ArrowsClockwise as PhArrowsClockwise,
  ArrowsDownUp as PhArrowsDownUp,
  ArrowsOut as PhArrowsOut,
  Bell as PhBell,
  BookOpen as PhBookOpen,
  BookmarkSimple as PhBookmarkSimple,
  Buildings as PhBuildings,
  CalendarBlank as PhCalendarBlank,
  CaretDown as PhCaretDown,
  CaretLeft as PhCaretLeft,
  CaretUp as PhCaretUp,
  Check as PhCheck,
  CheckCircle as PhCheckCircle,
  Circle as PhCircle,
  Clock as PhClock,
  Code as PhCode,
  Columns as PhColumns,
  Copy as PhCopy,
  Database as PhDatabase,
  DotsSixVertical as PhDotsSixVertical,
  DotsThree as PhDotsThree,
  DownloadSimple as PhDownloadSimple,
  EnvelopeSimple as PhEnvelopeSimple,
  Eye as PhEye,
  EyeSlash as PhEyeSlash,
  FileText as PhFileText,
  Flag as PhFlag,
  Folder as PhFolder,
  Funnel as PhFunnel,
  FunnelSimple as PhFunnelSimple,
  Gear as PhGear,
  Globe as PhGlobe,
  Hash as PhHash,
  Image as PhImage,
  Info as PhInfo,
  Keyboard as PhKeyboard,
  Lightbulb as PhLightbulb,
  Link as PhLink,
  LinkBreak as PhLinkBreak,
  List as PhList,
  ListBullets as PhListBullets,
  ListChecks as PhListChecks,
  ListNumbers as PhListNumbers,
  Lock as PhLock,
  MagnifyingGlass as PhMagnifyingGlass,
  Microphone as PhMicrophone,
  MicrophoneSlash as PhMicrophoneSlash,
  Minus as PhMinus,
  Monitor as PhMonitor,
  Moon as PhMoon,
  Palette as PhPalette,
  Paperclip as PhPaperclip,
  Pause as PhPause,
  PencilSimple as PhPencilSimple,
  Phone as PhPhone,
  Play as PhPlay,
  Plus as PhPlus,
  Quotes as PhQuotes,
  Shield as PhShield,
  SignOut as PhSignOut,
  SlidersHorizontal as PhSlidersHorizontal,
  Smiley as PhSmiley,
  Square as PhSquare,
  SquaresFour as PhSquaresFour,
  Stack as PhStack,
  Star as PhStar,
  Sun as PhSun,
  Table as PhTable,
  Trash as PhTrash,
  UploadSimple as PhUploadSimple,
  User as PhUser,
  UserPlus as PhUserPlus,
  Users as PhUsers,
  VideoCamera as PhVideoCamera,
  Warning as PhWarning,
  WarningCircle as PhWarningCircle,
  X as PhX,
} from "@phosphor-icons/react";

// Folio's icons, drawn by Phosphor (a trial of it beside Lucide).
//
// Each one is the same shape of component as a Lucide icon (size, color, a
// className, a ref), so index.ts exports it under the name a call site
// already imports and nothing else changes. strokeWidth and
// absoluteStrokeWidth mean nothing to Phosphor, whose weight is a word:
// that is chosen once, here.

/** regular, light, bold, fill, duotone, thin. */
export const PHOSPHOR_WEIGHT: IconWeight = "regular";

function fromPhosphor(Glyph: PhosphorIcon): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, Omit<LucideProps, "ref">>(
    function PhosphorGlyph(props, ref) {
      const {
        size = 24,
        color,
        strokeWidth,
        absoluteStrokeWidth,
        ...rest
      } = props;
      // Lucide's own props, which Phosphor has no use for.
      void strokeWidth;
      void absoluteStrokeWidth;
      return createElement(Glyph, {
        ref,
        size,
        color,
        weight: PHOSPHOR_WEIGHT,
        ...rest,
      });
    },
  );
  Icon.displayName = Glyph.displayName ?? "PhosphorIcon";
  return Icon as LucideIcon;
}

// One component per Phosphor glyph, then each name a call site imports
// (the Lucide names and the aliases index.ts gave them) points at it.
const ArrowCounterClockwise = fromPhosphor(PhArrowCounterClockwise);
const ArrowDown = fromPhosphor(PhArrowDown);
const ArrowLeft = fromPhosphor(PhArrowLeft);
const ArrowRight = fromPhosphor(PhArrowRight);
const ArrowSquareOut = fromPhosphor(PhArrowSquareOut);
const ArrowUp = fromPhosphor(PhArrowUp);
const ArrowUpRight = fromPhosphor(PhArrowUpRight);
const ArrowsClockwise = fromPhosphor(PhArrowsClockwise);
const ArrowsDownUp = fromPhosphor(PhArrowsDownUp);
const ArrowsOut = fromPhosphor(PhArrowsOut);
const Bell = fromPhosphor(PhBell);
const BookOpen = fromPhosphor(PhBookOpen);
const BookmarkSimple = fromPhosphor(PhBookmarkSimple);
const Buildings = fromPhosphor(PhBuildings);
const CalendarBlank = fromPhosphor(PhCalendarBlank);
const CaretDown = fromPhosphor(PhCaretDown);
const CaretLeft = fromPhosphor(PhCaretLeft);
const CaretUp = fromPhosphor(PhCaretUp);
const Check = fromPhosphor(PhCheck);
const CheckCircle = fromPhosphor(PhCheckCircle);
const Circle = fromPhosphor(PhCircle);
const Clock = fromPhosphor(PhClock);
const Code = fromPhosphor(PhCode);
const Columns = fromPhosphor(PhColumns);
const Copy = fromPhosphor(PhCopy);
const Database = fromPhosphor(PhDatabase);
const DotsSixVertical = fromPhosphor(PhDotsSixVertical);
const DotsThree = fromPhosphor(PhDotsThree);
const DownloadSimple = fromPhosphor(PhDownloadSimple);
const EnvelopeSimple = fromPhosphor(PhEnvelopeSimple);
const Eye = fromPhosphor(PhEye);
const EyeSlash = fromPhosphor(PhEyeSlash);
const FileText = fromPhosphor(PhFileText);
const Flag = fromPhosphor(PhFlag);
const Folder = fromPhosphor(PhFolder);
const Funnel = fromPhosphor(PhFunnel);
const FunnelSimple = fromPhosphor(PhFunnelSimple);
const Gear = fromPhosphor(PhGear);
const Globe = fromPhosphor(PhGlobe);
const Hash = fromPhosphor(PhHash);
const Image = fromPhosphor(PhImage);
const Info = fromPhosphor(PhInfo);
const Keyboard = fromPhosphor(PhKeyboard);
const Lightbulb = fromPhosphor(PhLightbulb);
const Link = fromPhosphor(PhLink);
const LinkBreak = fromPhosphor(PhLinkBreak);
const List = fromPhosphor(PhList);
const ListBullets = fromPhosphor(PhListBullets);
const ListChecks = fromPhosphor(PhListChecks);
const ListNumbers = fromPhosphor(PhListNumbers);
const Lock = fromPhosphor(PhLock);
const MagnifyingGlass = fromPhosphor(PhMagnifyingGlass);
const Microphone = fromPhosphor(PhMicrophone);
const MicrophoneSlash = fromPhosphor(PhMicrophoneSlash);
const Minus = fromPhosphor(PhMinus);
const Monitor = fromPhosphor(PhMonitor);
const Moon = fromPhosphor(PhMoon);
const Palette = fromPhosphor(PhPalette);
const Paperclip = fromPhosphor(PhPaperclip);
const Pause = fromPhosphor(PhPause);
const PencilSimple = fromPhosphor(PhPencilSimple);
const Phone = fromPhosphor(PhPhone);
const Play = fromPhosphor(PhPlay);
const Plus = fromPhosphor(PhPlus);
const Quotes = fromPhosphor(PhQuotes);
const Shield = fromPhosphor(PhShield);
const SignOut = fromPhosphor(PhSignOut);
const SlidersHorizontal = fromPhosphor(PhSlidersHorizontal);
const Smiley = fromPhosphor(PhSmiley);
const Square = fromPhosphor(PhSquare);
const SquaresFour = fromPhosphor(PhSquaresFour);
const Stack = fromPhosphor(PhStack);
const Star = fromPhosphor(PhStar);
const Sun = fromPhosphor(PhSun);
const Table = fromPhosphor(PhTable);
const Trash = fromPhosphor(PhTrash);
const UploadSimple = fromPhosphor(PhUploadSimple);
const User = fromPhosphor(PhUser);
const UserPlus = fromPhosphor(PhUserPlus);
const Users = fromPhosphor(PhUsers);
const VideoCamera = fromPhosphor(PhVideoCamera);
const Warning = fromPhosphor(PhWarning);
const WarningCircle = fromPhosphor(PhWarningCircle);
const X = fromPhosphor(PhX);

export {
  WarningCircle as AlertCircle,
  ArrowDown as ArrowDown,
  ArrowLeft as ArrowLeft,
  ArrowRight as ArrowRight,
  ArrowUp as ArrowUp,
  ArrowsDownUp as ArrowUpDown,
  ArrowUpRight as ArrowUpRight,
  Bell as Bell,
  BookOpen as BookOpen,
  BookmarkSimple as Bookmark,
  Buildings as Building2,
  CalendarBlank as Calendar,
  Check as Check,
  CheckCircle as CheckCircle2,
  Check as CheckIcon,
  CaretDown as ChevronDown,
  CaretLeft as ChevronLeft,
  CaretUp as ChevronUp,
  Circle as Circle,
  WarningCircle as CircleAlert,
  CheckCircle as CircleCheck,
  Clock as Clock,
  Code as Code2,
  Columns as Columns3,
  Copy as Copy,
  Copy as CopyIcon,
  Database as Database,
  DownloadSimple as Download,
  DownloadSimple as DownloadIcon,
  PencilSimple as Edit,
  DotsThree as Ellipsis,
  ArrowSquareOut as ExternalLink,
  Eye as Eye,
  EyeSlash as EyeOff,
  FileText as FileText,
  Funnel as Filter,
  Flag as Flag,
  Folder as Folder,
  Globe as Globe,
  DotsSixVertical as GripVertical,
  Hash as Hash,
  Image as Image,
  Image as ImageIcon,
  Info as Info,
  Keyboard as Keyboard,
  Stack as Layers,
  SquaresFour as LayoutGrid,
  ListBullets as LayoutList,
  SquaresFour as LayoutTemplate,
  Lightbulb as Lightbulb,
  Link as Link,
  Link as Link2,
  ListBullets as List,
  ListChecks as ListChecks,
  FunnelSimple as ListFilter,
  ListBullets as ListIcon,
  ListNumbers as ListOrdered,
  Lock as Lock,
  Lock as LockIcon,
  Lock as LockKeyhole,
  SignOut as LogOut,
  EnvelopeSimple as Mail,
  ArrowsOut as Maximize2,
  List as Menu,
  Microphone as Mic,
  MicrophoneSlash as MicOff,
  Minus as Minus,
  Monitor as Monitor,
  Moon as Moon,
  DotsThree as MoreHorizontal,
  Palette as Palette,
  Paperclip as Paperclip,
  Pause as Pause,
  PencilSimple as Pencil,
  PencilSimple as PencilIcon,
  Phone as Phone,
  Play as Play,
  Plus as Plus,
  Plus as PlusIcon,
  Quotes as Quote,
  ArrowsClockwise as RefreshCw,
  ArrowCounterClockwise as RotateCcw,
  MagnifyingGlass as Search,
  Gear as Settings,
  Gear as Settings2,
  Shield as Shield,
  SlidersHorizontal as SlidersHorizontal,
  Smiley as Smile,
  Square as Square,
  Star as Star,
  Sun as Sun,
  Table as Table,
  Table as Table2,
  Trash as Trash,
  Trash as Trash2,
  Warning as TriangleAlert,
  LinkBreak as Unlink,
  UploadSimple as Upload,
  User as User,
  UserPlus as UserPlus,
  User as UserRound,
  Users as Users,
  Users as Users2,
  Users as UsersRound,
  VideoCamera as Video,
  X as X,
};
