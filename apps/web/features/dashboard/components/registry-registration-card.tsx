"use client";

import { useRegistryRegistration } from "@/features/onboarding/hooks/use-registry-registration";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Button } from "@repo/ui/components/ui/button";
import { Loader2, ShieldCheck } from "lucide-react";
import React from "react";

export function RegistryRegistrationCard() {
  const registration = useRegistryRegistration();

  if (registration.isLoading || registration.isVerified) {
    return null;
  }

  const hasRecoverableTransaction =
    registration.hasPendingTransaction || registration.transaction?.status === "success";

  return (
    <section
      aria-labelledby="registry-registration-title"
      className="grid gap-3 rounded-hr-lg border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex max-w-2xl items-start gap-3">
          <IconTile icon={ShieldCheck} className="max-sm:hidden" />
          <div className="space-y-1">
            <h2 id="registry-registration-title" className="text-card-title text-ink">
              Register Your Wallet on Stellar
            </h2>
            <p className="text-body-sm text-ink-2">
              Registration is optional for existing members. It saves your wallet address and the
              time you registered on Stellar, where anyone can see them. A Stellar network fee may
              apply.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          {hasRecoverableTransaction ? (
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              disabled={registration.isBusy || !registration.isConfigured}
              onClick={() => void registration.checkRegistration()}
            >
              Check Registration
            </Button>
          ) : null}
          <Button
            type="button"
            className="rounded-full"
            disabled={registration.isBusy || !registration.isConfigured}
            onClick={() => void registration.register()}
          >
            {registration.isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            {registration.isBusy ? registration.stepLabel || "Working…" : "Register Wallet"}
          </Button>
        </div>
      </div>

      {registration.configurationError ? (
        <Notice tone="warning" role="note">
          {registration.configurationError}
        </Notice>
      ) : null}

      {registration.stepLabel ? (
        <p role="status" aria-live="polite" className="text-body-sm text-ink-2">
          {registration.stepLabel}…
        </p>
      ) : null}

      {registration.error ? <Notice tone="danger">{registration.error}</Notice> : null}
    </section>
  );
}
