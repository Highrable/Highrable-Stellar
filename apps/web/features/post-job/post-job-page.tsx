"use client";

import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { ProductPageHero } from "@/features/common/components/layout/product-page-hero";
import { ModeGate } from "@/features/mode";
import { useRequireOnboarding } from "@/features/onboarding";
import { Button as AppButton } from "@repo/ui/components/ui/button";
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
      <div className="max-w-lg space-y-4 py-6">
        <div>
          <h1 className="hr-text-primary font-sans text-xl font-semibold">Post a Job</h1>
          <p className="hr-text-secondary mt-2 text-sm leading-relaxed">
            Connect your wallet to post a job and start finding talent on Highrable.
          </p>
        </div>
        <WalletConnectTrigger label="Connect Wallet to Post a Job" />
      </div>
    );
  }

  if (onboardingGuard.isCheckingOnboarding) {
    return <p className="font-sans text-sm text-muted-foreground">Checking onboarding…</p>;
  }

  return (
    <ModeGate allow="client" purpose="post a job">
      <div className="space-y-6">
        <ProductPageHero
          title="Post a job"
          description="Describe the work and set a budget. The payment is held on Stellar until you approve the finished work."
          actions={
            <AppButton asChild variant="ghost" className="h-9 px-3 text-sm">
              <Link href="/dashboard">My jobs</Link>
            </AppButton>
          }
        />

        <CreateJobForm
          onCreated={(createdJobId) => router.push(`/marketplace/jobs/${createdJobId}`)}
        />
      </div>
    </ModeGate>
  );
}
