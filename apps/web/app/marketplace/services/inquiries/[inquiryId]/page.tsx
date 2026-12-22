import { ServiceInquiryPage } from "@/features/services/components/service-inquiry-page";
import React from "react";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Private Discussion",
  description: "View a private service inquiry on Highrable.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ServiceInquiryRoute({
  params,
}: {
  readonly params: Promise<{ inquiryId: string }>;
}) {
  const { inquiryId } = await params;
  return <ServiceInquiryPage inquiryId={inquiryId} />;
}
