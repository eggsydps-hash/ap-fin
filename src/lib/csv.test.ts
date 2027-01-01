import { describe, expect, it } from "vitest";
import {
  buildClientsCsv,
  buildJobsCsv,
  buildPaymentsCsv,
  escapeCsvCell,
} from "./csv";
import type { ClientWithStats, JobWithDerived } from "./queries";
import { derivePaymentState } from "./status";

describe("csv helpers", () => {
  it("quotes commas, quotes, newlines and neutralizes formula injection", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
    expect(escapeCsvCell("hello, world")).toBe('"hello, world"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+123456")).toBe("'+123456");
    expect(escapeCsvCell("@cmd")).toBe("'@cmd");
    expect(escapeCsvCell(-4000)).toBe("-4000");
    expect(escapeCsvCell("-4000")).toBe("-4000");
    expect(escapeCsvCell(null)).toBe("");
  });

  const sampleJob: JobWithDerived = {
    id: "j1",
    code: "A01012701",
    clientId: "c1",
    clientName: "Acme, Inc.",
    clientColor: "#000000",
    title: "Promo video",
    type: "Standard",
    amountMinor: 10000,
    currency: "USD",
    fxRateToVnd: 25000,
    jobDate: "2027-01-01",
    deliveredDate: "2027-01-02",
    dueDate: "2027-01-15",
    workStatus: "delivered",
    brief: null,
    inputUrl: null,
    outputUrl: null,
    revisions: 1,
    notes: "=note",
    paidMinor: 4000,
    feeMinor: 190,
    payments: [
      {
        id: "p1",
        amountMinor: 4000,
        feeMinor: 190,
        paidAt: "2027-01-05",
        fxRateToVnd: 24500,
        method: "PayPal",
        reference: "TXN-123",
        note: "deposit",
        dateEstimated: false,
      },
    ],
    derived: derivePaymentState({
      amountMinor: 10000,
      paidMinor: 4000,
      workStatus: "delivered",
      dueDate: "2027-01-15",
      todayIso: "2027-01-10",
    }),
  };

  it("builds jobs CSV in USD with integer cents and escaped cells", () => {
    const csv = buildJobsCsv([sampleJob]);
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("amount_cents,amount_usd,paid_cents,outstanding_cents");
    expect(lines[0]).not.toContain("vnd");
    expect(lines[1]).toContain('"Acme, Inc."');
    expect(lines[1]).toContain("10000,$100.00,4000,6000");
    expect(lines[1]).toContain("'=note");
  });

  it("builds payments CSV in USD with fees and references", () => {
    const csv = buildPaymentsCsv([sampleJob]);
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).not.toContain("vnd");
    expect(lines[1]).toContain("2027-01-05,A01012701");
    expect(lines[1]).toContain("4000,$40.00,190,PayPal,TXN-123,no,deposit");
  });

  it("builds clients CSV in USD cents", () => {
    const client: ClientWithStats = {
      id: "c1",
      name: "Acme Studio",
      color: "#000000",
      contact: "pay@acme.example",
      socialUrl: null,
      source: "referral",
      notes: null,
      jobCount: 3,
      billedVndMinor: 7_500_000,
      receivedVndMinor: 5_000_000,
      unpaidVndMinor: 2_500_000,
      billedUsdMinor: 30000,
      receivedUsdMinor: 20000,
      feeUsdMinor: 900,
      netReceivedUsdMinor: 19100,
      unpaidUsdMinor: 10000,
      avgDaysToPay: 5,
    };
    const csv = buildClientsCsv([client]);
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).not.toContain("vnd");
    expect(lines[1]).toContain("Acme Studio,pay@acme.example,,referral,3,30000,20000,10000,5");
  });
});
