"use client";

import { ProfileAvatar, WalletAddressTile } from "@/features/common";
import {
  getGithubProfileUrl,
  getSafeExternalProfileUrl,
  getXProfileUrl,
} from "@/features/profile/lib/profile-format";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import { Button } from "@repo/ui/components/ui/button";
import { ExternalLink, Github, MapPin, Pencil, ShieldCheck } from "lucide-react";
import Link from "next/link";

import type { TFreelancerProfile, TFreelancerProfileStats } from "@/features/profile/types";

export function FreelancerProfileHeader({
  profile,
  stats,
  canEdit,
  onEdit,
}: {
  readonly profile: TFreelancerProfile;
  readonly stats: TFreelancerProfileStats;
  readonly canEdit: boolean;
  readonly onEdit: () => void;
}) {
  const displayName = profile.name?.trim() || "Highrable participant";
  const walletTypeLabel =
    profile.walletType === "passkey_smart_account" ? "Passkey Smart Account" : "External Wallet";
  const portfolioUrl = getSafeExternalProfileUrl(profile.portfolioUrl);
  const websiteUrl = getSafeExternalProfileUrl(profile.websiteUrl);
  const xProfileUrl = getXProfileUrl(profile.xHandle);
  const githubProfileUrl = getGithubProfileUrl(profile.githubUsername);

  return (
    <section className="overflow-hidden rounded-hr-lg border border-line bg-surface">
      {/* Cover */}
      <div className="relative h-24 border-b border-line bg-accent-soft sm:h-28">
        <div className="absolute top-3 right-3 flex flex-wrap items-center gap-2">
          <StatusBadge tone="success" className="gap-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Payments Verified
          </StatusBadge>
          {canEdit ? (
            <Button
              type="button"
              variant="outline"
              onClick={onEdit}
              className="h-9 shrink-0 rounded-full bg-surface px-4 text-label font-semibold"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Profile
            </Button>
          ) : null}
        </div>
      </div>

      {/* Identity */}
      <div className="px-5 pb-5 sm:px-6">
        <div className="-mt-10 flex flex-wrap items-end gap-4">
          <ProfileAvatar
            className="h-20 w-20 rounded-hr-lg border-4 border-surface"
            avatarUrl={profile.avatarUrl}
            displayName={displayName}
            fallbackLabel="UF"
          />
          <div className="min-w-0 pb-1">
            <span className="inline-flex h-6 items-center rounded-full border border-accent-line bg-accent-soft px-2.5 text-caption font-semibold text-accent-text">
              Freelancer
            </span>
            <h1 className="mt-1 text-[26px] leading-8 font-bold tracking-tight text-ink sm:text-[30px] sm:leading-9">
              {displayName}
            </h1>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="min-w-0 space-y-3">
            <p className="max-w-3xl text-body-sm text-ink-2">
              {profile.bio || "This freelancer has not added a bio yet."}
            </p>

            {profile.skills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {profile.skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center rounded-full border border-line bg-surface-sunken px-3 py-1 text-caption font-medium text-ink"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-4 text-body-sm">
              {profile.location ? (
                <span className="inline-flex items-center gap-1.5 text-ink-2">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {profile.location}
                </span>
              ) : null}
              {portfolioUrl ? (
                <Link
                  href={portfolioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
                >
                  Portfolio <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
              ) : null}
              {websiteUrl ? (
                <Link
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
                >
                  Website <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            {/* Social handles */}
            {profile.discordHandle || profile.xHandle || profile.githubUsername ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                {profile.discordHandle ? (
                  <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-sunken px-3 py-1.5 text-caption font-medium text-ink">
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#5865F2] text-[9px] font-bold text-white"
                      aria-hidden="true"
                    >
                      D
                    </span>
                    {profile.discordHandle}
                  </span>
                ) : null}
                {profile.xHandle && xProfileUrl ? (
                  <Link
                    href={xProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-sunken px-3 py-1.5 text-caption font-medium text-ink transition-colors hover:border-line-strong"
                  >
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded bg-ink text-[9px] font-bold text-surface"
                      aria-hidden="true"
                    >
                      X
                    </span>
                    @{profile.xHandle}
                  </Link>
                ) : null}
                {profile.githubUsername && githubProfileUrl ? (
                  <Link
                    href={githubProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-sunken px-3 py-1.5 text-caption font-medium text-ink transition-colors hover:border-line-strong"
                  >
                    <Github className="h-3.5 w-3.5" aria-hidden="true" />
                    {profile.githubUsername}
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>

          <WalletAddressTile
            className="self-start"
            address={profile.walletAddress}
            note={walletTypeLabel}
          />
        </div>
      </div>

      {/* No work footer strip */}
      {stats.completedContracts === 0 ? (
        <div className="border-t border-line bg-surface-sunken px-5 py-3 sm:px-6">
          <p className="text-caption text-ink-2">No paid jobs finished on Highrable yet</p>
        </div>
      ) : null}
    </section>
  );
}
