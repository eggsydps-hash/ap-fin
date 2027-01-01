import { describe, expect, it } from "vitest";
import {
  createClientSchema,
  createJobSchema,
  createPaymentSchema,
  mergeClientsSchema,
  updatePaymentSchema,
} from "./validation";

describe("validation schemas", () => {
  it("validates client payloads and normalizes empty optionals to null", () => {
    const parsed = createClientSchema.safeParse({
      name: "  Acme Studio  ",
      contact: "   ",
      socialUrl: "",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Acme Studio");
      expect(parsed.data.contact).toBeNull();
      expect(parsed.data.socialUrl).toBeNull();
    }
  });

  it("rejects floating-point money amounts for jobs and payments", () => {
    const job = createJobSchema.safeParse({
      clientId: "550e8400-e29b-41d4-a716-446655440000",
      title: "Sample Edit",
      amountMinor: 40.5,
      currency: "USD",
      jobDate: "2027-01-01",
    });
    expect(job.success).toBe(false);

    const payment = createPaymentSchema.safeParse({
      jobId: "550e8400-e29b-41d4-a716-446655440000",
      amountMinor: 10.25,
      paidAt: "2027-01-01",
    });
    expect(payment.success).toBe(false);
  });

  it("accepts valid integer minor-unit job and partial payment payloads", () => {
    const job = createJobSchema.safeParse({
      clientId: "550e8400-e29b-41d4-a716-446655440000",
      title: "Promo video",
      type: "Standard",
      amountMinor: 8000,
      currency: "USD",
      fxRateToVnd: 25000,
      jobDate: "2027-01-01",
    });
    expect(job.success).toBe(true);

    const partial = createPaymentSchema.safeParse({
      jobId: "550e8400-e29b-41d4-a716-446655440000",
      amountMinor: 4000,
      feeMinor: 190,
      paidAt: "2027-01-02",
      method: "PayPal",
    });
    expect(partial.success).toBe(true);
  });

  it("validates updatePaymentSchema and rejects float amounts", () => {
    const bad = updatePaymentSchema.safeParse({ amountMinor: 12.34 });
    expect(bad.success).toBe(false);

    const good = updatePaymentSchema.safeParse({
      amountMinor: 5000,
      feeMinor: 250,
      paidAt: "2027-01-05",
      method: "PayPal",
      reference: "TXN-123",
      note: "Updated fee",
    });
    expect(good.success).toBe(true);

    const partial = updatePaymentSchema.safeParse({ feeMinor: 0 });
    expect(partial.success).toBe(true);
  });

  it("validates mergeClientsSchema and rejects identical client IDs", () => {
    const same = mergeClientsSchema.safeParse({
      sourceClientId: "550e8400-e29b-41d4-a716-446655440000",
      targetClientId: "550e8400-e29b-41d4-a716-446655440000",
    });
    expect(same.success).toBe(false);

    const distinct = mergeClientsSchema.safeParse({
      sourceClientId: "550e8400-e29b-41d4-a716-446655440000",
      targetClientId: "660e8400-e29b-41d4-a716-446655440001",
    });
    expect(distinct.success).toBe(true);
  });
});
