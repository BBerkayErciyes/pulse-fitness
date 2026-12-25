import { describe, expect, it } from "vitest";
import {
  addDays,
  extendedPeriodEnd,
  freezeBlocker,
  freezeFromMetadata,
  freezeToMetadata,
  isFreezeDays,
  isFrozenAt,
  remainingFreezeDays,
} from "@/lib/subscriptions/freeze-rules";

const now = new Date("2026-06-15T10:00:00Z");
const window = (fromDays: number, untilDays: number) => ({
  frozenFrom: addDays(now, fromDays),
  frozenUntil: addDays(now, untilDays),
});

describe("isFreezeDays", () => {
  it.each([1, 14, 30])("accepts %s", (n) => expect(isFreezeDays(n)).toBe(true));
  it.each([0, -1, 31, 1.5, NaN, "7", null, undefined])("rejects %s", (n) => expect(isFreezeDays(n)).toBe(false));
});

describe("isFrozenAt", () => {
  it("includes the first instant and excludes the last", () => {
    const f = window(0, 7);
    expect(isFrozenAt(f, now)).toBe(true);
    expect(isFrozenAt(f, new Date(f.frozenUntil.getTime() - 1))).toBe(true);
    expect(isFrozenAt(f, f.frozenUntil)).toBe(false);
    expect(isFrozenAt(null, now)).toBe(false);
  });
});

describe("remainingFreezeDays", () => {
  it("starts at 30", () => expect(remainingFreezeDays([], now)).toBe(30));
  it("adds up several freezes", () => expect(remainingFreezeDays([window(-100, -90), window(-50, -45)], now)).toBe(15));
  it("counts the planned days of a running freeze", () => expect(remainingFreezeDays([window(-2, 12)], now)).toBe(16));
  it("counts a started day as a whole day", () => {
    const f = { frozenFrom: addDays(now, -10), frozenUntil: new Date(addDays(now, -10).getTime() + 60_000) };
    expect(remainingFreezeDays([f], now)).toBe(29);
  });
  it("forgets freezes older than 365 days", () => expect(remainingFreezeDays([window(-400, -370)], now)).toBe(30));
  it("counts only the part inside the last 365 days", () => {
    expect(remainingFreezeDays([window(-375, -355)], now)).toBe(20);
  });
  it("never goes below zero", () => expect(remainingFreezeDays([window(-60, -30), window(-20, -5)], now)).toBe(0));
});

describe("extendedPeriodEnd", () => {
  const base = addDays(now, 100);
  it("moves the renewal by the length of the freeze", () => {
    expect(extendedPeriodEnd(base, window(0, 14))).toEqual(addDays(base, 14));
  });
  it("moves it only by the time used after an early unfreeze", () => {
    const used = { frozenFrom: now, frozenUntil: new Date(now.getTime() + 90 * 60_000) };
    expect(extendedPeriodEnd(base, used).getTime() - base.getTime()).toBe(90 * 60_000);
  });
  it("always renews after the freeze ends, even one second before the old renewal", () => {
    const f = window(0, 30);
    expect(extendedPeriodEnd(new Date(now.getTime() + 1000), f) > f.frozenUntil).toBe(true);
  });
});

describe("freezeBlocker", () => {
  const sub = { status: "active" as const, cancelAtPeriodEnd: false, currentPeriodEnd: addDays(now, 10) };
  it("allows an active subscription, also after an older freeze", () => {
    expect(freezeBlocker(sub, null, now)).toBeNull();
    expect(freezeBlocker(sub, window(-20, -10), now)).toBeNull();
  });
  it.each([
    ["past due", { ...sub, status: "past_due" as const }, null],
    ["canceled", { ...sub, status: "canceled" as const }, null],
    ["paused", { ...sub, status: "paused" as const }, null],
    ["set to cancel", { ...sub, cancelAtPeriodEnd: true }, null],
    ["at its renewal", { ...sub, currentPeriodEnd: now }, null],
    ["already frozen", sub, window(-1, 5)],
  ])("refuses a subscription that is %s", (_, s, current) => expect(freezeBlocker(s, current, now)).toEqual({ key: expect.any(String) }));
});

describe("freeze metadata", () => {
  const freeze = {
    id: "0b9f7f0e-6d0a-4c53-9f5e-0a3f6f2b8c11",
    requestedDays: 14,
    ...window(0, 14),
    basePeriodEnd: addDays(now, 100),
  };
  it("survives a round trip", () => expect(freezeFromMetadata(freezeToMetadata(freeze))).toEqual(freeze));
  it.each([
    ["no freeze", {}],
    ["a bad id", { ...freezeToMetadata(freeze), freeze_id: "x" }],
    ["too many days", { ...freezeToMetadata(freeze), freeze_days: "300" }],
    ["a missing date", { ...freezeToMetadata(freeze), freeze_from: "" }],
    ["a window longer than requested", { ...freezeToMetadata(freeze), freeze_days: "3" }],
    ["an inverted window", { ...freezeToMetadata(freeze), freeze_until: "1" }],
  ])("ignores %s", (_, metadata) => expect(freezeFromMetadata(metadata)).toBeNull());
});
