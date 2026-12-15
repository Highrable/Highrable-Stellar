import { buildPageMetadata, getStaticSeoRoute } from "@/core/seo";
import { LandingPageV3 } from "@/features/landing-v3";

import type { Metadata } from "next";

const routeSeo = getStaticSeoRoute("home");

export const metadata: Metadata = buildPageMetadata(routeSeo);

export default function HomeLandingPage() {
  return <LandingPageV3 />;
}
