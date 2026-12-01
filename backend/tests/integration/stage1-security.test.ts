import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { eq, inArray } from "drizzle-orm";

let app: ReturnType<(typeof import("../../src/app.js"))["createApp"]>;
let db: (typeof import("../../src/config/database.js"))["db"];
let closeDatabasePool: (typeof import("../../src/config/database.js"))["closeDatabasePool"];
let usersTable: (typeof import("../../src/db/schema/index.js"))["users"];
let auditLogsTable: (typeof import("../../src/db/schema/index.js"))["auditLogs"];

let OWNER_EMAIL = "";
let OWNER_PASSWORD = "";

const createdEmails: string[] = [];

function extractCookie(setCookieHeaders: string[] | undefined, cookieName: string): string | null {
  if (!setCookieHeaders) return null;
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${cookieName}=`)) {
      const value = header.slice(cookieName.length + 1).split(";")[0];
      return value ?? null;
    }
  }
  return null;
}

describe("Stage 1 Integration: Token Security, RBAC, CSRF & Audit", () => {
  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_SWAGGER = "true";

    const [{ env }, { createApp }, databaseMod, schemaMod, { seedCoreRbacAndOwner }] =
      await Promise.all([
        import("../../src/config/env.js"),
        import("../../src/app.js"),
        import("../../src/config/database.js"),
        import("../../src/db/schema/index.js"),
        import("../../src/db/seeds/seed.js"),
      ]);

    OWNER_EMAIL = env.SEED_OWNER_EMAIL;
    OWNER_PASSWORD = env.SEED_OWNER_PASSWORD;

    db = databaseMod.db;
    closeDatabasePool = databaseMod.closeDatabasePool;
    usersTable = schemaMod.users;
    auditLogsTable = schemaMod.auditLogs;

    await seedCoreRbacAndOwner();
    app = createApp();
  });

  afterAll(async () => {
    if (createdEmails.length > 0) {
      await db.delete(usersTable).where(inArray(usersTable.email, createdEmails));
    }
    await closeDatabasePool();
  });

  it("exposes health check and OpenAPI 3.1 Swagger spec", async () => {
    const healthRes = await request(app).get("/api/v1/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.data.database).toBe("up");

    const swaggerRes = await request(app).get("/api-docs.json");
    expect(swaggerRes.status).toBe(200);
    expect(swaggerRes.body.openapi).toBe("3.1.0");
    expect(swaggerRes.body.paths["/api/v1/auth/login"]).toBeDefined();
    expect(swaggerRes.body.components.securitySchemes.BearerAuth).toBeDefined();
  });

  it("rejects unauthenticated requests and mass-assignment fields", async () => {
    const meRes = await request(app).get("/api/v1/auth/me");
    expect(meRes.status).toBe(401);

    const massAssignRes = await request(app).post("/api/v1/auth/login").send({
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
      roleCode: "OWNER",
    });
    expect(massAssignRes.status).toBe(422);
  });

  it("authenticates Owner with Bearer JWT + HttpOnly cookies, enforces RBAC & overrides, and revokes on logout/disable", async () => {
    // 1. Owner Login
    const ownerLogin = await request(app).post("/api/v1/auth/login").send({
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
    });
    expect(ownerLogin.status).toBe(200);
    const ownerToken = ownerLogin.body.data.accessToken as string;
    expect(typeof ownerToken).toBe("string");
    expect(ownerLogin.body.data.user.passwordHash).toBeUndefined();

    // 2. Owner creates a Staff user
    const staffEmail = `staff.${Date.now()}@hisabkhata.local`;
    createdEmails.push(staffEmail);

    const createStaffRes = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Cashier One",
        email: staffEmail,
        password: "StaffUserPass#2026",
        roleCode: "STAFF",
        mustChangePassword: false,
      });
    expect(createStaffRes.status).toBe(201);
    const staffUserId = createStaffRes.body.data.id as string;

    // 3. Staff logs in
    const staffLogin = await request(app).post("/api/v1/auth/login").send({
      email: staffEmail,
      password: "StaffUserPass#2026",
    });
    expect(staffLogin.status).toBe(200);
    const staffToken = staffLogin.body.data.accessToken as string;

    // 4. Staff is blocked from Owner-only endpoints (RBAC deny-by-default)
    const staffUsersAttempt = await request(app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(staffUsersAttempt.status).toBe(403);

    const staffAuditAttempt = await request(app)
      .get("/api/v1/audit-logs")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(staffAuditAttempt.status).toBe(403);

    // 5. Owner grants users:read override to Staff -> Staff can now read users
    const overrideRes = await request(app)
      .put(`/api/v1/users/${staffUserId}/permissions`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        overrides: [{ permissionKey: "users:read", effect: "GRANT" }],
      });
    expect(overrideRes.status).toBe(200);

    const staffUsersAllowed = await request(app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(staffUsersAllowed.status).toBe(200);

    // 6. Owner disables Staff -> existing Staff Bearer token is immediately rejected
    const disableRes = await request(app)
      .patch(`/api/v1/users/${staffUserId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ isActive: false });
    expect(disableRes.status).toBe(200);

    const staffAfterDisable = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(staffAfterDisable.status).toBe(401);

    // 7. Owner logs out -> Owner's Bearer JTI is blacklisted immediately
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(logoutRes.status).toBe(204);

    const ownerAfterLogout = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(ownerAfterLogout.status).toBe(401);
  });

  it("enforces CSRF for cookie sessions and detects Refresh Token reuse theft", async () => {
    const email = `manager.${Date.now()}@hisabkhata.local`;
    createdEmails.push(email);

    const ownerLogin = await request(app).post("/api/v1/auth/login").send({
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
    });
    const ownerToken = ownerLogin.body.data.accessToken as string;

    await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Store Manager",
        email,
        password: "ManagerPass#2026!",
        roleCode: "MANAGER",
        mustChangePassword: false,
      });

    // Manager logs in and gets cookies
    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email,
      password: "ManagerPass#2026!",
    });
    expect(loginRes.status).toBe(200);

    const cookies = loginRes.headers["set-cookie"] as unknown as string[];
    const accessCookie = extractCookie(cookies, "hk_access")!;
    const refreshCookie1 = extractCookie(cookies, "hk_refresh")!;
    const csrfCookie = extractCookie(cookies, "hk_csrf")!;
    expect(accessCookie).toBeTruthy();
    expect(refreshCookie1).toBeTruthy();
    expect(csrfCookie).toBeTruthy();

    // Cookie mutation without X-CSRF-Token must fail with 403
    const noCsrfRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`hk_refresh=${refreshCookie1}`]);
    expect(noCsrfRefresh.status).toBe(403);

    // Valid refresh with CSRF rotates R1 -> R2
    const validRefresh = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`hk_refresh=${refreshCookie1}`, `hk_csrf=${csrfCookie}`])
      .set("X-CSRF-Token", csrfCookie);
    expect(validRefresh.status).toBe(200);

    const newCookies = validRefresh.headers["set-cookie"] as unknown as string[];
    const refreshCookie2 = extractCookie(newCookies, "hk_refresh")!;
    const csrfCookie2 = extractCookie(newCookies, "hk_csrf")!;
    expect(refreshCookie2).toBeTruthy();
    expect(refreshCookie2).not.toBe(refreshCookie1);

    // Replay stale R1 -> triggers reuse detection & revokes entire family (including R2!)
    const reuseAttempt = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`hk_refresh=${refreshCookie1}`, `hk_csrf=${csrfCookie2}`])
      .set("X-CSRF-Token", csrfCookie2);
    expect(reuseAttempt.status).toBe(401);
    expect(reuseAttempt.body.error.code).toBe("TOKEN_REUSE_DETECTED");

    const r2AfterTheft = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`hk_refresh=${refreshCookie2}`, `hk_csrf=${csrfCookie2}`])
      .set("X-CSRF-Token", csrfCookie2);
    expect(r2AfterTheft.status).toBe(401);

    // Verify CRITICAL audit log recorded
    const criticalLogs = await db
      .select()
      .from(auditLogsTable)
      .where(eq(auditLogsTable.action, "SECURITY_REFRESH_TOKEN_REUSE_DETECTED"));
    expect(criticalLogs.length).toBeGreaterThanOrEqual(1);
  });

  it("locks account after 5 consecutive failed password attempts", async () => {
    const email = `lockout.${Date.now()}@hisabkhata.local`;
    createdEmails.push(email);

    const ownerLogin = await request(app).post("/api/v1/auth/login").send({
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
    });
    const ownerToken = ownerLogin.body.data.accessToken as string;

    await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Lockout Test",
        email,
        password: "ValidPassword#2026",
        roleCode: "STAFF",
        mustChangePassword: false,
      });

    for (let i = 0; i < 4; i++) {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email, password: "WrongPassword#123" });
      expect(res.status).toBe(401);
    }

    const fifthRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "WrongPassword#123" });
    expect(fifthRes.status).toBe(423);

    const lockedCorrectRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "ValidPassword#2026" });
    expect(lockedCorrectRes.status).toBe(423);
  });
});
