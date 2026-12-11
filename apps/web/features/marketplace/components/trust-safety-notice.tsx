import { Notice } from "@repo/ui/components/highrable/core/notice";
import { cn } from "@repo/ui/lib/utils";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";

export type TTrustSafetyNoticeType =
  | "unfunded"
  | "off_platform"
  | "selected_unfunded"
  | "client_funding"
  | "verified_funded";

interface ITrustSafetyNoticeProps {
  readonly type: TTrustSafetyNoticeType;
  readonly compact?: boolean;
  readonly className?: string;
}

const NOTICE_COPY: Record<TTrustSafetyNoticeType, { message: string; tone: "amber" | "green" }> = {
  unfunded: {
    message:
      "This job is not funded yet. Apply if interested, but do not begin work until payment hold is funded.",
    tone: "amber",
  },
  off_platform: {
    message:
      "Stay protected: keep payment and work approval inside Highrable payment hold. Off-platform requests may bypass payment protection.",
    tone: "amber",
  },
  selected_unfunded: {
    message: "You were selected, but do not start yet. Wait until the client funds payment hold.",
    tone: "amber",
  },
  client_funding: {
    message: "Funding payment hold builds freelancer trust and helps prevent scam concerns.",
    tone: "amber",
  },
  verified_funded: {
    message: "Payment Secured: the money is set aside and held safely.",
    tone: "green",
  },
};

export function TrustSafetyNotice({ type, compact = false, className }: ITrustSafetyNoticeProps) {
  const notice = NOTICE_COPY[type];
  const Icon =
    notice.tone === "green" ? CheckCircle2 : type === "off_platform" ? ShieldCheck : AlertTriangle;

  return (
    <Notice
      tone={notice.tone === "green" ? "success" : "warning"}
      icon={Icon}
      className={cn(compact ? "px-3 py-2 text-caption" : null, className)}
      role={notice.tone === "green" ? "status" : "note"}
    >
      {notice.message}
    </Notice>
  );
}
