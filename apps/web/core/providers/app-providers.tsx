"use client";

import { isHighrableDebuggerEnabled } from "@/core/debugger/highrable-debugger-visibility";
import { SocialSessionProvider } from "@/features/newsfeed/session";
import { OnboardingRouteGuard } from "@/features/onboarding/components/onboarding-route-guard";
import { getConvexClient } from "@repo/convex-client";
import UiProviders from "@repo/ui/ui-providers";
import { ConvexProvider } from "convex/react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { WalletProvider } from "./wallet-provider";

const HighrableDebugger = dynamic(() =>
  import("@/core/debugger/highrable-debugger").then((module) => module.HighrableDebugger),
);

/** Composes shared UI concerns with Highrable's wallet runtime. */
export function AppProviders({ children }: { children: React.ReactNode }) {
  const [convexClient] = useState(() => getConvexClient());

  return (
    <ConvexProvider client={convexClient}>
      <WalletProvider>
        <UiProviders>
          <SocialSessionProvider>
            <OnboardingRouteGuard>{children}</OnboardingRouteGuard>
          </SocialSessionProvider>
          {isHighrableDebuggerEnabled() ? <HighrableDebugger /> : null}
        </UiProviders>
      </WalletProvider>
    </ConvexProvider>
  );
}
