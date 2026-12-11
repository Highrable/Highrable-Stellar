import { ProductPageHero } from "@/features/common";
import { ModeGate } from "@/features/mode";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Button } from "@repo/ui/components/ui/button";
import { Search, UsersRound } from "lucide-react";
import Link from "next/link";
import React from "react";

const plannedSignals = [
  "A public history of jobs they finished",
  "Clear stats about their past work",
  "Shortlists and invitations to apply",
] as const;

/** Placeholder for the future talent discovery surface. */
export function TalentPage() {
  return (
    <ModeGate allow="client" purpose="look for freelancers to hire">
      <div className="max-w-3xl space-y-6">
        <ProductPageHero
          title="Find Freelancers"
          description="A searchable list of freelancers is not available yet. For now, the best way to hire is to post a job and review the people who apply."
          actions={
            <Button asChild className="h-10 rounded-full px-5 font-semibold">
              <Link href="/post-job">Post a Job</Link>
            </Button>
          }
        />

        <section className="space-y-5 rounded-hr-lg border border-line bg-surface p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <IconTile icon={UsersRound} tone="accent" />
            <div>
              <h2 className="text-card-title font-semibold text-ink">Talent Discovery Is Next</h2>
              <p className="mt-1 text-body-sm text-ink-2">
                We will publish people here once their work history can be grounded in real,
                payment-backed Highrable jobs.
              </p>
            </div>
          </div>
          <div className="space-y-2 rounded-hr-md border border-dashed border-line p-4">
            <h3 className="flex items-center gap-2 text-body-sm font-semibold text-ink">
              <Search className="h-4 w-4 text-ink-3" aria-hidden="true" />
              What Will Be Useful Here
            </h3>
            <p className="text-body-sm text-ink-2">
              Freelancer listings will be based on real jobs finished and paid on Highrable:
            </p>
            <ul className="list-disc space-y-1 pl-5 text-body-sm text-ink-2">
              {plannedSignals.map((signal) => (
                <li key={signal}>{signal}</li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </ModeGate>
  );
}
