import { buildPageMetadata, getStaticSeoRoute } from "@/core/seo";
import { ServiceDiscoveryPage } from "@/features/services";

import type { Metadata } from "next";

const routeSeo = getStaticSeoRoute("marketplaceServices");

export const metadata: Metadata = buildPageMetadata(routeSeo);

export default function MarketplaceServicesRoutePage() {
  return <ServiceDiscoveryPage />;
}
