import {
  LayoutDashboard,
  Radio,
  Truck,
  AlertTriangle,
  CloudLightning,
  CalendarClock,
  LineChart,
  FileText,
  Settings,
  Layers,
} from "lucide-react";

export const NAV_SECTIONS = [
  {
    label: "Operations",
    items: [
      { to: "/", label: "Command Centre", icon: LayoutDashboard },
      { to: "/dispatch", label: "Dispatch Dashboard", icon: Radio },
      { to: "/fleet", label: "Fleet Overview", icon: Truck },
      { to: "/delays", label: "Active Delays", icon: AlertTriangle },
      { to: "/external", label: "External Influences", icon: CloudLightning },
      { to: "/scheduled", label: "Scheduled Delays", icon: CalendarClock },
    ],
  },
  {
    label: "Analysis",
    items: [
      { to: "/intelligence", label: "Fleet Intelligence", icon: LineChart },
      { to: "/reports", label: "Reports", icon: FileText },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/admin", label: "Administration", icon: Settings },
      { to: "/admin/categories", label: "Delay Categories", icon: Layers },
    ],
  },
];