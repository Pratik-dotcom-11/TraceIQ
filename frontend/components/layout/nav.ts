import {
  Activity,
  FileCode2,
  History,
  Layers,
  LayoutDashboard,
  Palette,
  Search,
  Settings,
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
    title: "Workspace",
    items: [
      {
        label: "Overview",
        href: "/",
        icon: LayoutDashboard,
        description: "Platform status & retrieval primitives",
      },
      {
        label: "Find",
        href: "/search",
        icon: Search,
        badge: "API",
        description: "Discover & rank trustworthy web sources",
      },
      {
        label: "Inspect",
        href: "/inspect",
        icon: Layers,
        badge: "API",
        description: "Map webpage sections, tables, and charts",
      },
      {
        label: "Open",
        href: "/open",
        icon: FileCode2,
        badge: "API",
        description: "Retrieve an exact addressable slice",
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
        description: "Past searches and retrieved slices",
      },
      {
        label: "Benchmarks",
        href: "/benchmarks",
        icon: Activity,
        description: "Latency and token-savings runs",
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
        description: "UI tokens, components, and states",
      },
      {
        label: "Settings",
        href: "/settings",
        icon: Settings,
        description: "Environment & account configuration",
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
