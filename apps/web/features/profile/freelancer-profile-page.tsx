"use client";

import { parseWalletAddressParam } from "@/core/seo";
import { WalletStatusCard } from "@/core/wallet/components/wallet-status-card";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { PageLoadingState } from "@/features/common/components/layout/page-loading-state";
import { isSameWallet } from "@/features/marketplace/lib/wallet";
import { ModeSwitchCard } from "@/features/mode";
import { EditFreelancerProfileForm } from "@/features/profile/components/edit-freelancer-profile-form";
import { FreelancerProfileHeader } from "@/features/profile/components/freelancer-profile-header";
import { FreelancerReputationSection } from "@/features/profile/components/freelancer-reputation-section";
import { api } from "@repo/convex-client";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@repo/ui/responsive-dialog";
import { useQuery } from "convex/react";
import { UserRoundX } from "lucide-react";
import { useMemo, useState } from "react";

import type { TFreelancerProfileResponse } from "@/features/profile/types";

export function FreelancerProfilePage({ walletAddress }: { readonly walletAddress: string }) {
  const decodedWalletAddress = useMemo(() => {
    return parseWalletAddressParam(walletAddress);
  }, [walletAddress]);
  const socialProfile = useQuery(
    api.newsfeed.queries.profile,
    decodedWalletAddress ? { walletAddress: decodedWalletAddress } : "skip",
  );
  const [isEditing, setIsEditing] = useState(false);
  const walletIdentity = useHighrableWalletIdentity();
  const profileData = useQuery(
    api.profiles.getFreelancerProfile,
    decodedWalletAddress ? { walletAddress: decodedWalletAddress } : "skip",
  ) as TFreelancerProfileResponse | null | undefined;

  if (!decodedWalletAddress) {
    return (
      <EmptyState
        icon={UserRoundX}
        size="page"
        title="Freelancer Profile Not Found"
        description="Check the wallet address and try again."
      />
    );
  }

  if (profileData === undefined) {
    return <PageLoadingState label="freelancer profile" />;
  }

  if (profileData === null) {
    return (
      <EmptyState
        icon={UserRoundX}
        size="page"
        title="Freelancer Profile Not Found"
        description="This wallet does not have a public freelancer profile yet."
      />
    );
  }

  const { profile, stats, verifiedReviews, recentContracts } = profileData;
  const canEdit = isSameWallet(walletIdentity.walletAddress, profile.walletAddress);

  return (
    <div className="space-y-8">
      {socialProfile?.details?.coverUrl && (
        <img
          src={socialProfile.details.coverUrl}
          alt="Profile cover"
          className="h-40 w-full rounded-hr-lg border border-line object-cover sm:h-56"
        />
      )}
      <FreelancerProfileHeader
        profile={{
          ...profile,
          name: socialProfile?.author.name ?? profile.name,
          avatarUrl: socialProfile?.author.avatarUrl ?? profile.avatarUrl,
        }}
        stats={stats}
        canEdit={canEdit}
        onEdit={() => setIsEditing(true)}
      />
      {socialProfile?.details?.headline && (
        <p className="text-body text-ink-2">{socialProfile.details.headline}</p>
      )}

      {canEdit ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <WalletStatusCard />
          <ModeSwitchCard />
        </div>
      ) : null}

      <ResponsiveDialog open={isEditing && canEdit} onOpenChange={setIsEditing}>
        <ResponsiveDialogContent className="max-w-3xl">
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle className="text-section-title text-ink">
              Edit Profile
            </ResponsiveDialogTitle>
            <ResponsiveDialogDescription className="text-body-sm text-ink-2">
              Keep these fields aligned with your public onboarding identity.
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <ResponsiveDialogBody>
            {canEdit ? (
              <EditFreelancerProfileForm
                profile={{ ...profile, name: socialProfile?.author.name ?? profile.name }}
                onSaved={() => setIsEditing(false)}
                onCancel={() => setIsEditing(false)}
              />
            ) : null}
          </ResponsiveDialogBody>
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      <FreelancerReputationSection
        stats={stats}
        reviews={verifiedReviews}
        contracts={recentContracts}
        walletAddress={decodedWalletAddress}
      />
    </div>
  );
}
