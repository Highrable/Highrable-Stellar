"use client";

/**
 * SettlementPanel: how an admin decides who gets the money in a dispute. It
 * replaces the "basis points" box with plain choices and a live preview.
 *
 * - ChoiceCard outcomes: Refund the Client, Pay the Freelancer, Split the
 *   Payment. A split uses a slider and a % field in 1% steps; both sides'
 *   amounts update as it moves. Admins never see basis points: the panel
 *   hands `freelancerBps` (1% = 100) to the parent, which sends it as today.
 * - A required decision note both sides see; an optional internal note.
 * - "Review Settlement" opens a ConfirmDialog "Settle This Dispute?" with
 *   both amounts, the note and "This can't be undone." Its button is
 *   "Settle Dispute" and calls `onSettle`.
 * - `blockedReason` disables it with a Notice; `progress` (a
 *   TransactionProgress with Check Status) replaces the panel while an
 *   attempt is running or needs checking.
 *
 * Preview amounts use exact decimal maths on the amount string; the
 * contract's own rounding decides the final split.
 */

import { useId, useState } from "react";

import type { ReactNode } from "react";

import { Button } from "../../ui/button";
import { Card } from "../core/card";
import { Field } from "../core/field";
import { MoneySummary } from "../core/money-summary";
import { Notice } from "../core/notice";
import { ChoiceCard } from "../forms/choice-card";
import { TextArea } from "../forms/text-input";
import { ConfirmDialog } from "../modals/confirm-dialog";

type TOutcome = "refund" | "pay" | "split";

const SCALE = 7; // Stellar amounts have 7 decimal places.

function toUnits(amount: string): bigint {
  const [whole = "0", fraction = ""] = amount.replace(/,/g, "").trim().split(".");
  return (
    BigInt(whole || "0") * 10n ** BigInt(SCALE) +
    BigInt((fraction + "0".repeat(SCALE)).slice(0, SCALE) || "0")
  );
}

function formatUnits(units: bigint): string {
  const base = 10n ** BigInt(SCALE);
  const whole = units / base;
  const fraction = (units % base).toString().padStart(SCALE, "0").replace(/0+$/, "").padEnd(2, "0");
  return `${whole.toLocaleString("en-US")}.${fraction}`;
}

export interface ISettlementDecision {
  readonly outcome: TOutcome;
  /** Freelancer's share in basis points (0–10000). */
  readonly freelancerBps: number;
  readonly decisionNote: string;
  readonly internalNote: string;
}

interface ISettlementPanelProps {
  /** Amount on hold as a decimal string, e.g. "1250.00". */
  readonly amount: string;
  readonly asset?: string;
  readonly clientName: string;
  readonly freelancerName: string;
  readonly onSettle: (decision: ISettlementDecision) => void;
  /** The settle call is waiting for the wallet. */
  readonly pending?: boolean;
  readonly blockedReason?: ReactNode;
  readonly progress?: ReactNode;
  readonly className?: string;
}

export function SettlementPanel({
  amount,
  asset = "USDC",
  clientName,
  freelancerName,
  onSettle,
  pending = false,
  blockedReason,
  progress,
  className,
}: ISettlementPanelProps) {
  const sliderId = useId();
  const [outcome, setOutcome] = useState<TOutcome | null>(null);
  const [percent, setPercent] = useState(50);
  const [percentText, setPercentText] = useState("50");
  const [decisionNote, setDecisionNote] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [noteTouched, setNoteTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const share = outcome === "refund" ? 0 : outcome === "pay" ? 100 : percent;
  const total = toUnits(amount);
  const freelancerUnits = (total * BigInt(share)) / 100n;
  const clientUnits = total - freelancerUnits;
  const noteMissing = decisionNote.trim().length === 0;
  const totalLabel = formatUnits(total);

  const setShare = (value: number) => {
    const next = Math.min(100, Math.max(0, Math.round(value)));
    setPercent(next);
    setPercentText(String(next));
  };

  if (progress) return <div className={className}>{progress}</div>;

  const decision: ISettlementDecision = {
    outcome: outcome ?? "split",
    freelancerBps: share * 100,
    decisionNote: decisionNote.trim(),
    internalNote: internalNote.trim(),
  };

  return (
    <Card
      title="Settle Dispute"
      description={`Decide who gets the ${totalLabel} ${asset} on hold.`}
      footer={
        <Button
          disabled={Boolean(blockedReason) || !outcome}
          onClick={() => {
            setNoteTouched(true);
            if (!noteMissing) setConfirming(true);
          }}
        >
          Review Settlement
        </Button>
      }
      bodyClassName="grid gap-5"
      className={className}
    >
      {blockedReason ? <Notice tone="warning">{blockedReason}</Notice> : null}
      <ChoiceCard
        name="settlement-outcome"
        legend="Outcome"
        value={outcome}
        onChange={setOutcome}
        options={[
          {
            value: "refund",
            title: "Refund the Client",
            description: `${clientName} gets the full amount back.`,
          },
          {
            value: "pay",
            title: "Pay the Freelancer",
            description: `${freelancerName} gets the full amount.`,
          },
          {
            value: "split",
            title: "Split the Payment",
            description: "Each side gets a share you choose.",
          },
        ]}
      />

      {outcome === "split" ? (
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <label htmlFor={sliderId} className="text-label text-ink">
              Freelancer's Share
            </label>
            <div className="flex items-center gap-3">
              <input
                id={sliderId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={percent}
                onChange={(event) => setShare(Number(event.target.value))}
                aria-valuetext={`${percent}% to ${freelancerName}`}
                className="h-6 w-full accent-accent-text"
              />
              <div className="relative w-24 flex-none">
                <input
                  inputMode="numeric"
                  value={percentText}
                  aria-label="Freelancer's share in percent"
                  onChange={(event) => {
                    const text = event.target.value.replace(/[^\d]/g, "").slice(0, 3);
                    setPercentText(text);
                    if (text !== "") setPercent(Math.min(100, Number(text)));
                  }}
                  onBlur={() => setShare(Number(percentText || 0))}
                  className="h-10 w-full rounded-hr-md border border-line-strong bg-surface pr-8 pl-3 text-body text-ink tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus max-sm:text-base"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body-sm text-ink-3">
                  %
                </span>
              </div>
            </div>
          </div>
          <div aria-live="polite" className="grid grid-cols-2 gap-3">
            {[
              { who: `${freelancerName} (Freelancer) Gets`, units: freelancerUnits, pct: share },
              { who: `${clientName} (Client) Gets`, units: clientUnits, pct: 100 - share },
            ].map((side) => (
              <div key={side.who} className="rounded-hr-md bg-surface-sunken px-4 py-3">
                <div className="text-caption text-ink-2">{side.who}</div>
                <div className="text-[20px] leading-7 font-bold whitespace-nowrap text-ink tabular-nums">
                  {formatUnits(side.units)} {asset}
                </div>
                <div className="text-caption text-ink-3">{side.pct}%</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <Field
        label="Decision Note"
        hint="Both sides see this note."
        error={noteTouched && noteMissing ? "Explain the decision to both sides." : undefined}
      >
        <TextArea
          value={decisionNote}
          onChange={(event) => setDecisionNote(event.target.value)}
          onBlur={() => setNoteTouched(true)}
        />
      </Field>
      <Field label="Internal Note" optional hint="Only admins see this.">
        <TextArea
          rows={3}
          value={internalNote}
          onChange={(event) => setInternalNote(event.target.value)}
        />
      </Field>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Settle This Dispute?"
        description="The money moves as shown. This can't be undone."
        confirmLabel="Settle Dispute"
        pending={pending}
        onConfirm={() => onSettle(decision)}
      >
        <MoneySummary
          rows={[
            {
              label: `${freelancerName} Gets`,
              amount: formatUnits(freelancerUnits),
              currency: asset,
            },
            { label: `${clientName} Gets`, amount: formatUnits(clientUnits), currency: asset },
          ]}
          total={{ label: "On Hold", amount: totalLabel, currency: asset }}
        />
        <div className="rounded-hr-md bg-surface-sunken px-3 py-2 text-body-sm whitespace-pre-wrap text-ink-2">
          {decision.decisionNote}
        </div>
      </ConfirmDialog>
    </Card>
  );
}
