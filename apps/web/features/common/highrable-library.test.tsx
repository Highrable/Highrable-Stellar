// @vitest-environment jsdom

import { SettlementPanel } from "@repo/ui/components/highrable/admin/settlement-panel";
import { RichText, safeHref } from "@repo/ui/components/highrable/forms/rich-text";
import { SkillsInput } from "@repo/ui/components/highrable/profile/skills-input";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  // Modal picks the desktop dialog when this matches.
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: true,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(cleanup);

describe("RichText", () => {
  it("shows plain text exactly as typed", () => {
    const { container } = render(<RichText content={"I <3 Stellar\nsecond line"} />);
    expect(container.textContent).toBe("I <3 Stellar\nsecond line");
  });

  it("keeps allowed formatting and drops scripts, handlers and unsafe links", () => {
    const { container } = render(
      <RichText
        content={
          '<p onclick="steal()">Hi <b>bold</b> <i>it</i></p><script>alert(1)</script>' +
          '<a href="javascript:alert(1)">bad</a> <a href="https://example.com">good</a>'
        }
      />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).not.toContain("alert(1)");
    expect(container.querySelector("[onclick]")).toBeNull();
    expect(container.querySelector("strong")?.textContent).toBe("bold");
    expect(container.querySelector("em")?.textContent).toBe("it");
    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("href")).toBe("https://example.com/");
    expect(links[0]?.getAttribute("rel")).toBe("noopener nofollow ugc");
    expect(screen.getByText("bad").tagName).toBe("SPAN");
  });

  it("only allows http and https links", () => {
    expect(safeHref("https://a.test/x")).toBe("https://a.test/x");
    expect(safeHref("data:text/html,hi")).toBeNull();
    expect(safeHref("javascript&colon;alert(1)")).toBeNull();
    expect(safeHref("/relative")).toBeNull();
  });
});

describe("SettlementPanel", () => {
  it("previews a split in plain amounts and sends basis points", () => {
    const onSettle = vi.fn();
    render(
      <SettlementPanel
        amount="1250.00"
        clientName="Daniel"
        freelancerName="Maya"
        onSettle={onSettle}
      />,
    );
    fireEvent.click(screen.getByLabelText(/Split the Payment/));
    fireEvent.change(screen.getByLabelText("Freelancer's share in percent"), {
      target: { value: "70" },
    });
    expect(screen.getByText("875.00 USDC")).toBeTruthy();
    expect(screen.getByText("375.00 USDC")).toBeTruthy();
    expect(screen.queryByText(/basis/i)).toBeNull();

    fireEvent.change(screen.getByLabelText("Decision Note"), {
      target: { value: "One revision was still owed." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review Settlement" }));
    expect(screen.getByText("Settle This Dispute?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Settle Dispute" }));
    expect(onSettle).toHaveBeenCalledWith({
      outcome: "split",
      freelancerBps: 7000,
      decisionNote: "One revision was still owed.",
      internalNote: "",
    });
  });

  it("needs a decision note before review", () => {
    render(<SettlementPanel amount="10" clientName="A" freelancerName="B" onSettle={vi.fn()} />);
    fireEvent.click(screen.getByLabelText(/Refund the Client/));
    fireEvent.click(screen.getByRole("button", { name: "Review Settlement" }));
    expect(screen.getByText("Explain the decision to both sides.")).toBeTruthy();
    expect(screen.queryByText("Settle This Dispute?")).toBeNull();
  });
});

describe("SkillsInput", () => {
  function Harness() {
    const [skills, setSkills] = useState<string[]>(["Logo Design"]);
    return <SkillsInput value={skills} onChange={setSkills} max={3} id="skills" />;
  }

  it("adds on Enter, skips duplicates, removes the last on Backspace, and stops at the max", () => {
    render(<Harness />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Typography" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "logo design" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getAllByRole("button", { name: /^Remove / })).toHaveLength(2);

    fireEvent.change(input, { target: { value: "" } });
    fireEvent.keyDown(input, { key: "Backspace" });
    expect(screen.queryByText("Typography")).toBeNull();

    for (const skill of ["A", "B", "C"]) {
      fireEvent.change(input, { target: { value: skill } });
      fireEvent.keyDown(input, { key: "Enter" });
    }
    expect(screen.getAllByRole("button", { name: /^Remove / })).toHaveLength(3);
    expect(input.disabled).toBe(true);
  });
});
