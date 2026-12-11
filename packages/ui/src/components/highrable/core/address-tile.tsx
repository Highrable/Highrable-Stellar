"use client";

/**
 * AddressTile: a wallet address or transaction ID, shortened, in the mono
 * `address` style, with a copy button. Use for every address shown to people
 * (admin parties, detail lists, account reviews). Never for labels.
 */

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "../../../lib/utils";

/** Shortens `GABCDEF…WXYZ` style identifiers; short values are returned as is. */
export function shortenAddress(value: string, head = 4, tail = 4): string {
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

interface IAddressTileProps {
  readonly value: string;
  /** Accessible name for the copy button, e.g. "Copy client wallet address". */
  readonly copyLabel?: string;
  /** `tile` is the tinted info block; `plain` is inline text with a copy icon. */
  readonly variant?: "tile" | "plain";
  readonly className?: string;
}

export function AddressTile({
  value,
  copyLabel = "Copy address",
  variant = "tile",
  className,
}: IAddressTileProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <span
      className={cn(
        "inline-flex w-fit max-w-full items-center gap-2 font-mono text-[13px] leading-[18px]",
        variant === "tile"
          ? "rounded-hr-md border border-info-line bg-info-soft px-2.5 py-1 text-info-text"
          : "text-ink-2",
        className,
      )}
    >
      <span title={value} className="truncate">
        {shortenAddress(value)}
      </span>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : copyLabel}
        className="grid size-6 flex-none place-items-center rounded-hr-sm text-current hover:bg-surface/60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
      >
        {copied ? (
          <Check className="size-3.5" aria-hidden="true" />
        ) : (
          <Copy className="size-3.5" aria-hidden="true" />
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied" : ""}
      </span>
    </span>
  );
}
