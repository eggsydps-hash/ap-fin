import { describe, expect, it } from "vitest";
import { signSessionToken, verifySessionToken } from "./session-token";

describe("session token", () => {
  const secret = "a".repeat(64);

  it("signs and verifies a valid token", async () => {
    const now = 1_800_000_000;
    const token = await signSessionToken(secret, now);
    const verified = await verifySessionToken(token, secret, now + 60);
    expect(verified).not.toBeNull();
    expect(verified?.sub).toBe("owner");
  });

  it("rejects tampered tokens", async () => {
    const now = 1_800_000_000;
    const token = await signSessionToken(secret, now);
    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    expect(await verifySessionToken(tampered, secret, now)).toBeNull();
  });

  it("rejects expired tokens", async () => {
    const now = 1_800_000_000;
    const token = await signSessionToken(secret, now);
    expect(
      await verifySessionToken(token, secret, now + 60 * 60 * 24 * 8),
    ).toBeNull();
  });

  it("rejects wrong secret", async () => {
    const now = 1_800_000_000;
    const token = await signSessionToken(secret, now);
    expect(await verifySessionToken(token, "b".repeat(64), now)).toBeNull();
  });
});
