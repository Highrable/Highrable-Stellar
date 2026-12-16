"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { Button } from "@repo/ui/components/ui/button";
import Link from "next/link";
import React from "react";

import type { ReactNode } from "react";

import { MODE_COPY, type TAppMode } from "./mode-config";
import { useAppMode } from "./mode-provider";

interface IModeGateProps {
  /** The mode that is allowed to see `children`. */
  readonly allow: TAppMode;
  /** What this area is for, in plain words ("post a job"). */
  readonly purpose: string;
  readonly children: ReactNode;
}

/**
 * Shows the page only in the matching mode. In the other mode it explains why the page is
 * hidden and offers a one-click switch, so freelancers never see client tools and vice versa.
 */
export function ModeGate({ allow, purpose, children }: IModeGateProps) {
  const { mode, isReady } = useAppMode();
  const walletIdentity = useHighrableWalletIdentity();

  if (!isReady) {
    return <p className="text-body-sm text-ink-2">Loading…</p>;
  }

  if (mode === allow) {
    return <>{children}</>;
  }

  const needed = MODE_COPY[allow];
  const profileHref = walletIdentity.walletAddress
    ? `/${mode === "client" ? "clients" : "freelancers"}/${encodeURIComponent(walletIdentity.walletAddress)}`
    : "/dashboard";
  const other: TAppMode = allow === "client" ? "freelancer" : "client";

  return (
    <div className="max-w-lg py-6">
      <h1 className="text-section-title font-semibold text-ink">
        This Page Is for {needed.shortLabel} Mode
      </h1>
      <p className="mt-2 text-body-sm leading-relaxed text-ink-2">
        You are currently in {MODE_COPY[other].label}. To {purpose}, change your mode to{" "}
        {needed.label} on your profile page.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Button asChild className="h-10 rounded-full px-5 font-semibold">
          <Link href={profileHref}>Go to My Profile</Link>
        </Button>
        <Link
          href="/dashboard"
          className="text-label font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline"
        >
          Go to My Dashboard
        </Link>
      </div>
    </div>
  );
}

/** Renders `children` only when the current mode matches. Use to hide buttons and panels. */
export function ModeOnly({
  mode: allowed,
  children,
}: {
  readonly mode: TAppMode;
  readonly children: ReactNode;
}) {
  const { mode } = useAppMode();

  return mode === allowed ? <>{children}</> : null;
}
