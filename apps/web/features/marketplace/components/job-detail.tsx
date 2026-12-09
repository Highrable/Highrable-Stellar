"use client";

import { formatAssetLabel } from "@/core/stellar/assets";
import { isNativeXlmEscrowAsset } from "@/core/stellar/payment-assets";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { AttachmentList } from "@/features/attachments/components";
import { ConversationThread } from "@/features/chat";
import { RouteCallout, SectionCard } from "@/features/common";
import { FormStepPanel, FormStepTabs } from "@/features/common/components/form/form-stepper";
import { PageLoadingState } from "@/features/common/components/layout/page-loading-state";
import { formatAmount } from "@/features/dashboard/lib/format";
import { DeadlineBadge } from "@/features/deadlines";
import { getMarketplaceStatusMeta } from "@/features/marketplace/lib/escrow-status";
import { getJobSafetyLabel, getJobSafetyStatus } from "@/features/marketplace/lib/job-safety";
import {
  getInitialMilestoneProjectStep,
  getMilestoneProjectProgress,
  getMilestoneProjectWorkflowSteps,
} from "@/features/marketplace/lib/milestone-project-workflow";
import {
  getInitialQuickJobWorkflowStep,
  getQuickJobWorkflowState,
} from "@/features/marketplace/lib/quick-job-workflow";
import { analyzeJobScamSignals } from "@/features/marketplace/lib/scam-signals";
import { isSameWallet, shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { ModeOnly } from "@/features/mode";
import { SocialSession, SocialSessionStatus } from "@/features/newsfeed/session";
import { WorkAgreementSetupPanel } from "@/features/work-agreements";
import { api } from "@repo/convex-client";
import { HighrableV2IconNotice } from "@repo/ui/components/highrable/v2-marketing";
import { useQuery } from "convex/react";
import Link from "next/link";
import React, { useState } from "react";

import type { TConvexId } from "@repo/convex-client";

import { ApplicationsList } from "./applications-list";
import { ApplyToJobForm } from "./apply-to-job-form";
import { ClientTrustCard } from "./client-trust-card";
import { EscrowActionPanel } from "./escrow-action-panel";
import { FreelancerSafetyChecklist } from "./freelancer-safety-checklist";
import { JobSafetyBadge } from "./job-safety-badge";
import { MilestoneCard } from "./milestone-card";
import { ReportJobButton } from "./report-job-button";
import { StatusBadge } from "./status-badge";

export function JobDetail({ jobId }: { jobId: string }) {
  const walletIdentity = useHighrableWalletIdentity();
  const normalizedJobId = jobId.trim();
  const hasJobId = normalizedJobId.length > 0;
  const convexJobId = normalizedJobId as TConvexId<"jobs">;

  const job = useQuery(api.jobs.getJob, hasJobId ? { jobId: convexJobId } : "skip");
  const applications = useQuery(
    api.applications.listApplicationsByJob,
    hasJobId ? { jobId: convexJobId } : "skip",
  );
  const hasAppliedToJob = useQuery(
    api.applications.hasAppliedToJob,
    hasJobId && walletIdentity.walletAddress
      ? { jobId: convexJobId, freelancerWallet: walletIdentity.walletAddress }
      : "skip",
  );
  const escrow = useQuery(api.escrows.getEscrowByJobId, hasJobId ? { jobId: convexJobId } : "skip");
  const agreementStatus = useQuery(
    api.work_agreements.getAgreementStatusForParent,
    hasJobId ? { jobId: convexJobId } : "skip",
  );
  const milestoneSummary = useQuery(
    api.milestones.getMilestoneProjectSummary,
    hasJobId ? { jobId: convexJobId } : "skip",
  );
  const attachments = useQuery(
    api.attachments.listByParent,
    hasJobId
      ? {
          parentType: "job",
          parentId: convexJobId,
          ...(walletIdentity.walletAddress ? { viewerWallet: walletIdentity.walletAddress } : {}),
        }
      : "skip",
  );

  // Strictly typed reputation data retrieval.
  const verifiedReviewData = useQuery(
    api.reputation_records.queries.getVerifiedReviewForJob,
    hasJobId ? { jobId: convexJobId } : "skip",
  );

  const [workflowSelection, setWorkflowSelection] = useState<{
    jobId: string;
    stepIndex: number;
  } | null>(null);
  const quickJobWorkflow =
    job && job.jobType !== "milestone_project"
      ? getQuickJobWorkflowState({
          jobStatus: job.status,
          jobSubmittedAt: job.submittedAt,
          jobCompletedAt: job.completedAt,
          jobApprovedAt: job.approvedAt,
          selectedFreelancerWallet: job.selectedFreelancerWallet,
          escrowFreelancerWallet: escrow?.freelancerWallet,
          escrowStatus: escrow?.status ?? null,
          agreementStatus: agreementStatus?.status,
          isEscrowLoading: escrow === undefined,
          isAgreementLoading: agreementStatus === undefined,
        })
      : null;
  const isWorkflowStateReady = Boolean(
    quickJobWorkflow &&
    (quickJobWorkflow.isWorkAvailable || (escrow !== undefined && agreementStatus !== undefined)),
  );
  const initialWorkflowStep =
    quickJobWorkflow && isWorkflowStateReady ? getInitialQuickJobWorkflowStep(quickJobWorkflow) : 0;
  const requestedWorkflowStep =
    workflowSelection?.jobId === normalizedJobId
      ? workflowSelection.stepIndex
      : initialWorkflowStep;
  const activeWorkflowStep =
    quickJobWorkflow &&
    ((requestedWorkflowStep === 1 && !quickJobWorkflow.isAgreementAvailable) ||
      (requestedWorkflowStep === 2 && !quickJobWorkflow.isWorkAvailable))
      ? initialWorkflowStep
      : requestedWorkflowStep;
  const selectWorkflowStep = (stepIndex: number) => {
    setWorkflowSelection({ jobId: normalizedJobId, stepIndex });
  };
  // Project steps are remembered by id so the agreement step appearing later does not shift
  // the viewer onto a different milestone.
  const [projectStepSelection, setProjectStepSelection] = useState<{
    jobId: string;
    stepId: string;
  } | null>(null);

  if (!hasJobId) {
    return <p className="text-sm text-muted-foreground">Job not found.</p>;
  }

  if (job === undefined) {
    return <PageLoadingState label="job" />;
  }

  if (job === null) {
    return <p className="text-sm text-muted-foreground">Job not found.</p>;
  }

  const safeApplications = applications ?? [];
  const mergedEscrow = verifiedReviewData?.escrow ?? escrow ?? null;
  const safetyStatus = getJobSafetyStatus({ job, escrow: mergedEscrow });
  const jobType = job.jobType ?? "micro_gig";
  const isMilestoneProject = jobType === "milestone_project";
  const projectSummary = milestoneSummary;
  const isConnectedClient = isSameWallet(walletIdentity.walletAddress, job.clientWallet);
  const isAssignedMilestoneConnectedFreelancer =
    isMilestoneProject &&
    Boolean(
      projectSummary?.milestones.some((milestone) =>
        isSameWallet(walletIdentity.walletAddress, milestone.assignedFreelancerWallet),
      ),
    );
  const isSelectedConnectedFreelancer = isSameWallet(
    walletIdentity.walletAddress,
    job.selectedFreelancerWallet,
  );
  const canViewAgreementPanel =
    isConnectedClient || isSelectedConnectedFreelancer || isAssignedMilestoneConnectedFreelancer;
  const scamAnalysis = analyzeJobScamSignals({
    title: job.title,
    description: job.description,
  });
  const isNativeXlmJob = isNativeXlmEscrowAsset(job.asset);
  const marketplaceStatus = mergedEscrow?.status ?? job.status;
  const shouldShowMarketplaceStatusBadge =
    getJobSafetyLabel(safetyStatus.status) !== getMarketplaceStatusMeta(marketplaceStatus).label;
  const canShowWorkChat = Boolean(job.selectedFreelancerWallet || mergedEscrow?.freelancerWallet);
  const chatParent = mergedEscrow?.freelancerWallet
    ? ({
        parentType: "escrow" as const,
        parentId: mergedEscrow._id,
        title: `${job.title} escrow chat`,
      } as const)
    : ({
        parentType: "job" as const,
        parentId: convexJobId,
        title: `${job.title} work chat`,
      } as const);

  const isUnfundedForSelectedFreelancer =
    safetyStatus.status === "unfunded" && isSelectedConnectedFreelancer;
  const workflowSteps = quickJobWorkflow
    ? ([
        {
          id: "hiring",
          title: "Hiring & Payment",
          hint: "Review applications, choose a freelancer, and set up the payment hold.",
          isComplete: quickJobWorkflow.isHiringComplete,
        },
        {
          id: "agreement",
          title: "Agreement",
          hint: "Prepare, review, and accept the work agreement.",
          disabled: !quickJobWorkflow.isAgreementAvailable,
          disabledReason: quickJobWorkflow.agreementDisabledReason ?? undefined,
          isComplete: quickJobWorkflow.isAgreementComplete,
        },
        {
          id: "work",
          title: "Work",
          hint: "Submit work, review delivery, and release payment.",
          disabled: !quickJobWorkflow.isWorkAvailable,
          disabledReason: quickJobWorkflow.workDisabledReason ?? undefined,
          isComplete: quickJobWorkflow.isWorkComplete,
        },
      ] as const)
    : [];

  const projectMilestones = projectSummary?.milestones ?? [];
  const projectSteps = isMilestoneProject
    ? getMilestoneProjectWorkflowSteps({
        milestones: projectMilestones.map((milestone, index) => ({
          id: milestone._id,
          order: milestone.order,
          title: milestone.title,
          status: milestone.status,
          gateStatus: projectSummary?.applicationGates[index]?.status,
          gateMessage: projectSummary?.applicationGates[index]?.message,
        })),
        showAgreementStep: canViewAgreementPanel,
        agreementStatus: agreementStatus?.status,
      })
    : [];
  const selectedProjectStepIndex =
    projectStepSelection?.jobId === normalizedJobId
      ? projectSteps.findIndex((step) => step.id === projectStepSelection.stepId)
      : -1;
  const activeProjectStep =
    selectedProjectStepIndex >= 0
      ? selectedProjectStepIndex
      : getInitialMilestoneProjectStep(projectSteps);
  const paidMilestoneCount = projectSummary?.milestoneCountsByStatus.released ?? 0;
  const totalMilestoneCount = projectSummary?.milestones.length ?? job.milestoneCount ?? 0;
  const selectProjectStep = (stepIndex: number) => {
    const step = projectSteps[stepIndex];
    if (step) setProjectStepSelection({ jobId: normalizedJobId, stepId: step.id });
  };

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <Link
          href="/marketplace"
          className="hr-text-muted inline-flex text-sm hover:text-foreground hover:underline"
        >
          ← All jobs
        </Link>
        <div className="min-w-0 space-y-2">
          <h1 className="hr-text-primary font-sans text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
            {job.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <JobSafetyBadge status={safetyStatus.status} />
            {shouldShowMarketplaceStatusBadge ? <StatusBadge label={marketplaceStatus} /> : null}
            <span className="hr-text-secondary text-xs">
              {isMilestoneProject ? "Milestone project" : "Quick job"}
            </span>
            <HighrableV2IconNotice
              label="Off-platform safety notice"
              tone="warning"
              message="Keep communication and payment on Highrable. Off-platform work is harder to prove and protect."
            />
          </div>
        </div>
      </header>

      {isUnfundedForSelectedFreelancer ? (
        <RouteCallout tone="warning">
          You were selected, but the payment is not on hold yet. Wait for the client to fund it
          before starting work.
        </RouteCallout>
      ) : null}

      {scamAnalysis.riskLevel !== "low" ? (
        <RouteCallout tone="warning">
          <p className="font-medium">This job asks for things that are common in scams.</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {scamAnalysis.signals.map((signal) => (
              <li key={signal.type}>{signal.message}</li>
            ))}
          </ul>
        </RouteCallout>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <SectionCard title="Description">
            <div className="space-y-6">
              <p className="hr-text-secondary max-w-3xl font-sans text-sm leading-relaxed whitespace-pre-line">
                {job.description}
              </p>

              {attachments === undefined || attachments.length > 0 ? (
                <section aria-labelledby="job-files-title" className="space-y-2">
                  <h3 id="job-files-title" className="hr-text-primary text-sm font-semibold">
                    Reference files
                    {attachments ? (
                      <span className="hr-text-muted ml-2 text-sm font-normal">
                        {attachments.length}
                      </span>
                    ) : null}
                  </h3>
                  {attachments === undefined ? (
                    <p className="text-sm text-muted-foreground">Loading files…</p>
                  ) : (
                    <AttachmentList attachments={attachments} readOnly />
                  )}
                </section>
              ) : null}
            </div>
          </SectionCard>

          {!isMilestoneProject && quickJobWorkflow ? (
            <SectionCard
              title="Job workflow"
              description="Move through each step in order. Later steps open when the earlier ones are done."
            >
              <div className="space-y-6">
                <FormStepTabs
                  steps={workflowSteps}
                  activeIndex={activeWorkflowStep}
                  onSelect={selectWorkflowStep}
                  idPrefix="quick-job-workflow"
                  ariaLabel="Job workflow steps"
                  progressLabel="Job workflow progress"
                />
                {!quickJobWorkflow.isAgreementAvailable ? (
                  <p
                    className="rounded-2xl border border-dashed p-3 text-sm text-muted-foreground"
                    role="status"
                  >
                    {quickJobWorkflow.agreementDisabledReason}
                  </p>
                ) : !quickJobWorkflow.isWorkAvailable ? (
                  <p
                    className="rounded-2xl border border-dashed p-3 text-sm text-muted-foreground"
                    role="status"
                  >
                    {quickJobWorkflow.workDisabledReason}
                  </p>
                ) : null}

                <FormStepPanel
                  stepId="hiring"
                  isActive={activeWorkflowStep === 0}
                  idPrefix="quick-job-workflow"
                >
                  <ModeOnly mode="freelancer">
                    <ApplyToJobForm
                      job={job}
                      hasApplied={hasAppliedToJob ?? false}
                      isCheckingApplicationStatus={
                        !!walletIdentity.walletAddress && hasAppliedToJob === undefined
                      }
                      onApplied={() => {}}
                    />
                  </ModeOnly>
                  <EscrowActionPanel
                    job={job}
                    escrow={escrow}
                    applications={safeApplications}
                    workflowStep="hiring"
                  />
                  <ModeOnly mode="client">
                    <ApplicationsList
                      job={job}
                      escrow={mergedEscrow}
                      applications={applications}
                      isLoading={applications === undefined}
                      onSelected={() => {}}
                    />
                  </ModeOnly>
                </FormStepPanel>

                <FormStepPanel
                  stepId="agreement"
                  isActive={activeWorkflowStep === 1}
                  idPrefix="quick-job-workflow"
                >
                  {canViewAgreementPanel ? (
                    <WorkAgreementSetupPanel
                      jobId={convexJobId}
                      viewerRole={isConnectedClient ? "client" : "freelancer"}
                      {...(mergedEscrow?._id ? { escrowId: mergedEscrow._id } : {})}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Agreement details are visible to the client and selected freelancer.
                    </p>
                  )}
                </FormStepPanel>

                <FormStepPanel
                  stepId="work"
                  isActive={activeWorkflowStep === 2}
                  idPrefix="quick-job-workflow"
                >
                  <EscrowActionPanel
                    job={job}
                    escrow={escrow}
                    applications={safeApplications}
                    workflowStep="work"
                  />
                </FormStepPanel>
              </div>
            </SectionCard>
          ) : null}

          {isMilestoneProject ? (
            <SectionCard
              title="Project workflow"
              description="Each milestone is funded, delivered, and paid on its own. Pick a step to see what to do next."
              action={
                <span className="hr-text-secondary hr-num text-sm">
                  {paidMilestoneCount} of {totalMilestoneCount} paid
                </span>
              }
            >
              <div className="space-y-6">
                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ["Open", projectSummary?.milestoneCountsByStatus.open ?? 0],
                      ["Funded", projectSummary?.milestoneCountsByStatus.funded ?? 0],
                      ["Paid", paidMilestoneCount],
                      ["Disputed", projectSummary?.milestoneCountsByStatus.disputed ?? 0],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="rounded-2xl bg-muted/60 px-3 py-2">
                      <dt className="hr-text-secondary text-xs">{label}</dt>
                      <dd className="hr-text-primary hr-num text-base font-semibold">{value}</dd>
                    </div>
                  ))}
                </dl>

                {projectSummary === undefined ? (
                  <p className="text-sm text-muted-foreground" role="status">
                    Loading milestones…
                  </p>
                ) : null}
                {projectSummary?.milestones.length === 0 ? (
                  <p className="text-sm text-muted-foreground">This project has no milestones.</p>
                ) : null}

                {projectSteps.length > 0 ? (
                  <>
                    <FormStepTabs
                      steps={projectSteps}
                      activeIndex={activeProjectStep}
                      onSelect={selectProjectStep}
                      idPrefix="project-workflow"
                      ariaLabel="Project workflow steps"
                      progressValue={getMilestoneProjectProgress(projectSteps)}
                      progressLabel="Milestones paid"
                      progressText={`${paidMilestoneCount} of ${totalMilestoneCount} milestones paid`}
                      scrollable={projectSteps.length > 4}
                    />

                    {projectSteps.map((step, stepIndex) => {
                      const isActive = stepIndex === activeProjectStep;

                      if (step.kind === "agreement") {
                        return (
                          <FormStepPanel
                            key={step.id}
                            stepId={step.id}
                            isActive={isActive}
                            idPrefix="project-workflow"
                          >
                            <WorkAgreementSetupPanel
                              jobId={convexJobId}
                              viewerRole={isConnectedClient ? "client" : "freelancer"}
                              {...(mergedEscrow?._id ? { escrowId: mergedEscrow._id } : {})}
                            />
                          </FormStepPanel>
                        );
                      }

                      const milestone =
                        step.milestoneIndex !== undefined
                          ? projectMilestones[step.milestoneIndex]
                          : undefined;
                      const applicationGate =
                        step.milestoneIndex !== undefined
                          ? projectSummary?.applicationGates[step.milestoneIndex]
                          : undefined;
                      if (!milestone || !applicationGate) return null;

                      return (
                        <FormStepPanel
                          key={step.id}
                          stepId={step.id}
                          isActive={isActive}
                          idPrefix="project-workflow"
                        >
                          <MilestoneCard
                            job={job}
                            milestone={milestone}
                            applicationGate={applicationGate}
                          />
                        </FormStepPanel>
                      );
                    })}
                  </>
                ) : null}
              </div>
            </SectionCard>
          ) : null}

          {!isMilestoneProject && canShowWorkChat ? (
            <SocialSession>
              <SocialSessionStatus />
              <ConversationThread
                parentType={chatParent.parentType}
                parentId={chatParent.parentId}
                title={chatParent.title}
              />
            </SocialSession>
          ) : null}
        </div>

        <aside className="space-y-6">
          <section aria-labelledby="job-terms-title" className="hr-card-surface space-y-4 p-5">
            <h2 id="job-terms-title" className="sr-only">
              Terms
            </h2>
            <div>
              <p className="hr-text-secondary text-xs">
                {isMilestoneProject ? "Total budget" : "Budget"}
              </p>
              <p className="hr-text-primary hr-num mt-0.5 flex items-center gap-1.5 text-xl font-semibold">
                {formatAmount(job.totalBudget ?? job.budget)} {formatAssetLabel(job.asset)}
                {isNativeXlmJob ? (
                  <HighrableV2IconNotice
                    label="XLM volatility warning"
                    tone="warning"
                    message="XLM payment hold is volatile. Final fiat value may change."
                  />
                ) : null}
              </p>
            </div>

            {!isMilestoneProject ? (
              <DeadlineBadge
                deadlineAt={job.deadlineAt}
                submittedAt={job.submittedAt}
                completedAt={job.completedAt}
                approvedAt={job.approvedAt}
                escrowStatus={mergedEscrow?.status}
                workStatus={job.status}
              />
            ) : null}

            <dl className="divide-y border-y text-sm">
              <div className="flex justify-between gap-4 py-2">
                <dt className="hr-text-secondary">Client</dt>
                <dd>
                  <Link
                    href={`/clients/${encodeURIComponent(job.clientWallet)}`}
                    className="hr-text-primary font-mono text-xs hover:underline"
                  >
                    {shortenWalletAddress(job.clientWallet)}
                  </Link>
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="hr-text-secondary">Freelancer</dt>
                <dd className="hr-text-primary font-mono text-xs">
                  {job.selectedFreelancerWallet ? (
                    <Link
                      href={`/freelancers/${encodeURIComponent(job.selectedFreelancerWallet)}`}
                      className="hover:underline"
                    >
                      {shortenWalletAddress(job.selectedFreelancerWallet)}
                    </Link>
                  ) : (
                    <span className="hr-text-muted font-sans">
                      {isMilestoneProject ? "Chosen per milestone" : "Not chosen yet"}
                    </span>
                  )}
                </dd>
              </div>
              <div className="space-y-0.5 py-2">
                <dt className="hr-text-secondary">Job receipt ID</dt>
                <dd className="hr-text-primary font-mono text-xs break-all">{job.jobHash}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {mergedEscrow ? (
                <Link
                  href={`/proof/${encodeURIComponent(mergedEscrow.escrowId)}`}
                  className="hr-mode-text hover:underline"
                >
                  Payment proof
                </Link>
              ) : null}
              <ReportJobButton jobId={convexJobId} />
            </div>
          </section>

          <section aria-labelledby="job-client-title" className="hr-card-surface space-y-3 p-5">
            <h2 id="job-client-title" className="hr-text-primary text-sm font-semibold">
              About the client
            </h2>
            <ClientTrustCard clientWallet={job.clientWallet} compact />
          </section>

          {!isMilestoneProject ? (
            <section className="hr-card-surface p-5">
              <FreelancerSafetyChecklist
                job={job}
                escrow={mergedEscrow}
                connectedWallet={walletIdentity.walletAddress}
              />
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
