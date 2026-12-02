import crypto from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { eq, inArray } from "drizzle-orm";

let app: ReturnType<(typeof import("../../src/app.js"))["createApp"]>;
let db: (typeof import("../../src/config/database.js"))["db"];
let closeDatabasePool: (typeof import("../../src/config/database.js"))["closeDatabasePool"];
let usersTable: (typeof import("../../src/db/schema/index.js"))["users"];
let customersTable: (typeof import("../../src/db/schema/index.js"))["customers"];
let customerPaymentsTable: (typeof import("../../src/db/schema/index.js"))["customerPayments"];

let ownerEmail = "";
let ownerPassword = "";

const createdUserEmails: string[] = [];
const createdPaymentIds: string[] = [];
const createdCustomerIds: string[] = [];

describe("Slice 4 Integration: Customers, Credit Limits & Baki Collection Receipts", () => {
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

    ownerEmail = env.SEED_OWNER_EMAIL;
    ownerPassword = env.SEED_OWNER_PASSWORD;
    db = databaseMod.db;
    closeDatabasePool = databaseMod.closeDatabasePool;
    usersTable = schemaMod.users;
    customersTable = schemaMod.customers;
    customerPaymentsTable = schemaMod.customerPayments;

    await seedCoreRbacAndOwner();
    app = createApp();
  });

  afterAll(async () => {
    if (createdPaymentIds.length > 0) {
      await db
        .delete(customerPaymentsTable)
        .where(inArray(customerPaymentsTable.id, createdPaymentIds));
    }
    if (createdCustomerIds.length > 0) {
      await db.delete(customersTable).where(inArray(customersTable.id, createdCustomerIds));
    }
    if (createdUserEmails.length > 0) {
      await db.delete(usersTable).where(inArray(usersTable.email, createdUserEmails));
    }
    await closeDatabasePool();
  });

  it("creates customers, enforces Walk-in and duplicate phone guards, collects partial Baki with idempotency, and voids safely", async () => {
    const ownerLogin = await request(app).post("/api/v1/auth/login").send({
      email: ownerEmail,
      password: ownerPassword,
    });
    expect(ownerLogin.status).toBe(200);
    const ownerToken = ownerLogin.body.data.accessToken as string;

    // Staff user (can collect Baki, CANNOT void receipts)
    const staffEmail = `staff.slice4.${Date.now()}@hisabkhata.local`;
    createdUserEmails.push(staffEmail);
    await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Baki Cashier",
        email: staffEmail,
        password: "StaffPassword#2026",
        roleCode: "STAFF",
        mustChangePassword: false,
      });

    const staffLogin = await request(app).post("/api/v1/auth/login").send({
      email: staffEmail,
      password: "StaffPassword#2026",
    });
    const staffToken = staffLogin.body.data.accessToken as string;

    // 1. Walk-in Customer exists & rejects deactivation or Baki collection
    const walkInList = await request(app)
      .get("/api/v1/customers?search=Walk-in")
      .set("Authorization", `Bearer ${ownerToken}`);
    const walkIn = (walkInList.body.data as Array<{ id: string; isWalkIn: boolean }>).find(
      (c) => c.isWalkIn,
    );
    expect(walkIn).toBeDefined();

    const walkInDeactivate = await request(app)
      .patch(`/api/v1/customers/${walkIn!.id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ isActive: false });
    expect(walkInDeactivate.status).toBe(409);

    const walkInCollect = await request(app)
      .post("/api/v1/customer-payments")
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({ customerId: walkIn!.id, paymentMethod: "CASH", generalAmount: 100 });
    expect(walkInCollect.status).toBe(400);

    // 2. Create Wholesale Customer with openingDue 5000 & enforce duplicate phone 409
    const uniquePhone = `017${String(Math.floor(10000000 + Math.random() * 89999999))}`;
    const custRes = await request(app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Rupali Telecom",
        phone: uniquePhone,
        customerType: "WHOLESALE",
        creditLimit: 25000,
        openingDue: 5000,
      });
    expect(custRes.status).toBe(201);
    const customerId = custRes.body.data.id as string;
    createdCustomerIds.push(customerId);
    expect(custRes.body.data.currentDue).toBe("5000.00");

    const dupPhoneRes = await request(app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Duplicate Phone Shop", phone: uniquePhone });
    expect(dupPhoneRes.status).toBe(409);

    // 3. Staff collects partial Baki (2000) via bKash with Idempotency-Key
    const idemKey = crypto.randomUUID();
    const collectRes = await request(app)
      .post("/api/v1/customer-payments")
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", idemKey)
      .send({
        customerId,
        paymentMethod: "BKASH",
        referenceNo: "TRX-BK500",
        generalAmount: 2000,
      });
    expect(collectRes.status).toBe(201);
    const paymentId = collectRes.body.data.id as string;
    createdPaymentIds.push(paymentId);
    expect(collectRes.body.data.amount).toBe("2000.00");
    expect(collectRes.body.data.receiptNo).toMatch(/^RCP-/);

    // Replay returns same 201 and does not double-subtract due
    const replayRes = await request(app)
      .post("/api/v1/customer-payments")
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", idemKey)
      .send({
        customerId,
        paymentMethod: "BKASH",
        referenceNo: "TRX-BK500",
        generalAmount: 2000,
      });
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.id).toBe(paymentId);

    const custAfterCollect = await db
      .select()
      .from(customersTable)
      .where(eq(customersTable.id, customerId));
    expect(custAfterCollect[0]!.currentDue).toBe("3000.00");

    // 4. Reject over-collection (> 3000)
    const overCollect = await request(app)
      .post("/api/v1/customer-payments")
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({ customerId, paymentMethod: "CASH", generalAmount: 3500 });
    expect(overCollect.status).toBe(400);

    // 5. Staff cannot void receipt (403); Owner with wrong password rejected (403); Owner with valid password voids and restores due to 5000.00
    const staffVoid = await request(app)
      .post(`/api/v1/customer-payments/${paymentId}/void`)
      .set("Authorization", `Bearer ${staffToken}`)
      .send({ reason: "Unauthorized attempt", password: "StaffPass#2026!" });
    expect(staffVoid.status).toBe(403);

    const badPwdVoid = await request(app)
      .post(`/api/v1/customer-payments/${paymentId}/void`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ reason: "Wrong bKash reference entered", password: "WrongPassword#1" });
    expect(badPwdVoid.status).toBe(403);
    expect(badPwdVoid.body.error.code).toBe("INVALID_PASSWORD");

    const ownerVoid = await request(app)
      .post(`/api/v1/customer-payments/${paymentId}/void`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ reason: "Wrong bKash reference entered", password: ownerPassword });
    expect(ownerVoid.status).toBe(200);
    expect(ownerVoid.body.data.status).toBe("VOIDED");

    const ledgerRes = await request(app)
      .get(`/api/v1/customers/${customerId}/ledger`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(ledgerRes.status).toBe(200);
    expect(ledgerRes.body.data.customer.currentDue).toBe("5000.00");
  });
});
