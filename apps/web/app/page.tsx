import { buildPageMetadata, getStaticSeoRoute } from "@/core/seo";
import { LandingPageV3 } from "@/features/landing-v3";

import type { Metadata } from "next";

const routeSeo = getStaticSeoRoute("root");

export const metadata: Metadata = buildPageMetadata(routeSeo);

export default function HomePage() {
  return <LandingPageV3 />;
}
