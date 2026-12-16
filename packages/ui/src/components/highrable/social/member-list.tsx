"use client";

/**
 * MemberList: members of a group, followers of a page, or guests of an event,
 * with their roles. PersonRows with a StatusBadge for roles ("Admin" info,
 * "Moderator" neutral; members get none). A search field and "Invite People"
 * sit above the list. Group admins get a "More" menu per row through
 * `rowMenu` (Make Moderator, Remove from Group; removal goes through a danger
 * ConfirmDialog in the parent). Filtering here is by name only, on the
 * members already loaded.
 */

import { Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";

import type { IPersonSummary } from "./person-row";
import type { ReactNode } from "react";

import { Button } from "../../ui/button";
import { Card } from "../core/card";
import { StatusBadge } from "../core/status-badge";
import { PersonRow } from "./person-row";

export type TMemberRole = "admin" | "moderator" | "member";

export interface IMember extends IPersonSummary {
  readonly id: string;
  readonly role: TMemberRole;
  readonly href?: string;
}

interface IMemberListProps {
  readonly title?: ReactNode;
  readonly members: readonly IMember[];
  /** Total in the group, when more exist than are loaded. */
  readonly total?: number;
  readonly onInvite?: () => void;
  /** Per-row menu, shown only to group admins. */
  readonly rowMenu?: (member: IMember) => ReactNode;
  readonly className?: string;
}

export function MemberList({
  title = "Members",
  members,
  total,
  onInvite,
  rowMenu,
  className,
}: IMemberListProps) {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? members.filter((member) => member.name.toLowerCase().includes(q)) : members;
  }, [members, query]);
  const count = total ?? members.length;

  return (
    <Card
      variant="social"
      title={title}
      description={`${count.toLocaleString()} ${count === 1 ? "person" : "people"}`}
      action={
        onInvite ? (
          <Button variant="outline" size="sm" onClick={onInvite}>
            <Plus aria-hidden="true" />
            Invite People
          </Button>
        ) : null
      }
      className={className}
    >
      <label className="relative block">
        <span className="sr-only">Search members</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name"
          className="h-10 w-full rounded-hr-md border border-line-strong bg-surface pr-3 pl-9 text-body text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus max-sm:text-base"
        />
      </label>
      <div className="mt-1">
        {visible.map((member) => (
          <PersonRow
            key={member.id}
            person={member}
            href={member.href}
            meta={
              member.role === "admin" ? (
                <StatusBadge tone="info">Admin</StatusBadge>
              ) : member.role === "moderator" ? (
                <StatusBadge>Moderator</StatusBadge>
              ) : null
            }
            action={rowMenu?.(member)}
          />
        ))}
        {visible.length === 0 ? (
          <p className="py-4 text-body-sm text-ink-2">No one matches “{query.trim()}”.</p>
        ) : null}
      </div>
    </Card>
  );
}
