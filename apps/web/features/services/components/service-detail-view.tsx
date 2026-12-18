import { PageLoadingState } from "@/features/common/components/layout/page-loading-state";
import { ProfileAvatar } from "@/features/common/components/profile/profile-avatar";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { BriefcaseBusiness } from "lucide-react";
import React, { type ReactNode } from "react";

export type TServiceDetailState =
  | { readonly kind: "loading" }
  | { readonly kind: "unavailable" }
  | {
      readonly kind: "ready";
      readonly title: string;
      readonly categoryLabel: string;
      readonly description: string;
      readonly freelancer: {
        readonly displayName: string;
        readonly avatarUrl?: string;
      };
    };

interface IServiceDetailViewProps {
  readonly state: TServiceDetailState;
  readonly requestSlot?: ReactNode;
}

export function ServiceDetailView({ state, requestSlot }: IServiceDetailViewProps) {
  if (state.kind === "loading") return <PageLoadingState label="service" />;
  if (state.kind === "unavailable") {
    return (
      <EmptyState
        size="page"
        icon={BriefcaseBusiness}
        title="Service Unavailable"
        description="Check the link or browse other services."
      />
    );
  }

  const { title, categoryLabel, description, freelancer } = state;
  return (
    <article className="grid items-start gap-5 wrap-anywhere text-ink lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 rounded-hr-lg border border-line bg-surface p-5 sm:p-7">
        <span className="inline-block rounded-full bg-accent-soft px-3 py-1 text-body-sm font-medium">
          {categoryLabel}
        </span>
        <h1 className="mt-3 text-page-title">{title}</h1>
        <section className="mt-6 border-t border-line pt-5">
          <h2 className="text-card-title">About This Service</h2>
          <p className="mt-2 max-w-[70ch] text-body whitespace-pre-wrap text-ink-2">
            {description}
          </p>
        </section>
      </div>
      <div className="grid min-w-0 gap-5 rounded-hr-lg border border-line bg-surface p-5">
        <div className="flex items-center gap-3">
          <ProfileAvatar
            className="size-12 shrink-0"
            displayName={freelancer.displayName}
            avatarUrl={freelancer.avatarUrl}
            fallbackLabel="F"
          />
          <div className="min-w-0">
            <h2 className="text-body-sm text-ink-2">Freelancer</h2>
            <p className="text-card-title">{freelancer.displayName}</p>
          </div>
        </div>
        {requestSlot}
      </div>
    </article>
  );
}
