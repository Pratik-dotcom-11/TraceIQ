import {
  Activity,
  FileCode2,
  History,
  Home,
  Layers,
  LayoutDashboard,
  Palette,
  Search,
  Settings,
  Terminal,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  description: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Landing",
        href: "/",
        icon: Home,
        description: "Product overview & architecture",
      },
      {
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        description: "Search hub, metrics & recent queries",
      },
    ],
  },
  {
    title: "Retrieval Pipeline",
    items: [
      {
        label: "Search (FIND)",
        href: "/search",
        icon: Search,
        badge: "API",
        description: "Discover & rank trustworthy sources",
      },
      {
        label: "Inspect",
        href: "/inspect",
        icon: Layers,
        badge: "API",
        description: "Map sections, tables, and charts",
      },
      {
        label: "Evidence Viewer",
        href: "/open",
        icon: FileCode2,
        badge: "API",
        description: "Open exact addressable slices",
      },
      {
        label: "API Playground",
        href: "/playground",
        icon: Terminal,
        badge: "DX",
        description: "Test FIND, INSPECT & OPEN in browser",
      },
    ],
  },
  {
    title: "Observability",
    items: [
      {
        label: "History",
        href: "/history",
        icon: History,
        description: "Previous searches & retrieved evidence",
      },
      {
        label: "Benchmarks",
        href: "/benchmarks",
        icon: Activity,
        description: "Evaluation runs & metrics",
      },
    ],
  },
  {
    title: "Platform",
    items: [
      {
        label: "Design System",
        href: "/design-system",
        icon: Palette,
        description: "UI tokens, components & states",
      },
      {
        label: "Settings",
        href: "/settings",
        icon: Settings,
        description: "Appearance & environment status",
      },
    ],
  },
];

export function findNavItem(pathname: string): NavItem | undefined {
  for (const group of NAV_GROUPS) {
    const exact = group.items.find((item) => item.href === pathname);
    if (exact) return exact;
  }
  return undefined;
}
