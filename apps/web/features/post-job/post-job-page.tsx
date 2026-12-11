"use client";

import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { ProductPageHero } from "@/features/common/components/layout/product-page-hero";
import { ModeGate } from "@/features/mode";
import { useRequireOnboarding } from "@/features/onboarding";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Button } from "@repo/ui/components/ui/button";
import { FilePlus2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";

const CreateJobForm = dynamic(
  () =>
    import("@/features/marketplace/components/create-job-form").then(
      (module) => module.CreateJobForm,
    ),
  { loading: () => <p role="status">Loading the job form…</p> },
);

/** Standalone client job-posting page using the validated marketplace form flow. */
export function PostJobPage() {
  const router = useRouter();
  const walletIdentity = useHighrableWalletIdentity();
  const onboardingGuard = useRequireOnboarding();

  if (!walletIdentity.isConnected) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-hr-lg border border-line bg-surface px-6 py-10 text-center">
        <IconTile icon={FilePlus2} tone="accent" size="lg" />
        <div>
          <h1 className="text-section-title text-ink">Post a Job</h1>
          <p className="mt-2 text-body-sm text-ink-2">
            Connect your wallet to post a job and start finding talent on Highrable.
          </p>
        </div>
        <WalletConnectTrigger className="h-11 px-6" label="Connect Wallet to Post a Job" />
      </div>
    );
  }

  if (onboardingGuard.isCheckingOnboarding) {
    return (
      <p role="status" className="text-body-sm text-ink-2">
        Checking onboarding…
      </p>
    );
  }

  return (
    <ModeGate allow="client" purpose="post a job">
      <div className="space-y-6">
        <ProductPageHero
          title="Post a Job"
          description="Describe the work and set a budget. The payment is held on Stellar until you approve the finished work."
          actions={
            <Button asChild variant="outline" className="h-11 rounded-full px-6 font-semibold">
              <Link href="/dashboard">My Jobs</Link>
            </Button>
          }
        />

        <CreateJobForm
          onCreated={(createdJobId) => router.push(`/marketplace/jobs/${createdJobId}`)}
        />
      </div>
    </ModeGate>
  );
}
