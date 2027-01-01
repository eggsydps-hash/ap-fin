import { describe, expect, it } from "vitest";
import {
  createClientSchema,
  createJobSchema,
  createPaymentSchema,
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
});
