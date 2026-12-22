"use client";

import { ServiceInquiryView } from "@/features/services/components/service-inquiry-view";
import React from "react";

export default function InquiryRouteError({ reset }: { readonly reset: () => void }) {
  return <ServiceInquiryView state={{ kind: "error", onRetry: reset }} />;
}
