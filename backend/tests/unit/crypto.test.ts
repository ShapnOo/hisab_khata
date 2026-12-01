import { describe, it, expect, beforeAll } from "vitest";

beforeAll(() => {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL ??= "postgresql://hisab_admin:change_me@127.0.0.1:5432/hisab_khata";
  process.env.JWT_ACCESS_SECRET ??=
    "test-secret-key-at-least-64-characters-long-for-unit-testing-123456";
});

describe("Security Crypto Utilities", () => {
  it("hashes and verifies passwords with Argon2id", async () => {
    const { hashPassword, verifyPassword } = await import("../../src/common/utils/crypto.js");
    const hash = await hashPassword("StrongPass#2026");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "StrongPass#2026")).toBe(true);
    expect(await verifyPassword(hash, "WrongPass#2026")).toBe(false);
  });

  it("signs and verifies JWT access tokens with strict claims", async () => {
    const { signAccessToken, verifyAccessToken } = await import("../../src/common/utils/crypto.js");
    const { token, jti } = await signAccessToken({
      userId: "11111111-1111-4111-8111-111111111111",
      roleCode: "OWNER",
      sessionId: "22222222-2222-4222-8222-222222222222",
    });

    const claims = await verifyAccessToken(token);
    expect(claims.sub).toBe("11111111-1111-4111-8111-111111111111");
    expect(claims.roleCode).toBe("OWNER");
    expect(claims.sessionId).toBe("22222222-2222-4222-8222-222222222222");
    expect(claims.jti).toBe(jti);
  });

  it("performs timing-safe string comparison", async () => {
    const { timingSafeEqualString } = await import("../../src/common/utils/crypto.js");
    expect(timingSafeEqualString("csrf-token-123", "csrf-token-123")).toBe(true);
    expect(timingSafeEqualString("csrf-token-123", "csrf-token-999")).toBe(false);
    expect(timingSafeEqualString("short", "much-longer-string")).toBe(false);
  });
});
