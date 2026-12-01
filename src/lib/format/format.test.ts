import { describe, expect, it } from "vitest";
import { formatFromNow, formatInZone, formatRelativeDay, localDateInZone, minutesInZone, zoneSuffix } from "./date";
import { formatHouse } from "./house";
import { addMoney, availableBudget, formatMoney, parseMoneyInput, subtractMoney } from "./money";

describe("money", () => {
  it("formats minor units with the currency's digits", () => {
    expect(formatMoney({ amountMinor: 125050, currency: "AED" }).replace(/\s/g, " ")).toBe("AED 1,250.50");
    expect(formatMoney({ amountMinor: 4200, currency: "GBP" })).toBe("£42.00");
    expect(formatMoney({ amountMinor: 1500, currency: "JPY" })).toBe("JP¥1,500");
    expect(formatMoney({ amountMinor: -500, currency: "GBP" })).toBe("-£5.00");
  });

  it("rejects floats", () => {
    expect(() => formatMoney({ amountMinor: 1.5, currency: "GBP" })).toThrow();
  });

  it("computes available = allocated − committed − actual with integers", () => {
    const gbp = (amountMinor: number) => ({ amountMinor, currency: "GBP" });
    expect(availableBudget(gbp(500000), gbp(120000), gbp(85050))).toEqual(gbp(294950));
    expect(addMoney(gbp(10), gbp(20))).toEqual(gbp(30));
    expect(subtractMoney(gbp(10), gbp(20))).toEqual(gbp(-10));
    expect(() => addMoney(gbp(1), { amountMinor: 1, currency: "AED" })).toThrow();
  });

  it("parses user input into minor units", () => {
    expect(parseMoneyInput("1,250.5", "AED")).toBe(125050);
    expect(parseMoneyInput("42", "GBP")).toBe(4200);
    expect(parseMoneyInput("1.234", "GBP")).toBeNull();
    expect(parseMoneyInput("abc", "GBP")).toBeNull();
  });
});

describe("dates in the camp time zone", () => {
  const instant = "2026-03-03T03:40:00Z"; // 07:40 in Dubai, 03:40 in London

  it("formats instants in the camp zone", () => {
    expect(formatInZone(instant, "time", "Asia/Dubai")).toBe("07:40");
    expect(formatInZone(instant, "time", "Europe/London")).toBe("03:40");
    expect(formatInZone(instant, "date", "Asia/Dubai")).toBe("Tue 3 Mar");
  });

  it("never shifts local calendar dates", () => {
    expect(formatInZone("2026-03-03", "date", "Pacific/Kiritimati")).toBe("Tue 3 Mar");
    expect(formatInZone("2026-03-03", "date", "America/Los_Angeles")).toBe("Tue 3 Mar");
  });

  it("derives local date and minutes in the zone", () => {
    expect(localDateInZone("2026-03-03T21:30:00Z", "Asia/Dubai")).toBe("2026-03-04");
    expect(minutesInZone(instant, "Asia/Dubai")).toBe(7 * 60 + 40);
  });

  it("labels today and tomorrow relative to the camp zone", () => {
    const now = new Date("2026-03-03T01:00:00Z");
    expect(formatRelativeDay(instant, "Asia/Dubai", now)).toBe("Today 07:40");
    expect(formatRelativeDay("2026-03-04T03:40:00Z", "Asia/Dubai", now)).toBe("Tomorrow 07:40");
  });

  it("describes time from now", () => {
    const now = new Date("2026-03-03T03:35:00Z");
    expect(formatFromNow(instant, now)).toBe("In 5 min");
    expect(formatFromNow("2026-03-03T03:30:00Z", now)).toBe("5 min ago");
  });

  it("shows a zone suffix only when the device zone differs", () => {
    expect(zoneSuffix("Asia/Dubai", "Asia/Dubai")).toBeNull();
    expect(zoneSuffix("Asia/Dubai", "Europe/London")).toBeTruthy();
  });
});

describe("house", () => {
  it("always reads House <number>", () => {
    expect(formatHouse(214)).toBe("House 214");
    expect(formatHouse(" 12B ")).toBe("House 12B");
  });
});

import { addDaysToLocalDate, zonedToUtc } from "./date";

describe("zonedToUtc", () => {
  it("converts camp-local wall time to UTC", () => {
    expect(zonedToUtc("2026-03-03", "07:40", "Asia/Dubai")).toBe("2026-03-03T03:40:00.000Z");
    expect(zonedToUtc("2026-07-01", "09:00", "Europe/London")).toBe("2026-07-01T08:00:00.000Z");
    expect(zonedToUtc("2026-01-15", "09:00", "Europe/London")).toBe("2026-01-15T09:00:00.000Z");
  });
  it("adds days to local dates across month ends", () => {
    expect(addDaysToLocalDate("2026-02-27", 2)).toBe("2026-03-01");
  });
});
