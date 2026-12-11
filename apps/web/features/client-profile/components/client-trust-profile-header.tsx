"use client";

import { ClientReliabilityBadge } from "@/features/client-profile/components/client-reliability-badge";
import { ProfileAvatar, WalletAddressTile } from "@/features/common";
import { HighrableV2IconNotice } from "@repo/ui/components/highrable/v2-marketing";
import { Button } from "@repo/ui/components/ui/button";
import { ExternalLink, MapPin, Pencil } from "lucide-react";
import Link from "next/link";

import type { TClientTrustIndicator } from "@/features/client-profile/lib/client-trust";
import type { TClientProfile } from "@/features/client-profile/types";

function getClientNoticeTone(
  indicatorTone: TClientTrustIndicator["tone"],
): "danger" | "success" | "warning" {
  if (indicatorTone === "danger") {
    return "danger";
  }

  if (indicatorTone === "warning") {
    return "warning";
  }

  return "success";
}

export function ClientTrustProfileHeader({
  profile,
  indicator,
  canEdit,
  onEdit,
}: {
  readonly profile: TClientProfile;
  readonly indicator: TClientTrustIndicator;
  readonly canEdit: boolean;
  readonly onEdit: () => void;
}) {
  const displayName = profile.name?.trim() || "Highrable Member";
  const walletTypeLabel =
    profile.walletType === "passkey_smart_account" ? "Passkey Smart Account" : "External Wallet";

  return (
    <section className="overflow-hidden rounded-hr-lg border border-line bg-surface">
      <div className="relative h-24 border-b border-line bg-accent-soft sm:h-28">
        {canEdit ? (
          <Button
            type="button"
            variant="outline"
            onClick={onEdit}
            className="absolute top-3 right-3 h-9 rounded-full bg-surface px-4 text-label font-semibold"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit Client Profile
          </Button>
        ) : null}
      </div>

      <div className="px-5 pb-5 sm:px-6">
        <div className="-mt-10 flex flex-wrap items-end gap-4">
          <ProfileAvatar
            className="h-20 w-20 rounded-hr-lg border-4 border-surface"
            avatarUrl={profile.avatarUrl}
            displayName={displayName}
            fallbackLabel="UC"
          />
          <div className="min-w-0 pb-1">
            <span className="inline-flex h-6 items-center rounded-full border border-accent-line bg-accent-soft px-2.5 text-caption font-semibold text-accent-text">
              Client
            </span>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h1 className="text-[26px] leading-8 font-bold tracking-tight text-ink sm:text-[30px] sm:leading-9">
                {displayName}
              </h1>
              <ClientReliabilityBadge indicator={indicator} />
              <HighrableV2IconNotice
                label="How client trust signals work"
                tone={getClientNoticeTone(indicator.tone)}
                message={
                  <span>
                    Client trust signals come from this client's Highrable payment holds.{" "}
                    {indicator.description}
                  </span>
                }
              />
              <HighrableV2IconNotice
                label="Before working with this client"
                tone="warning"
                message="Freelancers should start work only when a specific gig or milestone is marked Payment Secured. A client profile may show funded history, but each new job still needs its own payment hold."
              />
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="min-w-0 space-y-3">
            {profile.companyName && profile.name ? (
              <p className="text-body-sm font-medium text-ink">{profile.companyName}</p>
            ) : null}
            <p className="max-w-3xl text-body-sm text-ink-2">
              {profile.bio || "This client has not added a profile bio yet."}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-body-sm">
              {profile.location ? (
                <span className="inline-flex items-center gap-1 text-ink-2">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {profile.location}
                </span>
              ) : null}
              {profile.websiteUrl ? (
                <Link
                  href={profile.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
                >
                  Website <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          </div>
          <WalletAddressTile
            className="self-start"
            address={profile.walletAddress}
            note={walletTypeLabel}
          />
        </div>
      </div>
    </section>
  );
}
