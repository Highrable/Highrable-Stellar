"use client";

import { useOnboardingState } from "@/features/onboarding/hooks/use-onboarding-state";
import {
  buildOnboardingRedirectPath,
  isOnboardingExemptRoute,
} from "@/features/onboarding/lib/onboarding-routes";
import { Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

export function OnboardingRouteGuard({ children }: { readonly children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const onboardingState = useOnboardingState();
  const isExemptRoute = isOnboardingExemptRoute(pathname);
  const shouldBlockRoute =
    onboardingState.isConnected &&
    !isExemptRoute &&
    (onboardingState.isLoading || !onboardingState.isComplete);

  useEffect(() => {
    if (
      !onboardingState.isConnected ||
      onboardingState.isLoading ||
      onboardingState.isComplete ||
      isExemptRoute
    ) {
      return;
    }

    const search = typeof window === "undefined" ? "" : window.location.search.slice(1);
    router.replace(buildOnboardingRedirectPath(pathname, search));
  }, [
    isExemptRoute,
    onboardingState.isComplete,
    onboardingState.isConnected,
    onboardingState.isLoading,
    pathname,
    router,
  ]);

  if (shouldBlockRoute) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center gap-2 bg-canvas px-6 text-body-sm text-ink-2"
      >
        <Loader2
          className="size-4 animate-spin text-accent-text motion-reduce:animate-none"
          aria-hidden="true"
        />
        Checking onboarding...
      </div>
    );
  }

  return <>{children}</>;
}
