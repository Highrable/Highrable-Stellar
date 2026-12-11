"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useRouter } from "next/navigation";
import React from "react";

import { MODE_COPY } from "./mode-config";
import { useAppMode } from "./mode-provider";
import { ModeSwitch } from "./mode-switch";

/** The only place the mode can be changed. Shown on the person's own profile pages. */
export function ModeSwitchCard() {
  const { mode } = useAppMode();
  const router = useRouter();
  const walletIdentity = useHighrableWalletIdentity();

  return (
    <section className="flex h-full flex-col justify-between gap-4 rounded-2xl border p-5">
      <div>
        <h2 className="text-body-sm font-semibold text-ink">Mode</h2>
        <p className="mt-1 text-body-sm text-ink-2">
          You are in {MODE_COPY[mode].label}. {MODE_COPY[mode].tagline} Switch to see the pages for
          the other role.
        </p>
      </div>
      <ModeSwitch
        size="large"
        fullWidth
        onChange={(nextMode) => {
          // Show the profile that matches the role that was just chosen.
          if (walletIdentity.walletAddress) {
            router.push(
              `/${nextMode === "client" ? "clients" : "freelancers"}/${encodeURIComponent(walletIdentity.walletAddress)}`,
            );
          }
        }}
      />
    </section>
  );
}
