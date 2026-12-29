"use client";

import { getEscrowAssetByContractId } from "@/core/stellar/payment-assets";
import { formatOfferDeadline, type TServiceOfferTerms } from "@/features/services/lib/offer-terms";
import { AddressTile } from "@repo/ui/components/highrable/core/address-tile";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import * as React from "react";

export interface IServiceOfferTermsSummaryProps {
  readonly terms: TServiceOfferTerms;
  readonly className?: string;
}

/** Read-only offer terms, shared by the preview, history and decision views. */
export function ServiceOfferTermsSummary({ terms, className }: IServiceOfferTermsSummaryProps) {
  const symbol = getEscrowAssetByContractId(terms.assetContractId)?.symbol;
  const deadline = formatOfferDeadline(terms.deadlineAt);

  return (
    <DetailList
      className={className}
      items={[
        {
          label: "Scope",
          value: <span className="whitespace-pre-wrap">{terms.scope}</span>,
        },
        {
          label: "Deliverables",
          value: <span className="whitespace-pre-wrap">{terms.deliverables}</span>,
        },
        {
          label: "Amount",
          value: (
            <span className="tabular-nums">
              {symbol ? `${terms.amount} ${symbol}` : terms.amount}
            </span>
          ),
        },
        {
          label: "Payment Asset",
          value: (
            <span className="flex flex-wrap items-center gap-2">
              {symbol ?? "Unsupported asset"}
              <AddressTile
                variant="plain"
                value={terms.assetContractId}
                copyLabel="Copy asset contract ID"
              />
            </span>
          ),
        },
        {
          label: "Delivery Deadline",
          value: (
            <time dateTime={new Date(terms.deadlineAt).toISOString()}>
              <span className="block">{deadline.local}</span>
              <span className="block text-ink-2">{deadline.utc}</span>
            </time>
          ),
        },
        {
          label: "Review Window",
          value: `${terms.reviewWindowDays} ${terms.reviewWindowDays === 1 ? "day" : "days"}`,
        },
      ]}
    />
  );
}
