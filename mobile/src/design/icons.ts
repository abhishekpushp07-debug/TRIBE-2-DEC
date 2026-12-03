// The one icon family: Lucide (ISC licence) on react-native-svg, outline, one stroke, on every platform.
// The single canonical map from semantic names to glyphs. Each glyph is imported on its own path, so only these
// are bundled. Screens and components use the semantic names only.
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Camera from "lucide-react-native/icons/camera";
import CircleUserRound from "lucide-react-native/icons/circle-user-round";
import EyeOff from "lucide-react-native/icons/eye-off";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import House from "lucide-react-native/icons/house";
import Inbox from "lucide-react-native/icons/inbox";
import Link2Off from "lucide-react-native/icons/link-2-off";
import MessageCircleQuestionMark from "lucide-react-native/icons/message-circle-question-mark";
import Network from "lucide-react-native/icons/network";
import Search from "lucide-react-native/icons/search";
import SquarePen from "lucide-react-native/icons/square-pen";
import SquarePlus from "lucide-react-native/icons/square-plus";
import Users from "lucide-react-native/icons/users";
import X from "lucide-react-native/icons/x";

export const icons = {
  home: House,
  colleges: GraduationCap,
  tribes: Network,
  connections: Users,
  create: SquarePlus,
  search: Search,
  inbox: Inbox,
  profile: CircleUserRound,
  close: X,
  back: ArrowLeft,
  unavailable: Link2Off,
  post: SquarePen,
  question: MessageCircleQuestionMark,
  event: CalendarDays,
  photo: Camera,
  confession: EyeOff,
} as const;

export type IconKey = keyof typeof icons;
