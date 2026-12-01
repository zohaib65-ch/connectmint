import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import type { Access } from "@/lib/permissions/access";
import { HouseChip } from "./display/HouseChip";
import { MoneyText } from "./display/MoneyText";
import { StatusBadge } from "./display/StatusBadge";
import { Can } from "./gating/Can";
import { PlanGate } from "./gating/PlanGate";
import { PermissionDenied } from "./states/PermissionDenied";

const access = (over: Partial<Access> = {}): Access => ({
  roles: [],
  permissions: [],
  blocked: [],
  flags: { isVerifiedAdult: true, isMinor: false },
  version: 1,
  ...over,
});

describe("display", () => {
  it("StatusBadge always shows text and its tone", () => {
    render(<StatusBadge status="five_minutes_away" />);
    const badge = screen.getByText("5 minutes away");
    expect(badge.getAttribute("data-tone")).toBe("info");
  });

  it("HouseChip reads House <number>", () => {
    render(<HouseChip number={214} />);
    expect(screen.getByText("House 214")).toBeTruthy();
  });

  it("MoneyText formats minor units and marks negatives", () => {
    render(<MoneyText value={{ amountMinor: -4200, currency: "GBP" }} />);
    expect(screen.getByText("-£42.00").classList.contains("text-destructive")).toBe(true);
  });
});

describe("gating", () => {
  const wrap = (ui: React.ReactNode) => render(<TooltipProvider>{ui}</TooltipProvider>);

  it("Can hides what a role can never do", () => {
    wrap(
      <Can access={access()} permission="finance.approve">
        <Button>Approve</Button>
      </Can>,
    );
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("Can disables a blocked action and shows the reason", () => {
    wrap(
      <Can
        access={access({
          permissions: [{ key: "bus.shift.claim", scope: { type: "camp" } }],
          blocked: [{ key: "bus.shift.claim", reason: "Shifts open on Friday at 18:00." }],
        })}
        permission="bus.shift.claim"
        fallback="disable"
      >
        <Button>Claim shift</Button>
      </Can>,
    );
    expect((screen.getByRole("button", { name: "Claim shift" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Shifts open on Friday at 18:00.")).toBeTruthy();
  });

  it("Can matches scoped grants", () => {
    wrap(
      <Can
        access={access({ permissions: [{ key: "event.publish", scope: { type: "committee", id: "social" } }] })}
        permission="event.publish"
        scope={{ type: "committee", id: "social" }}
      >
        <Button>Publish event</Button>
      </Can>,
    );
    expect((screen.getByRole("button", { name: "Publish event" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("PlanGate locks a feature outside the plan without hiding that data is kept", () => {
    render(
      <PlanGate feature="bus" featureName="Bus duty" features={["portal"]} isAdmin billingHref="/billing">
        <p>Roster</p>
      </PlanGate>,
    );
    expect(screen.queryByText("Roster")).toBeNull();
    expect(screen.getByText("Bus duty is part of the Plus plan")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Compare plans" }).getAttribute("href")).toBe("/billing");
  });

  it("PermissionDenied for tenants never confirms the camp exists", () => {
    render(<PermissionDenied variant="tenant" />);
    expect(screen.getByText("You don't have access to this community")).toBeTruthy();
  });
});
