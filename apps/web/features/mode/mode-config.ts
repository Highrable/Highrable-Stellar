import {
  Briefcase,
  FilePlus2,
  Gavel,
  LayoutDashboard,
  Search,
  Store,
  UserRound,
  UsersRound,
} from "lucide-react";

import type { TDashboardMode } from "@/features/dashboard/types";
import type { LucideIcon } from "lucide-react";

export type TAppMode = TDashboardMode;

/** Query parameter a link can use to open a page in a given mode (`/post-job?mode=client`). */
export const MODE_QUERY_PARAM = "mode";

export function parseAppMode(value: string | null): TAppMode | null {
  return value === "client" || value === "freelancer" ? value : null;
}

/** Builds a link that switches the visitor into `mode` when the page opens. */
export function withModeHref(href: string, mode: TAppMode): string {
  const separator = href.includes("?") ? "&" : "?";
  return `${href}${separator}${MODE_QUERY_PARAM}=${mode}`;
}

export interface IModeCopy {
  /** Short name used in badges and the switch ("Freelancer"). */
  readonly shortLabel: string;
  /** Full label ("Freelancer mode"). */
  readonly label: string;
  /** One-line explanation of what the user can do in this mode. */
  readonly tagline: string;
  /** Colour name shown to users in helper text. */
  readonly colorName: string;
  readonly icon: LucideIcon;
}

export const MODE_COPY: Record<TAppMode, IModeCopy> = {
  freelancer: {
    shortLabel: "Freelancer",
    label: "Freelancer Mode",
    tagline: "You are finding work and getting paid.",
    colorName: "orange",
    icon: UserRound,
  },
  client: {
    shortLabel: "Client",
    label: "Client Mode",
    tagline: "You are hiring people and paying for work.",
    colorName: "yellow",
    icon: Briefcase,
  },
};

export interface IModeNavItem {
  readonly name: string;
  readonly href: string;
  readonly description: string;
  readonly icon: LucideIcon;
}

/** Navigation shown for each mode. Pages that belong to the other mode are never listed. */
export const MODE_NAVIGATION: Record<TAppMode, readonly IModeNavItem[]> = {
  freelancer: [
    {
      name: "Find Work",
      href: "/marketplace",
      description: "Browse open jobs and apply",
      icon: Search,
    },
    {
      name: "My Work",
      href: "/dashboard",
      description: "Your earnings and active jobs",
      icon: LayoutDashboard,
    },
    {
      name: "My Services",
      href: "/dashboard/services",
      description: "Services you offer to clients",
      icon: Store,
    },
    {
      name: "Disputes",
      href: "/disputes",
      description: "Problems you have raised or received",
      icon: Gavel,
    },
  ],
  client: [
    {
      name: "Post a Job",
      href: "/post-job",
      description: "Describe the work you need done",
      icon: FilePlus2,
    },
    {
      name: "My Jobs",
      href: "/dashboard",
      description: "Jobs you posted and their progress",
      icon: LayoutDashboard,
    },
    {
      name: "Browse Services",
      href: "/marketplace/services",
      description: "Services freelancers offer",
      icon: Store,
    },
    {
      name: "Find Freelancers",
      href: "/talent",
      description: "Look for people to hire",
      icon: UsersRound,
    },
    {
      name: "Disputes",
      href: "/disputes",
      description: "Problems you have raised or received",
      icon: Gavel,
    },
  ],
};

/**
 * The href of the most specific item matching `pathname`, so a nested entry
 * (`/dashboard/services`) wins over its parent (`/dashboard`).
 */
export function getActiveNavHref(
  items: readonly Pick<IModeNavItem, "href">[],
  pathname: string,
): string | undefined {
  let active: string | undefined;
  for (const { href } of items) {
    const matches = pathname === href || pathname.startsWith(`${href}/`);
    if (matches && (active === undefined || href.length > active.length)) active = href;
  }
  return active;
}
