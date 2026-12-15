import { cn } from "@repo/ui/lib/utils";
import {
  ArrowUpRight,
  Check,
  FileCheck2,
  MessageCircle,
  Repeat2,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Star,
} from "lucide-react";
import React, { memo } from "react";

import type { TPhoneScreenId } from "../types/landing-v3.types";
import type { ReactNode } from "react";

/*
 * Recreations of real Highrable screens, scaled for a phone. Labels and states come from the app:
 * status text from features/marketplace/lib/escrow-status.ts, job-detail tabs from job-detail.tsx,
 * the release sheet from release-payment-dialog.tsx, wallet rows from passkey-smart-account-card.tsx
 * and wallet-transfer-activity.tsx, reactions from newsfeed/reaction-picker.tsx, and profile stats
 * from profile/components/freelancer-reputation-section.tsx. Names and amounts are sample data.
 */

type TTone = "success" | "warning" | "neutral";

const TONE_CLASSES: Record<TTone, string> = {
  success: "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]",
  warning: "border-[#fde68a] bg-[#fffbeb] text-[#92400e]",
  neutral: "border-[#e4e4e7] bg-[#f4f4f5] text-[#3f3f46]",
};

function Status({ tone, children }: { tone: TTone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-full border px-2 py-[3px] text-[9.5px] leading-none font-semibold whitespace-nowrap",
        TONE_CLASSES[tone],
      )}
    >
      {children}
    </span>
  );
}

function AppBar({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-[#e4e4e7] bg-[#fff] px-4 pt-10 pb-2.5">
      <img src="/logo/highrable-icon.jpg" alt="" className="size-6 rounded-md" />
      <p className="text-[13px] font-bold tracking-tight">{title}</p>
    </div>
  );
}

function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full bg-[#ffe2c7] text-[10px] font-bold text-[#8f3900]",
        className,
      )}
    >
      {initials}
    </span>
  );
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-[#e4e4e7] bg-[#fff] p-3", className)}>
      {children}
    </div>
  );
}

function PrimaryButton({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[linear-gradient(to_right,#ff8703,#fe6002)] text-[11px] font-semibold text-[#fff]">
      {children}
    </div>
  );
}

function MarketplaceScreen() {
  const jobs = [
    {
      title: "Logo refresh for a family bakery",
      description: "New logo and menu header. Two revisions included.",
      status: <Status tone="success">Verified Funded</Status>,
      meta: "4 days left",
      budget: "150 USDC",
      label: "Budget",
    },
    {
      title: "Translate onboarding emails to Spanish",
      description: "Six short emails. Friendly tone, Latin American Spanish.",
      status: <Status tone="neutral">Unfunded</Status>,
      meta: "9 days left",
      budget: "80 USDC",
      label: "Budget",
    },
    {
      title: "Mobile app UI for a delivery startup",
      description: "Three milestones: wireframes, visual design, handoff.",
      status: <Status tone="neutral">Unfunded</Status>,
      meta: "Milestone project",
      budget: "900 USDC",
      label: "Total budget",
    },
  ];

  return (
    <div className="flex h-full flex-col">
      <AppBar title="Find work" />
      <div className="space-y-2.5 p-3">
        <div className="flex h-8 items-center gap-2 rounded-xl border border-[#e4e4e7] bg-[#fff] px-3 text-[10px] text-[#a1a1aa]">
          <Search className="size-3.5 shrink-0" />
          <span className="truncate">Search title, description, currency…</span>
        </div>
        {jobs.map((job) => (
          <Card key={job.title} className="space-y-1.5 rounded-[1.1rem]">
            <p className="text-[12px] leading-snug font-bold tracking-tight">{job.title}</p>
            <p className="line-clamp-1 text-[10px] text-[#71717a]">{job.description}</p>
            <div className="flex items-center gap-2">
              {job.status}
              <span className="text-[9.5px] text-[#71717a]">{job.meta}</span>
            </div>
            <div className="flex items-end justify-between pt-0.5">
              <div>
                <p className="text-[13px] font-bold">{job.budget}</p>
                <p className="text-[9px] text-[#a1a1aa]">{job.label}</p>
              </div>
              <span className="rounded-lg bg-[linear-gradient(to_right,#ff8703,#fe6002)] px-3 py-1.5 text-[10px] font-semibold text-[#fff]">
                Apply
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function JobHeader({ tone, status }: { tone: TTone; status: string }) {
  return (
    <div className="space-y-1.5 bg-[#fff] px-4 pt-3 pb-3">
      <p className="text-[15px] leading-tight font-bold tracking-tight">
        Logo refresh for a family bakery
      </p>
      <div className="flex items-center gap-2">
        <Status tone={tone}>{status}</Status>
        <span className="text-[10px] text-[#71717a]">Quick job</span>
      </div>
    </div>
  );
}

function FundedScreen() {
  return (
    <div className="flex h-full flex-col">
      <AppBar title="Job details" />
      <JobHeader tone="success" status="Verified Funded" />
      <div className="flex gap-1 border-b border-[#e4e4e7] bg-[#fff] px-3">
        {["Hiring & Payment", "Agreement", "Work"].map((tab, index) => (
          <span
            key={tab}
            className={cn(
              "border-b-2 px-2 pb-2 text-[10px] font-semibold whitespace-nowrap",
              index === 0 ? "border-[#ff8c42] text-[#b94a00]" : "border-transparent text-[#71717a]",
            )}
          >
            {tab}
          </span>
        ))}
      </div>
      <div className="space-y-2.5 p-3">
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold text-[#71717a]">Payment hold</p>
            <ShieldCheck className="size-4 text-[#059669]" />
          </div>
          <p className="text-[20px] leading-none font-bold">150 USDC</p>
          <Status tone="success">Verified Funded</Status>
          <p className="text-[10px] leading-relaxed text-[#52525b]">
            Funds are locked in Stellar escrow. Freelancer can begin work.
          </p>
        </Card>
        <Card className="flex items-center gap-2.5">
          <FileCheck2 className="size-4 shrink-0 text-[#b94a00]" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold">Work agreement</p>
            <p className="text-[9.5px] text-[#71717a]">Version 1</p>
          </div>
          <Status tone="success">Accepted</Status>
        </Card>
        <Card className="space-y-2">
          <p className="text-[11px] font-semibold">Submit work</p>
          <div className="h-12 rounded-xl border border-dashed border-[#d4d4d8] bg-[#f8f8f9]" />
          <PrimaryButton>Submit Work</PrimaryButton>
        </Card>
      </div>
    </div>
  );
}

function ReleaseScreen() {
  const rows = [
    ["Job", "Logo refresh for a family bakery"],
    ["Freelancer", "GDQX…7KLM"],
    ["Amount", "150"],
    ["Asset", "USDC"],
  ];

  return (
    <div className="relative flex h-full flex-col">
      <AppBar title="Job details" />
      <JobHeader tone="warning" status="Work Submitted" />
      <div className="space-y-2.5 p-3">
        <Card className="space-y-1">
          <p className="text-[11px] font-semibold">Work Submitted</p>
          <p className="text-[10px] text-[#71717a]">
            Freelancer submitted work. Client review is pending.
          </p>
        </Card>
      </div>
      <div className="absolute inset-0 bg-[#000]/35" />
      <div className="absolute inset-x-0 bottom-0 space-y-3 rounded-t-[1.6rem] bg-[#fff] px-4 pt-3 pb-6">
        <div className="mx-auto h-1 w-10 rounded-full bg-[#d4d4d8]" />
        <p className="text-[15px] font-bold">Confirm Payment Release</p>
        <p className="text-[10px] leading-relaxed text-[#71717a]">
          Releasing payment is irreversible. Confirm job outcome and review details before sending
          funds.
        </p>
        <div className="space-y-1.5 rounded-xl border border-[#e4e4e7] bg-[#f8f8f9] p-3">
          {rows.map(([label, value]) => (
            <p key={label} className="text-[10px] text-[#52525b]">
              <span className="font-medium text-[#18181b]">{label}:</span> {value}
            </p>
          ))}
        </div>
        <PrimaryButton>
          <Check className="size-3.5" />
          Approve and Release
        </PrimaryButton>
      </div>
    </div>
  );
}

function WalletScreen() {
  const transfers = [
    { amount: "25 USDC", to: "GBTE…Q4RZ", when: "Today" },
    { amount: "40 USDC", to: "GCNA…8PLW", when: "Dec 2" },
  ];

  return (
    <div className="flex h-full flex-col">
      <AppBar title="Wallet" />
      <div className="space-y-2.5 p-3">
        <div>
          <p className="text-[14px] font-bold">Passkey Smart Account</p>
          <span className="mt-1 inline-flex rounded-md border border-[#e4e4e7] px-2 py-0.5 text-[9px] font-semibold">
            Smart Account
          </span>
        </div>
        <div className="overflow-hidden rounded-xl border border-[#e4e4e7] bg-[#f4f4f5]/60">
          <div className="border-b border-[#e4e4e7] px-3 py-2.5">
            <p className="text-[9px] font-semibold text-[#71717a]">Account Address</p>
            <p className="mt-1 truncate text-[10px] font-medium">CB7Q…H2XA</p>
          </div>
          <div className="grid grid-cols-2 divide-x divide-[#e4e4e7]">
            <div className="p-3">
              <p className="text-[9px] font-semibold text-[#71717a]">USDC balance</p>
              <p className="mt-1.5 text-[17px] leading-none font-bold">310.00</p>
            </div>
            <div className="p-3">
              <p className="text-[9px] font-semibold text-[#71717a]">XLM Balance</p>
              <p className="mt-1.5 text-[17px] leading-none font-bold">12.5</p>
            </div>
          </div>
        </div>
        <PrimaryButton>
          <Send className="size-3.5" />
          Send
        </PrimaryButton>
        <div className="overflow-hidden rounded-xl border border-[#e4e4e7] bg-[#f4f4f5]/60">
          <div className="border-b border-[#e4e4e7] px-3 py-2">
            <p className="text-[10px] font-semibold text-[#52525b]">Recent Transfers</p>
            <p className="text-[9px] text-[#71717a]">Passkey wallet transfer activity</p>
          </div>
          {transfers.map((transfer) => (
            <div
              key={transfer.to}
              className="flex items-center justify-between border-b border-[#e4e4e7] px-3 py-2 last:border-b-0"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-[#ff6b6b]" />
                  <p className="text-[10px] font-semibold">{transfer.amount}</p>
                  <span className="rounded-md bg-[#18181b] px-1.5 py-px text-[8.5px] font-semibold text-[#fff]">
                    success
                  </span>
                </div>
                <p className="mt-0.5 text-[9px] text-[#71717a]">To {transfer.to} / wallet</p>
              </div>
              <div className="flex items-center gap-1 text-[9px] text-[#a1a1aa]">
                {transfer.when}
                <ArrowUpRight className="size-3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const SPARK_PEOPLE = [
  { initials: "AR", name: "Ana" },
  { initials: "KM", name: "Kofi" },
  { initials: "LP", name: "Lucía" },
  { initials: "RS", name: "Ravi" },
];

function FeedScreen() {
  return (
    <div className="flex h-full flex-col">
      <AppBar title="Newsfeed" />
      <div className="flex gap-3 border-b border-[#e4e4e7] bg-[#fff] px-3 py-2.5">
        {SPARK_PEOPLE.map((person) => (
          <div key={person.name} className="flex flex-col items-center gap-1">
            <span className="rounded-full bg-[linear-gradient(135deg,#ff8c42,#ff6b6b)] p-[2px]">
              <Avatar initials={person.initials} className="size-9 border-2 border-[#fff]" />
            </span>
            <span className="text-[9px] text-[#71717a]">{person.name}</span>
          </div>
        ))}
      </div>
      <div className="p-3">
        <div className="overflow-hidden rounded-2xl border border-[#e4e4e7] bg-[#fff]">
          <div className="flex items-start gap-2.5 px-3 pt-3">
            <Avatar initials="AR" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold">Ana Reyes</p>
              <p className="text-[9px] text-[#71717a]">@anareyes · Brand designer</p>
            </div>
          </div>
          <p className="px-3 pt-2 text-[11px] leading-relaxed">
            Just wrapped the bakery logo project. The new menu header turned out so cute! Thanks for
            the kind words, Kofi.
          </p>
          <div className="mx-3 mt-2.5 grid h-24 place-items-center rounded-xl bg-[linear-gradient(135deg,#fff1e5,#ffe2c7)]">
            <img src="/logo/highrable-icon.jpg" alt="" className="size-10 rounded-xl opacity-90" />
          </div>
          <div className="flex items-center gap-1.5 px-3 pt-2.5 text-[9.5px] text-[#71717a]">
            <span className="flex -space-x-1">
              {["kudos", "adore", "amazing"].map((name) => (
                <img
                  key={name}
                  src={`/newsfeed/reactions/${name}.png`}
                  alt=""
                  className="size-4 rounded-full ring-2 ring-[#fff]"
                />
              ))}
            </span>
            24 reactions · 6 comments
          </div>
          <div className="mt-2 flex justify-around border-t border-[#f4f4f5] py-2 text-[9.5px] font-medium text-[#52525b]">
            <span className="flex items-center gap-1">
              <img src="/newsfeed/reactions/kudos.png" alt="" className="size-3.5" />
              Kudos
            </span>
            <span className="flex items-center gap-1">
              <MessageCircle className="size-3.5" />
              Comment
            </span>
            <span className="flex items-center gap-1">
              <Repeat2 className="size-3.5" />
              Repost
            </span>
            <span className="flex items-center gap-1">
              <Share2 className="size-3.5" />
              Share
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProfileScreen() {
  const stats = [
    { label: "Completed", value: "9", helper: "Paid jobs and milestones" },
    { label: "Quick jobs", value: "8", helper: "Completed and paid" },
  ];

  return (
    <div className="flex h-full flex-col">
      <AppBar title="Profile" />
      <div className="relative h-20 bg-[linear-gradient(to_right,#ff8703,#fe6002)]">
        <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-[#a7f3d0] bg-[#ecfdf5] px-2 py-0.5 text-[9px] font-semibold text-[#065f46]">
          <ShieldCheck className="size-3 text-[#059669]" />
          Payments verified
        </span>
      </div>
      <div className="relative z-10 -mt-7 space-y-2.5 px-3">
        <div className="flex items-end gap-2.5">
          <Avatar
            initials="AR"
            className="size-14 rounded-2xl border-4 border-[#fafafa] text-[14px]"
          />
          <div className="pb-0.5">
            <span className="inline-flex rounded-full border border-[#f4c7a5] bg-[#fff1e5] px-2 py-px text-[9px] font-semibold text-[#b94a00]">
              Freelancer
            </span>
            <p className="mt-0.5 text-[14px] font-bold">Ana Reyes</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {["Logo design", "Branding", "Illustration"].map((skill) => (
            <span
              key={skill}
              className="rounded-full border border-[#f4c7a5] bg-[#fff1e5] px-2 py-0.5 text-[9px] font-medium text-[#1a1a1a]"
            >
              {skill}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {stats.map((stat) => (
            <Card key={stat.label} className="space-y-0.5 rounded-xl p-2">
              <p className="text-[8.5px] font-semibold text-[#71717a]">{stat.label}</p>
              <p className="text-[15px] leading-tight font-bold">{stat.value}</p>
              <p className="text-[7.5px] leading-tight text-[#a1a1aa]">{stat.helper}</p>
            </Card>
          ))}
          <Card className="space-y-0.5 rounded-xl p-2">
            <p className="text-[8.5px] font-semibold text-[#71717a]">Average rating</p>
            <p className="flex items-center gap-0.5 text-[15px] leading-tight font-bold">
              4.9 <Star className="size-3 fill-[#fbbf24] text-[#fbbf24]" />
            </p>
          </Card>
        </div>
        <p className="pt-1 text-[11px] font-bold">Work history</p>
        {[
          { title: "Logo refresh for a family bakery", client: "GA4M…T2CX" },
          { title: "Event poster set", client: "GBVZ…91HQ" },
        ].map((work) => (
          <Card
            key={work.title}
            className="flex items-center justify-between gap-2 rounded-xl p-2.5"
          >
            <div className="min-w-0">
              <p className="truncate text-[10.5px] font-semibold">{work.title}</p>
              <p className="text-[9px] text-[#71717a]">Client {work.client}</p>
            </div>
            <Status tone="success">Paid</Status>
          </Card>
        ))}
      </div>
    </div>
  );
}

const SCREENS: Record<TPhoneScreenId, () => ReactNode> = {
  marketplace: MarketplaceScreen,
  funded: FundedScreen,
  release: ReleaseScreen,
  wallet: WalletScreen,
  feed: FeedScreen,
  profile: ProfileScreen,
};

// Preview contents stay static as the stage animates the surrounding screen layers.
export const PhoneScreen = memo(function PhoneScreen({ id }: { id: TPhoneScreenId }) {
  const Screen = SCREENS[id];
  return <Screen />;
});
