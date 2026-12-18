"use client";

import { api } from "@repo/convex-client";
import { useQuery } from "convex/react";
import React from "react";

import { getServiceCategoryLabel } from "../lib/listing-fields";
import { ServiceDetailView } from "./service-detail-view";

export function ServiceDetailPage({ serviceId }: { readonly serviceId: string }) {
  const listing = useQuery(api.service_listings.getPublishedListing, { listingId: serviceId });

  if (listing === undefined) return <ServiceDetailView state={{ kind: "loading" }} />;
  if (listing === null) return <ServiceDetailView state={{ kind: "unavailable" }} />;

  return (
    <ServiceDetailView
      state={{
        kind: "ready",
        title: listing.title,
        categoryLabel: getServiceCategoryLabel(listing.category),
        description: listing.description,
        freelancer: listing.freelancer,
      }}
    />
  );
}
