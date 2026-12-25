import { describe, expect, it } from "vitest";
import { subscriptionStatus } from "@/db/schema";
import { assertTransition, canTransition, InvalidSubscriptionTransitionError } from "@/lib/subscriptions/state-machine";

const ALL = subscriptionStatus.enumValues;

describe("subscription state machine", () => {
  it("lets every live status reach every other status", () => {
    for (const from of ALL.filter((s) => s !== "canceled")) {
      for (const to of ALL.filter((s) => s !== from)) expect(canTransition(from, to), `${from} -> ${to}`).toBe(true);
    }
  });
  it("never leaves canceled", () => {
    for (const to of ALL) expect(canTransition("canceled", to)).toBe(false);
  });
  it("names both statuses in the error", () => {
    expect(() => assertTransition("canceled", "active")).toThrow(InvalidSubscriptionTransitionError);
    expect(() => assertTransition("canceled", "active")).toThrow("canceled -> active");
  });
});
