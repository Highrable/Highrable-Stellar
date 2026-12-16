/**
 * CommunityHeader: the top of a group, page or profile. Cover (160px, the
 * image or the accent gradient), an xl Avatar overlapping it (square for
 * groups and pages, round for people), the name (24px bold), one line of
 * facts, one primary action (Join, Follow, Edit Page) with secondary ones
 * beside it (Invite, Message, a More menu with Report), and tabs underneath
 * (Posts, Members, Events, About) where the active tab has a 2px accent
 * underline. Tabs are links between sub-pages, marked with aria-current.
 */

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Avatar } from "./avatar";
import { CommunityCover } from "./community-card";

export interface ICommunityTab {
  readonly id: string;
  readonly label: ReactNode;
  readonly href: string;
}

interface ICommunityHeaderProps {
  readonly name: string;
  readonly shape?: "person" | "community";
  readonly line?: ReactNode;
  readonly cover?: string | null;
  readonly logo?: string | null;
  /** Secondary actions first, primary last. */
  readonly actions?: ReactNode;
  readonly tabs?: readonly ICommunityTab[];
  readonly activeTab?: string;
  readonly className?: string;
}

export function CommunityHeader({
  name,
  shape = "community",
  line,
  cover,
  logo,
  actions,
  tabs = [],
  activeTab,
  className,
}: ICommunityHeaderProps) {
  return (
    <header
      className={cn(
        "overflow-hidden rounded-hr-xl border border-line bg-surface shadow-tactile",
        className,
      )}
    >
      <CommunityCover src={cover} tall />
      <div className="flex flex-wrap items-end gap-4 px-6 pb-4">
        <div className="-mt-12 self-start">
          <Avatar name={name} src={logo} size="xl" shape={shape} />
        </div>
        <div className="min-w-[200px] flex-1 self-start pt-3">
          <h1 className="m-0 text-[24px] leading-[30px] font-bold tracking-[-0.01em] text-ink">
            {name}
          </h1>
          {line ? <div className="text-body-sm text-ink-2">{line}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {tabs.length > 0 ? (
        <nav
          aria-label={`${name} sections`}
          className="flex gap-1 overflow-x-auto border-t border-line px-4"
        >
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <a
                key={tab.id}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "border-b-2 px-3 pt-3 pb-2.5 text-[14px] whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
                  active
                    ? "border-accent-fill font-semibold text-ink"
                    : "border-transparent font-medium text-ink-2 hover:text-ink",
                )}
              >
                {tab.label}
              </a>
            );
          })}
        </nav>
      ) : null}
    </header>
  );
}
