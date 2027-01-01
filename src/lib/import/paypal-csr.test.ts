import { describe, expect, it } from "vitest";
import {
  allocateFeeProportionally,
  parseCsvRows,
  parsePaypalCsrCsv,
} from "./paypal-csr";

const SAMPLE_CSV = `\uFEFF"Date","Time","Time Zone","Description","Currency","Gross","Fee","Net","Balance","Transaction ID","From Email Address","Name","Invoice ID"
"8/23/2026","00:54:23","Asia/Ho_Chi_Minh","Mobile Payment","USD","20.00","-1.18","18.82","18.82","TXN1","a@example.com","Alice","0001"
"9/14/2026","22:55:17","Asia/Ho_Chi_Minh","Express Checkout Payment","USD","150.00","-6.90","143.10","161.92","TXN2","b@example.com","Bob, Jr.","0002"
"9/14/2026","22:55:23","Asia/Ho_Chi_Minh","General Hold","USD","-143.10","0.00","-143.10","18.82","HOLD1","","","","0002"
"9/20/2026","22:58:04","Asia/Ho_Chi_Minh","General Hold Release","USD","143.10","0.00","143.10","161.92","REL1","","","","0002"
"9/21/2026","13:51:37","Asia/Ho_Chi_Minh","Mobile Payment","USD","-2.00","0.00","-2.00","159.92","OUT1","vendor@example.com","",""
"9/23/2026","09:32:24","Asia/Ho_Chi_Minh","General Currency Conversion","USD","-159.92","0.00","-159.92","0.00","CONV1","","",""
`;

describe("paypal csr csv import", () => {
  it("parses quoted fields and strips UTF-8 BOM", () => {
    const rows = parseCsvRows(SAMPLE_CSV);
    expect(rows).toHaveLength(7);
    expect(rows[0]?.[0]).toBe("Date");
    expect(rows[2]?.[11]).toBe("Bob, Jr.");
  });

  it("filters out holds, hold releases, conversions, and outgoing payments", () => {
    const result = parsePaypalCsrCsv(SAMPLE_CSV);
    expect(result.transactions).toHaveLength(2);
    expect(result.ignoredCount).toBe(4);
    expect(result.totals).toEqual({
      grossMinor: 17000,
      feeMinor: 808,
      netMinor: 16192,
    });
    expect(result.transactions[0]).toMatchObject({
      date: "2026-08-23",
      txId: "TXN1",
      grossMinor: 2000,
      feeMinor: 118,
      netMinor: 1882,
      invoiceId: "0001",
    });
  });

  it("rejects CSVs missing required PayPal CSR headers", () => {
    expect(() => parsePaypalCsrCsv("col1,col2\n1,2\n")).toThrow(
      /Missing PayPal CSR column/,
    );
  });

  it("allocates fees proportionally in integer cents with exact sum", () => {
    const allocated = allocateFeeProportionally(
      [
        { id: "p1", amountMinor: 1000 },
        { id: "p2", amountMinor: 1000 },
        { id: "p3", amountMinor: 1000 },
      ],
      100,
      3000,
    );
    expect(allocated.reduce((s, a) => s + a.feeMinor, 0)).toBe(100);
    expect(allocated.map((a) => a.feeMinor).sort()).toEqual([33, 33, 34]);
  });
});
