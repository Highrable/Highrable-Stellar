/**
 * LinkList: portfolio and social links on a profile (website, Behance,
 * Dribbble, GitHub, LinkedIn, X, Instagram, any other link). Each row: a
 * small tile with the site's letters, the label, and the shortened address;
 * opens in a new tab. The owner's order is kept; the first is the main
 * portfolio. `compact` shows tiles only (ProfileHeader), with the label as
 * accessible text. Only http(s) links are shown.
 */

import { ArrowUpRight, Link2 } from "lucide-react";

import { cn } from "../../../lib/utils";
import { safeHref } from "../forms/rich-text";

export type TLinkSite =
  | "website"
  | "behance"
  | "dribbble"
  | "github"
  | "linkedin"
  | "x"
  | "instagram"
  | "other";

export const LINK_SITES: readonly {
  readonly value: TLinkSite;
  readonly label: string;
  readonly mark: string;
}[] = [
  { value: "website", label: "Website", mark: "W" },
  { value: "behance", label: "Behance", mark: "Be" },
  { value: "dribbble", label: "Dribbble", mark: "Dr" },
  { value: "github", label: "GitHub", mark: "GH" },
  { value: "linkedin", label: "LinkedIn", mark: "in" },
  { value: "x", label: "X", mark: "X" },
  { value: "instagram", label: "Instagram", mark: "IG" },
  { value: "other", label: "Other", mark: "" },
];

export interface IProfileLink {
  readonly id: string;
  readonly site: TLinkSite;
  readonly url: string;
  /** Overrides the site name, e.g. "Portfolio Website". */
  readonly label?: string;
}

export function shortUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/$/, "");
    return `${parsed.hostname.replace(/^www\./, "")}${path}`;
  } catch {
    return url;
  }
}

function Mark({ site }: { readonly site: TLinkSite }) {
  const mark = LINK_SITES.find((item) => item.value === site)?.mark;
  return (
    <span
      aria-hidden="true"
      className="grid size-8 flex-none place-items-center rounded-hr-md bg-surface-sunken text-[12px] font-bold text-ink-2"
    >
      {mark || <Link2 className="size-4" />}
    </span>
  );
}

export function LinkList({
  links,
  compact = false,
  className,
}: {
  readonly links: readonly IProfileLink[];
  readonly compact?: boolean;
  readonly className?: string;
}) {
  const safe = links
    .map((link) => ({ ...link, href: safeHref(link.url) }))
    .filter((link): link is IProfileLink & { href: string } => Boolean(link.href));
  if (safe.length === 0) return null;
  const nameOf = (link: IProfileLink) =>
    link.label ?? LINK_SITES.find((item) => item.value === link.site)?.label ?? "Link";

  if (compact) {
    return (
      <ul className={cn("m-0 flex list-none flex-wrap gap-1.5 p-0", className)}>
        {safe.map((link) => (
          <li key={link.id}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-hr-md hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
            >
              <Mark site={link.site} />
              <span className="sr-only">{nameOf(link)} (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className={cn("m-0 grid list-none gap-0.5 p-0", className)}>
      {safe.map((link) => (
        <li key={link.id}>
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="grid grid-cols-[32px_1fr_auto] items-center gap-3 rounded-hr-md p-2 text-body-sm text-ink hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
          >
            <Mark site={link.site} />
            <span className="truncate">{nameOf(link)}</span>
            <span className="flex min-w-0 items-center gap-1 text-caption text-ink-3">
              <span className="max-w-[180px] truncate">{shortUrl(link.href)}</span>
              <ArrowUpRight className="size-3.5 flex-none" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
