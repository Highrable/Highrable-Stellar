"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import React from "react";

import type { TWorkStep } from "../types/landing-v3.types";

import { CLIENT_STEPS, FREELANCER_STEPS } from "../constants/landing-v3.constants";

function Steps({ steps }: { steps: readonly TWorkStep[] }) {
  return (
    <ol className="grid gap-3 text-left sm:grid-cols-2 sm:gap-4">
      {steps.map((step, index) => (
        <li
          key={step.title}
          className="flex items-start gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
        >
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#ff8c42] text-base font-extrabold text-[#1a1a1a] tabular-nums"
            aria-hidden="true"
          >
            {index + 1}
          </span>
          <div>
            <h4 className="text-base font-bold tracking-tight sm:text-lg">{step.title}</h4>
            <p className="mt-0.5 text-[0.9375rem] leading-snug text-muted-foreground">
              {step.body}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

const TRIGGER_CLASS =
  "h-10 rounded-xl px-5 text-[0.9375rem] font-semibold data-[state=active]:bg-[linear-gradient(to_right,#ff8703,#fe6002)] data-[state=active]:text-white data-[state=active]:shadow-[0_8px_20px_-10px_rgb(254_96_2/0.6)] dark:data-[state=active]:bg-[linear-gradient(to_right,#ff8703,#fe6002)] dark:data-[state=active]:text-white";

/** The whole flow on one screen: four steps for each side. */
export function HowItWorksContent() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center px-5 pb-8 text-center">
      <p className="text-[0.8125rem] font-bold tracking-[0.08em] text-[#b94a00] uppercase dark:text-[#ff8c42]">
        How it works
      </p>
      <h2
        id="how-it-works-title"
        className="mt-3 text-[clamp(2.25rem,min(7vw,7svh),4.25rem)] leading-[0.98] font-extrabold tracking-[-0.04em] text-balance"
      >
        Four steps. Either side.
      </h2>

      <Tabs defaultValue="freelancers" className="mt-6 w-full items-center">
        <TabsList className="h-auto gap-1 rounded-2xl bg-muted p-1">
          {/* Keep the landing panel's ARIA links stable across server and client renders. */}
          <TabsTrigger
            value="freelancers"
            id="how-it-works-freelancers-tab"
            aria-controls="how-it-works-freelancers-panel"
            className={TRIGGER_CLASS}
          >
            I'm a freelancer
          </TabsTrigger>
          <TabsTrigger
            value="clients"
            id="how-it-works-clients-tab"
            aria-controls="how-it-works-clients-panel"
            className={TRIGGER_CLASS}
          >
            I'm hiring
          </TabsTrigger>
        </TabsList>
        <TabsContent
          value="freelancers"
          id="how-it-works-freelancers-panel"
          aria-labelledby="how-it-works-freelancers-tab"
          className="mt-6 w-full"
        >
          <h3 className="sr-only">Steps for freelancers</h3>
          <Steps steps={FREELANCER_STEPS} />
        </TabsContent>
        <TabsContent
          value="clients"
          id="how-it-works-clients-panel"
          aria-labelledby="how-it-works-clients-tab"
          className="mt-6 w-full"
        >
          <h3 className="sr-only">Steps for clients</h3>
          <Steps steps={CLIENT_STEPS} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
