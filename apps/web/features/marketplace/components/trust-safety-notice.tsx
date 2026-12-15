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
      "This job isn't funded yet. You can apply, but don't start work until the payment hold is funded.",
    tone: "amber",
  },
  off_platform: {
    message:
      "Keep payment and work approval on Highrable. Deals made outside Highrable aren't protected by the payment hold.",
    tone: "amber",
  },
  selected_unfunded: {
    message: "You were chosen, but don't start yet. Wait until the client funds the payment hold.",
    tone: "amber",
  },
  client_funding: {
    message: "Funding the payment hold shows freelancers the money is real.",
    tone: "amber",
  },
  verified_funded: {
    message: "Payment Secured. The money is in the payment hold.",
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
