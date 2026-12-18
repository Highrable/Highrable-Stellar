import { buildNoIndexMetadata } from "@/core/seo";
import { ServiceManagementPage } from "@/features/services";

import type { Metadata } from "next";

export const metadata: Metadata = buildNoIndexMetadata(
  "My Services",
  "Create, edit and manage the service listings you offer on Highrable.",
  "/dashboard/services",
);

export default function DashboardServicesRoutePage() {
  return <ServiceManagementPage />;
}
