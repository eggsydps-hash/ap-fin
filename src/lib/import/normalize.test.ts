import { describe, expect, it } from "vitest";
import {
  autoSuggestMapping,
  buildImportPreview,
  computeSourceRowHash,
  findNearDuplicateClients,
  isBlankOrSubtotalRow,
  parseFlexibleDate,
} from "./normalize";

describe("import normalize helpers", () => {
  it("auto-suggests English and Vietnamese headers", () => {
    const mapping = autoSuggestMapping([
      "Ngày",
      "Mã",
      "Khách hàng",
      "Dự án",
      "Loại",
      "Giá",
      "Thanh toán",
    ]);
    expect(mapping).toMatchObject({
      jobDate: 0,
      code: 1,
      client: 2,
      title: 3,
      type: 4,
      amount: 5,
      paymentStatus: 6,
    });
  });

  it("parses dd/mm/yyyy, ISO dates, and Excel serial numbers", () => {
    expect(parseFlexibleDate("26/12/2026")).toBe("2026-12-26");
    expect(parseFlexibleDate("2026-12-02")).toBe("2026-12-02");
    expect(parseFlexibleDate(46358)).toBe("2026-12-02");
    expect(parseFlexibleDate("31/02/2026")).toBeNull();
    expect(parseFlexibleDate("asap")).toBeNull();
  });

  it("skips blank, checkbox-only, and subtotal rows", () => {
    expect(isBlankOrSubtotalRow(["", "  "]).skip).toBe(true);
    expect(isBlankOrSubtotalRow(["FALSE", "FALSE"]).skip).toBe(true);
    expect(isBlankOrSubtotalRow(["Total", "", "$500"]).skip).toBe(true);
    expect(isBlankOrSubtotalRow(["Tổng cộng", "1000000"]).skip).toBe(true);
    expect(isBlankOrSubtotalRow(["02/12/2026", "Acme", "$40"]).skip).toBe(false);
  });

  it("flags near-duplicate client names", () => {
    const flags = findNearDuplicateClients([
      "Nick",
      "nick",
      "Nicolas",
      "Dave",
      "David",
      "Acme Studio",
    ]);
    expect(flags.length).toBeGreaterThanOrEqual(1);
    expect(flags.some((f) => f.a === "Dave" && f.b === "David")).toBe(true);
  });

  it("builds preview with exact per-currency totals and dedupe hashes", () => {
    const preview = buildImportPreview({
      rows: [
        {
          rowNumber: 2,
          rawValues: ["02/12/2026", "J01", "Acme", "Promo", "Standard", "$40", "Paid"],
          textValues: ["02/12/2026", "J01", "Acme", "Promo", "Standard", "$40", "Paid"],
        },
        {
          rowNumber: 3,
          rawValues: ["03/12/2026", "J02", "acme", "Edit", "Basic", "1.500.000 đ", ""],
          textValues: ["03/12/2026", "J02", "acme", "Edit", "Basic", "1.500.000 đ", ""],
        },
        {
          rowNumber: 4,
          rawValues: ["Total", "", "", "", "", "$40", ""],
          textValues: ["Total", "", "", "", "", "$40", ""],
        },
      ],
      mapping: {
        jobDate: 0,
        code: 1,
        client: 2,
        title: 3,
        type: 4,
        amount: 5,
        paymentStatus: 6,
      },
      defaults: {
        defaultCurrency: "USD",
        defaultFxRateToVnd: 25000,
        defaultPaymentTermsDays: 14,
        defaultWorkStatus: "delivered",
        defaultMarkPaid: false,
        missingPaidDateStrategy: "job_date",
      },
    });

    expect(preview.validRows).toHaveLength(2);
    expect(preview.skippedRows).toHaveLength(1);
    expect(preview.errors).toHaveLength(0);
    expect(preview.totals.USD).toEqual({
      billedMinor: 4000,
      paidMinor: 4000,
      unpaidMinor: 0,
      count: 1,
    });
    expect(preview.totals.VND).toEqual({
      billedMinor: 1_500_000,
      paidMinor: 0,
      unpaidMinor: 1_500_000,
      count: 1,
    });
    expect(preview.missingPaidDateCount).toBe(1);
    expect(preview.validRows[0]?.dueDate).toBe("2026-12-31");
    expect(preview.validRows[1]?.dueDate).toBe("2026-12-31");
    expect(preview.validRows[0]?.clientNameNormalized).toBe(
      preview.validRows[1]?.clientNameNormalized,
    );
  });

  it("distinguishes different jobs sharing the same code while deduplicating identical rows", () => {
    const hashA = computeSourceRowHash({
      code: "J99",
      clientNameNormalized: "dave",
      jobDate: "2026-10-23",
      title: "J99",
      amountMinor: 8800,
      currency: "USD",
    });
    const hashB = computeSourceRowHash({
      code: "J99",
      clientNameNormalized: "nick",
      jobDate: "2026-10-23",
      title: "187 De Foiselet",
      amountMinor: 10350,
      currency: "USD",
    });
    const hashAReimport = computeSourceRowHash({
      code: "j99",
      clientNameNormalized: "dave",
      jobDate: "2026-10-23",
      title: "j99",
      amountMinor: 8800,
      currency: "USD",
    });

    expect(hashA).not.toBe(hashB);
    expect(hashA).toBe(hashAReimport);
  });
});
