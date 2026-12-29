import { cn } from "@repo/ui/lib/utils";
import React from "react";

export interface OfferVersion {
  version: number;
  status: "proposed" | "superseded" | "declined" | "accepted";
  scope: string;
  deliverables: string;
  amount: string;
  assetSymbol: string;
  assetContractId: string;
  deadlineUtc: string;
  reviewWindowHours: number;
}

/** One version's full terms, shared by the offer panel and the decision dialogs. */
export function VersionTerms({ offer, className }: { offer: OfferVersion; className?: string }) {
  const terms = [
    ["Scope", offer.scope],
    ["Deliverables", offer.deliverables],
    ["Amount", offer.amount + " " + offer.assetSymbol],
    ["Asset contract", offer.assetContractId],
    ["Delivery deadline (UTC)", offer.deadlineUtc],
    ["Review window", offer.reviewWindowHours + " hours"],
  ];
  return (
    <dl className={cn("grid gap-3 sm:grid-cols-2", className)}>
      {terms.map(([label, value]) => (
        <div key={label}>
          <dt className="text-body-sm text-ink-2">{label}</dt>
          <dd className="wrap-anywhere whitespace-pre-wrap">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
