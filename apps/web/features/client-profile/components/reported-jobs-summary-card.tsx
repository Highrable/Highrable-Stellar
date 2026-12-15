import { Notice } from "@repo/ui/components/highrable/core/notice";
import React from "react";

import type { TReportedJobsSummary } from "@/features/client-profile/types";

export function ReportedJobsSummaryCard({ summary }: { readonly summary: TReportedJobsSummary }) {
  return (
    <Notice
      tone="warning"
      title={`${summary.reportedJobsCount} reported ${
        summary.reportedJobsCount === 1 ? "job" : "jobs"
      } · ${summary.totalReports} ${summary.totalReports === 1 ? "report" : "reports"} in total`}
    >
      <p>
        Some jobs posted by this wallet were reported by users. Reports are not final moderation
        decisions.
      </p>
    </Notice>
  );
}
