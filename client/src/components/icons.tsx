import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Activity01Icon,
  CameraTripodIcon,
  Heading02Icon,
  Heading03Icon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  QuoteDownIcon,
  TextBoldIcon,
  TextItalicIcon,
  Alert02Icon,
  AlertCircleIcon,
  ArrowDown02Icon,
  ArrowExpand01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  ArrowUp02Icon,
  AudioLinesIcon,
  BanIcon,
  BellIcon,
  Bookmark02Icon,
  Calendar03Icon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CaptionsIcon,
  ChartColumnIcon,
  ChartIncreaseIcon,
  ChartLineData01Icon,
  CheckIcon,
  CheckmarkBadge01Icon,
  CheckmarkCircle02Icon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  ClapperboardIcon,
  Comment01Icon,
  Clock01Icon,
  ClosedCaptionIcon,
  Coins01Icon,
  CopyIcon,
  CpuIcon,
  CreditCardIcon,
  Delete02Icon,
  Download04Icon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FileVideoIcon,
  Film01Icon,
  FolderInputIcon,
  FolderPlusIcon,
  FullScreenIcon,
  GaugeIcon,
  GripVerticalIcon,
  HardDriveIcon,
  HelpCircleIcon,
  Home01Icon,
  Image01Icon,
  KeyRoundIcon,
  LaptopMinimalIcon,
  Layers01Icon,
  LayoutThreeColumnIcon,
  LightbulbIcon,
  LoaderCircleIcon,
  Loading03Icon,
  LockIcon,
  LogOutIcon,
  MagnetIcon,
  Mail01Icon,
  MapPinIcon,
  Menu01Icon,
  FavouriteIcon,
  Cancel01Icon,
  Mic01Icon,
  QrCode01Icon,
  SmartPhone01Icon,
  MonitorIcon,
  MoonIcon,
  MoreHorizontalIcon,
  MoveHorizontalIcon,
  MoveVerticalIcon,
  MusicIcon,
  MusicNote01Icon,
  NewspaperIcon,
  PackageIcon,
  MinusSignIcon,
  PaletteIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PauseIcon,
  PencilEdit02Icon,
  PencilIcon,
  PlayCircleIcon,
  PlayIcon,
  PlusIcon,
  Redo02Icon,
  RefreshCwIcon,
  Rocket01Icon,
  RotateCcwIcon,
  RotateCwIcon,
  ScissorsIcon,
  Search01Icon,
  SendIcon,
  Settings01Icon,
  Share08Icon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  Sun03Icon,
  Target02Icon,
  TextFontIcon,
  Tick02Icon,
  TriangleAlertIcon,
  TypeIcon,
  Undo02Icon,
  UnfoldMoreIcon,
  Upload04Icon,
  UserGroupIcon,
  UserPlusIcon,
  UserRoundIcon,
  UsersIcon,
  Video01Icon,
  VolumeHighIcon,
  WhatsappIcon,
  ZapIcon,
  ZoomInIcon,
  ZoomOutIcon,
  CornerDownLeftIcon,
  UserCircleIcon,
  RealEstate01Icon,
  ShoppingBag01Icon,
  Restaurant01Icon,
  Dumbbell01Icon,
  ChairBarberIcon,
  StethoscopeIcon,
  Mortarboard01Icon,
  UmbrellaIcon,
  Car01Icon,
  Megaphone01Icon,
  PaintRollerIcon,
  Hotel01Icon,
} from "@hugeicons/core-free-icons";
import { type ReactNode, type SVGProps } from "react";

/** Props every icon takes. Size it with a className such as "size-4", like any element. */
export type IconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & {
  readonly size?: number | string;
  readonly strokeWidth?: number;
};

/** An icon component, for props and data that hold one. */
export type IconComponent = (props: IconProps) => ReactNode;

function hugeicon(icon: IconSvgElement, name: string): IconComponent {
  function Icon({ size = 24, strokeWidth = 1.8, ...rest }: IconProps): ReactNode {
    const labelled = rest["aria-label"] !== undefined;
    return <HugeiconsIcon icon={icon} size={size} strokeWidth={strokeWidth} aria-hidden={labelled ? undefined : true} {...rest} />;
  }
  Icon.displayName = name;
  return Icon;
}

/**
 * Every icon in the app, drawn from Hugeicons (as in Lumo). Names follow what each
 * one shows. The guard "icons-are-hugeicons" stops any other icon set coming back.
 */
export const Activity = hugeicon(Activity01Icon, "Activity");
export const AlertCircle = hugeicon(AlertCircleIcon, "AlertCircle");
export const AlertTriangle = hugeicon(Alert02Icon, "AlertTriangle");
export const ArrowDown = hugeicon(ArrowDown02Icon, "ArrowDown");
export const ArrowLeft = hugeicon(ArrowLeft02Icon, "ArrowLeft");
export const ArrowRight = hugeicon(ArrowRight02Icon, "ArrowRight");
export const ArrowUp = hugeicon(ArrowUp02Icon, "ArrowUp");
export const AudioLines = hugeicon(AudioLinesIcon, "AudioLines");
export const Badge = hugeicon(CheckmarkBadge01Icon, "Badge");
export const Ban = hugeicon(BanIcon, "Ban");
export const BarChart3 = hugeicon(ChartColumnIcon, "BarChart3");
export const Bell = hugeicon(BellIcon, "Bell");
export const Calendar = hugeicon(Calendar03Icon, "Calendar");
export const CalendarClock = hugeicon(CalendarClockIcon, "CalendarClock");
export const CalendarDays = hugeicon(CalendarDaysIcon, "CalendarDays");
export const Captions = hugeicon(CaptionsIcon, "Captions");
export const ChartLine = hugeicon(ChartLineData01Icon, "ChartLine");
export const Check = hugeicon(CheckIcon, "Check");
export const CheckCircle2 = hugeicon(CheckmarkCircle02Icon, "CheckCircle2");
export const ChevronDown = hugeicon(ChevronDownIcon, "ChevronDown");
export const ChevronLeft = hugeicon(ChevronLeftIcon, "ChevronLeft");
export const ChevronRight = hugeicon(ChevronRightIcon, "ChevronRight");
export const ChevronsUpDown = hugeicon(UnfoldMoreIcon, "ChevronsUpDown");
export const CircleAlert = hugeicon(AlertCircleIcon, "CircleAlert");
export const CircleCheck = hugeicon(CircleCheckIcon, "CircleCheck");
export const CircleDashed = hugeicon(CircleDashedIcon, "CircleDashed");
export const CircleHelp = hugeicon(HelpCircleIcon, "CircleHelp");
export const Clapperboard = hugeicon(ClapperboardIcon, "Clapperboard");
export const Clock = hugeicon(Clock01Icon, "Clock");
export const Clock3 = hugeicon(Clock01Icon, "Clock3");
export const ClosedCaption = hugeicon(ClosedCaptionIcon, "ClosedCaption");
export const Coins = hugeicon(Coins01Icon, "Coins");
export const Columns3 = hugeicon(LayoutThreeColumnIcon, "Columns3");
export const Copy = hugeicon(CopyIcon, "Copy");
export const Cpu = hugeicon(CpuIcon, "Cpu");
export const CreditCard = hugeicon(CreditCardIcon, "CreditCard");
export const Download = hugeicon(Download04Icon, "Download");
export const ExternalLink = hugeicon(ExternalLinkIcon, "ExternalLink");
export const Eye = hugeicon(EyeIcon, "Eye");
export const EyeOff = hugeicon(EyeOffIcon, "EyeOff");
export const FileVideo = hugeicon(FileVideoIcon, "FileVideo");
export const Film = hugeicon(Film01Icon, "Film");
export const FolderInput = hugeicon(FolderInputIcon, "FolderInput");
export const FolderPlus = hugeicon(FolderPlusIcon, "FolderPlus");
export const Gauge = hugeicon(GaugeIcon, "Gauge");
export const GripVertical = hugeicon(GripVerticalIcon, "GripVertical");
export const HardDrive = hugeicon(HardDriveIcon, "HardDrive");
export const HelpCircle = hugeicon(HelpCircleIcon, "HelpCircle");
export const House = hugeicon(Home01Icon, "House");
export const Image = hugeicon(Image01Icon, "Image");
export const ImageIcon = hugeicon(Image01Icon, "ImageIcon");
export const KeyRound = hugeicon(KeyRoundIcon, "KeyRound");
export const LaptopMinimal = hugeicon(LaptopMinimalIcon, "LaptopMinimal");
export const Layers = hugeicon(Layers01Icon, "Layers");
export const Lightbulb = hugeicon(LightbulbIcon, "Lightbulb");
export const Loader2 = hugeicon(Loading03Icon, "Loader2");
export const LoaderCircle = hugeicon(LoaderCircleIcon, "LoaderCircle");
export const Lock = hugeicon(LockIcon, "Lock");
export const LogOut = hugeicon(LogOutIcon, "LogOut");
export const Magnet = hugeicon(MagnetIcon, "Magnet");
export const Mail = hugeicon(Mail01Icon, "Mail");
export const MapPin = hugeicon(MapPinIcon, "MapPin");
export const Maximize = hugeicon(FullScreenIcon, "Maximize");
export const Maximize2 = hugeicon(ArrowExpand01Icon, "Maximize2");
export const Menu = hugeicon(Menu01Icon, "Menu");
export const Heart = hugeicon(FavouriteIcon, "Heart");
export const MessageCircle = hugeicon(Comment01Icon, "MessageCircle");
export const Bookmark = hugeicon(Bookmark02Icon, "Bookmark");
export const Mic = hugeicon(Mic01Icon, "Mic");
export const QrCode = hugeicon(QrCode01Icon, "QrCode");
export const Smartphone = hugeicon(SmartPhone01Icon, "Smartphone");
export const Monitor = hugeicon(MonitorIcon, "Monitor");
export const Moon = hugeicon(MoonIcon, "Moon");
export const MoreHorizontal = hugeicon(MoreHorizontalIcon, "MoreHorizontal");
export const MoveHorizontal = hugeicon(MoveHorizontalIcon, "MoveHorizontal");
export const MoveVertical = hugeicon(MoveVerticalIcon, "MoveVertical");
export const Music = hugeicon(MusicIcon, "Music");
export const Music2 = hugeicon(MusicNote01Icon, "Music2");
export const Newspaper = hugeicon(NewspaperIcon, "Newspaper");
export const Package = hugeicon(PackageIcon, "Package");
export const Minus = hugeicon(MinusSignIcon, "Minus");
export const Palette = hugeicon(PaletteIcon, "Palette");
export const PanelLeftClose = hugeicon(PanelLeftCloseIcon, "PanelLeftClose");
export const PanelLeftOpen = hugeicon(PanelLeftOpenIcon, "PanelLeftOpen");
export const Pause = hugeicon(PauseIcon, "Pause");
export const PenSquare = hugeicon(PencilEdit02Icon, "PenSquare");
export const Pencil = hugeicon(PencilIcon, "Pencil");
export const Play = hugeicon(PlayIcon, "Play");
export const PlayCircle = hugeicon(PlayCircleIcon, "PlayCircle");
export const Plus = hugeicon(PlusIcon, "Plus");
export const Redo2 = hugeicon(Redo02Icon, "Redo2");
export const RefreshCw = hugeicon(RefreshCwIcon, "RefreshCw");
export const Rocket = hugeicon(Rocket01Icon, "Rocket");
export const RotateCcw = hugeicon(RotateCcwIcon, "RotateCcw");
export const RotateCw = hugeicon(RotateCwIcon, "RotateCw");
export const Scissors = hugeicon(ScissorsIcon, "Scissors");
export const Search = hugeicon(Search01Icon, "Search");
export const Send = hugeicon(SendIcon, "Send");
export const Settings = hugeicon(Settings01Icon, "Settings");
export const Share2 = hugeicon(Share08Icon, "Share2");
export const ShieldCheck = hugeicon(ShieldCheckIcon, "ShieldCheck");
export const SlidersHorizontal = hugeicon(SlidersHorizontalIcon, "SlidersHorizontal");
export const Sun = hugeicon(Sun03Icon, "Sun");
export const Target = hugeicon(Target02Icon, "Target");
export const Text = hugeicon(TextFontIcon, "Text");
export const Tick = hugeicon(Tick02Icon, "Tick");
export const Trash2 = hugeicon(Delete02Icon, "Trash2");
export const TrendingUp = hugeicon(ChartIncreaseIcon, "TrendingUp");
export const TriangleAlert = hugeicon(TriangleAlertIcon, "TriangleAlert");
export const Type = hugeicon(TypeIcon, "Type");
export const Undo2 = hugeicon(Undo02Icon, "Undo2");
export const Upload = hugeicon(Upload04Icon, "Upload");
export const UserGroup = hugeicon(UserGroupIcon, "UserGroup");
export const UserPlus = hugeicon(UserPlusIcon, "UserPlus");
export const UserRound = hugeicon(UserRoundIcon, "UserRound");
export const Users = hugeicon(UsersIcon, "Users");
export const CameraTripod = hugeicon(CameraTripodIcon, "CameraTripod");
export const Video = hugeicon(Video01Icon, "Video");
export const Volume2 = hugeicon(VolumeHighIcon, "Volume2");
export const Whatsapp = hugeicon(WhatsappIcon, "Whatsapp");
export const X = hugeicon(Cancel01Icon, "X");
export const Zap = hugeicon(ZapIcon, "Zap");
export const ZoomIn = hugeicon(ZoomInIcon, "ZoomIn");
export const ZoomOut = hugeicon(ZoomOutIcon, "ZoomOut");
export const CircleUser = hugeicon(UserCircleIcon, "CircleUser");
export const CornerDownLeft = hugeicon(CornerDownLeftIcon, "CornerDownLeft");
export const LineChart = hugeicon(ChartLineData01Icon, "LineChart");

export const TextBold = hugeicon(TextBoldIcon, "TextBold");
export const TextItalic = hugeicon(TextItalicIcon, "TextItalic");
export const HeadingTwo = hugeicon(Heading02Icon, "HeadingTwo");
export const HeadingThree = hugeicon(Heading03Icon, "HeadingThree");
export const LinkIcon = hugeicon(Link01Icon, "LinkIcon");
export const ListBullets = hugeicon(LeftToRightListBulletIcon, "ListBullets");
export const ListNumbers = hugeicon(LeftToRightListNumberIcon, "ListNumbers");
export const QuoteMark = hugeicon(QuoteDownIcon, "QuoteMark");

export const RealEstate = hugeicon(RealEstate01Icon, "RealEstate");
export const ShoppingBag = hugeicon(ShoppingBag01Icon, "ShoppingBag");
export const Restaurant = hugeicon(Restaurant01Icon, "Restaurant");
export const Dumbbell = hugeicon(Dumbbell01Icon, "Dumbbell");
export const SalonChair = hugeicon(ChairBarberIcon, "SalonChair");
export const Stethoscope = hugeicon(StethoscopeIcon, "Stethoscope");
export const GraduationCap = hugeicon(Mortarboard01Icon, "GraduationCap");
export const Umbrella = hugeicon(UmbrellaIcon, "Umbrella");
export const Car = hugeicon(Car01Icon, "Car");
export const Megaphone = hugeicon(Megaphone01Icon, "Megaphone");
export const PaintRoller = hugeicon(PaintRollerIcon, "PaintRoller");
export const Hotel = hugeicon(Hotel01Icon, "Hotel");
