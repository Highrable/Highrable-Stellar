"use client";

import { Button } from "@repo/ui/components/ui/button";
import React from "react";

export default function ServiceDetailError({ reset }: { readonly reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg space-y-4 py-12">
      <h1 className="text-page-title text-ink">We couldn’t load this service.</h1>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
