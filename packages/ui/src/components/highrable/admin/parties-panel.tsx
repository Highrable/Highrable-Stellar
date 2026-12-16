/**
 * PartiesPanel: client and freelancer side by side, so an admin sees both
 * sides fairly before reading the details. Each side: role, name and one
 * line, a copyable wallet AddressTile, and two trust facts (jobs paid or
 * finished, past disputes). The side that opened the dispute gets an
 * "Opened the Dispute" badge. Names link to public profiles; there is no
 * message button here.
 */

import type { IDetailItem } from "../core/detail-list";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { AddressTile } from "../core/address-tile";
import { DetailList } from "../core/detail-list";
import { StatusBadge } from "../core/status-badge";
import { Avatar } from "../social/avatar";

export interface IParty {
  readonly name: string;
  readonly line?: ReactNode;
  readonly avatarUrl?: string | null;
  readonly wallet: string;
  readonly profileHref?: string;
  readonly facts: readonly IDetailItem[];
}

function PartyCard({
  side,
  party,
  opened,
}: {
  readonly side: string;
  readonly party: IParty;
  readonly opened: boolean;
}) {
  return (
    <section
      aria-label={`${side}: ${party.name}`}
      className="grid content-start gap-3 rounded-hr-lg border border-line bg-surface px-5 py-4"
    >
      <div className="flex items-center justify-between gap-2 text-caption font-semibold text-ink-2">
        {side}
        {opened ? <StatusBadge tone="warning">Opened the Dispute</StatusBadge> : null}
      </div>
      <div className="flex items-center gap-2.5">
        <Avatar name={party.name} src={party.avatarUrl} />
        <div className="min-w-0">
          <div className="truncate font-semibold text-ink">
            {party.profileHref ? (
              <a
                href={party.profileHref}
                className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {party.name}
              </a>
            ) : (
              party.name
            )}
          </div>
          {party.line ? <div className="truncate text-caption text-ink-2">{party.line}</div> : null}
        </div>
      </div>
      <AddressTile value={party.wallet} copyLabel={`Copy ${side.toLowerCase()} wallet address`} />
      <DetailList items={party.facts} />
    </section>
  );
}

export function PartiesPanel({
  client,
  freelancer,
  openedBy,
  className,
}: {
  readonly client: IParty;
  readonly freelancer: IParty;
  readonly openedBy: "client" | "freelancer";
  readonly className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4", className)}>
      <PartyCard side="Client" party={client} opened={openedBy === "client"} />
      <PartyCard side="Freelancer" party={freelancer} opened={openedBy === "freelancer"} />
    </div>
  );
}
