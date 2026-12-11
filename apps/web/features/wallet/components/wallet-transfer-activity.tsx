"use client";

import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { api } from "@repo/convex-client";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { StatusBadge, type TStatusTone } from "@repo/ui/components/highrable/core/status-badge";
import { Button } from "@repo/ui/components/ui/button";
import { useQuery } from "convex/react";
import { ExternalLink, Send } from "lucide-react";

interface IWalletTransferActivityProps {
  readonly walletAddress: string;
}

type TWalletTransferActivityItem = {
  readonly _id: string;
  readonly status: "pending" | "success" | "failed";
  readonly txHash?: string;
  readonly recipientAddress?: string;
  readonly recipientType?: "classic_account" | "contract_account";
  readonly asset?: "XLM" | "USDC";
  readonly amount?: string;
  readonly errorMessage?: string;
  readonly createdAt: number;
};

function formatRecipientType(recipientType: TWalletTransferActivityItem["recipientType"]): string {
  return recipientType === "contract_account" ? "Passkey Smart Account" : "External Wallet";
}

function formatTimestamp(value: number): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

function shortenAddress(address: string | undefined): string {
  if (!address) {
    return "Unknown recipient";
  }

  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

const STATUS_BADGE: Record<
  TWalletTransferActivityItem["status"],
  { readonly tone: TStatusTone; readonly label: string }
> = {
  success: { tone: "success", label: "Success" },
  failed: { tone: "danger", label: "Failed" },
  pending: { tone: "warning", label: "Pending" },
};

export function WalletTransferActivity({ walletAddress }: IWalletTransferActivityProps) {
  const transfers = useQuery(api.transactions.listWalletTransfersByWallet, { walletAddress }) as
    | readonly TWalletTransferActivityItem[]
    | undefined;

  return (
    <section className="overflow-hidden rounded-hr-lg border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line bg-surface-sunken px-5 py-4">
        <div>
          <h3 className="text-card-title font-semibold text-ink">Recent Transfers</h3>
          <p className="mt-0.5 text-body-sm text-ink-2">Passkey wallet transfer activity</p>
        </div>
      </div>
      <div className="divide-y divide-line">
        {transfers === undefined ? (
          <div role="status" className="flex items-center gap-2 px-5 py-4 text-body-sm text-ink-2">
            <span
              className="h-2 w-2 animate-pulse rounded-full bg-(--accent-fill) motion-reduce:animate-none"
              aria-hidden="true"
            />
            Loading transfer activity...
          </div>
        ) : transfers.length === 0 ? (
          <EmptyState icon={Send} title="No Passkey Transfers Yet" className="m-4" />
        ) : (
          transfers.map((transfer) => (
            <article key={transfer._id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-body-sm font-semibold text-ink tabular-nums">
                    {transfer.amount ?? "0"} {transfer.asset ?? "USDC"}
                  </p>
                  <StatusBadge tone={STATUS_BADGE[transfer.status].tone}>
                    {STATUS_BADGE[transfer.status].label}
                  </StatusBadge>
                </div>
                <p className="mt-1.5 truncate font-mono text-caption text-ink-2">
                  To {shortenAddress(transfer.recipientAddress)} /{" "}
                  {formatRecipientType(transfer.recipientType)}
                </p>
                {transfer.errorMessage ? (
                  <p className="mt-1 text-caption font-medium text-danger-text">
                    {transfer.errorMessage}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2 sm:justify-end">
                <span className="font-mono text-caption text-ink-3">
                  {formatTimestamp(transfer.createdAt)}
                </span>
                {transfer.txHash ? (
                  <Button
                    asChild
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 shrink-0 rounded-full border-line"
                  >
                    <a
                      href={getTxExplorerUrl(transfer.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open transfer on Stellar explorer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </Button>
                ) : null}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
