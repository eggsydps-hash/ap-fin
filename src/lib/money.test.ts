import { describe, expect, it } from "vitest";
import {
  formatMoney,
  parseMoneyToMinorUnits,
  toVndMinorUnits,
} from "./money";

describe("money helpers", () => {
  it("converts USD cents to VND integer dong without floats", () => {
    expect(toVndMinorUnits(4000, "USD", 25000)).toBe(1_000_000);
    expect(toVndMinorUnits(8383, "USD", 25000)).toBe(2_095_750);
    expect(toVndMinorUnits(1, "USD", 25050)).toBe(251); // half up
    expect(toVndMinorUnits(500_000, "VND", 25000)).toBe(500_000);
  });

  it("formats USD and VND correctly", () => {
    expect(formatMoney(125050, "USD")).toBe("$1,250.50");
    expect(formatMoney(4000, "USD", { compact: true })).toBe("$40");
    expect(formatMoney(-350, "USD")).toBe("-$3.50");
    expect(formatMoney(1_500_000, "VND")).toBe("1,500,000 ₫");
  });

  it("parses formatted USD and VND strings into minor units", () => {
    expect(parseMoneyToMinorUnits("$40", "USD")).toBe(4000);
    expect(parseMoneyToMinorUnits("$1,250.50", "USD")).toBe(125050);
    expect(parseMoneyToMinorUnits("83.8", "USD")).toBe(8380);
    expect(parseMoneyToMinorUnits("1.500.000 đ", "VND")).toBe(1_500_000);
    expect(parseMoneyToMinorUnits("250,000 VND", "VND")).toBe(250_000);
    expect(parseMoneyToMinorUnits("", "USD")).toBeNull();
    expect(parseMoneyToMinorUnits("abc", "USD")).toBeNull();
  });

  it("rejects non-integer amounts in toVndMinorUnits", () => {
    expect(() => toVndMinorUnits(10.5, "USD", 25000)).toThrow();
  });
});
