import { ServiceDetailPage } from "@/features/services/components/service-detail-page";
import React from "react";

export const metadata = { title: "Service Details" };

export default async function ServiceDetailRoute({
  params,
}: {
  readonly params: Promise<{ serviceId: string }>;
}) {
  const { serviceId } = await params;
  return <ServiceDetailPage serviceId={serviceId} />;
}
