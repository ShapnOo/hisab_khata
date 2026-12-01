import crypto from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { eq, inArray } from "drizzle-orm";

let app: ReturnType<(typeof import("../../src/app.js"))["createApp"]>;
let db: (typeof import("../../src/config/database.js"))["db"];
let closeDatabasePool: (typeof import("../../src/config/database.js"))["closeDatabasePool"];
let usersTable: (typeof import("../../src/db/schema/index.js"))["users"];
let productsTable: (typeof import("../../src/db/schema/index.js"))["products"];
let stockMovementsTable: (typeof import("../../src/db/schema/index.js"))["stockMovements"];
let categoriesTable: (typeof import("../../src/db/schema/index.js"))["categories"];
let suppliersTable: (typeof import("../../src/db/schema/index.js"))["suppliers"];
let supplierPaymentsTable: (typeof import("../../src/db/schema/index.js"))["supplierPayments"];
let purchasesTable: (typeof import("../../src/db/schema/index.js"))["purchases"];
let purchaseReturnsTable: (typeof import("../../src/db/schema/index.js"))["purchaseReturns"];
let customersTable: (typeof import("../../src/db/schema/index.js"))["customers"];
let customerPaymentsTable: (typeof import("../../src/db/schema/index.js"))["customerPayments"];
let salesTable: (typeof import("../../src/db/schema/index.js"))["sales"];
let saleReturnsTable: (typeof import("../../src/db/schema/index.js"))["saleReturns"];

let ownerEmail = "";
let ownerPassword = "";

const createdUserEmails: string[] = [];
const createdSaleIds: string[] = [];
const createdPurchaseIds: string[] = [];
const createdProductIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdSupplierIds: string[] = [];
const createdCustomerIds: string[] = [];

describe("Audit Remediation Integration Tests", () => {
  beforeAll(async () => {
    process.env.NODE_ENV = "test";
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
    productsTable = schemaMod.products;
    stockMovementsTable = schemaMod.stockMovements;
    categoriesTable = schemaMod.categories;
    suppliersTable = schemaMod.suppliers;
    supplierPaymentsTable = schemaMod.supplierPayments;
    purchasesTable = schemaMod.purchases;
    purchaseReturnsTable = schemaMod.purchaseReturns;
    customersTable = schemaMod.customers;
    customerPaymentsTable = schemaMod.customerPayments;
    salesTable = schemaMod.sales;
    saleReturnsTable = schemaMod.saleReturns;

    await seedCoreRbacAndOwner();
    app = createApp();
  });

  afterAll(async () => {
    try {
      if (createdCustomerIds.length > 0) {
        await db
          .delete(customerPaymentsTable)
          .where(inArray(customerPaymentsTable.customerId, createdCustomerIds));
      }
      if (createdSaleIds.length > 0) {
        await db.delete(saleReturnsTable).where(inArray(saleReturnsTable.saleId, createdSaleIds));
        await db.delete(salesTable).where(inArray(salesTable.id, createdSaleIds));
      }
      if (createdSupplierIds.length > 0) {
        await db
          .delete(supplierPaymentsTable)
          .where(inArray(supplierPaymentsTable.supplierId, createdSupplierIds));
      }
      if (createdPurchaseIds.length > 0) {
        await db
          .delete(purchaseReturnsTable)
          .where(inArray(purchaseReturnsTable.purchaseId, createdPurchaseIds));
        await db.delete(purchasesTable).where(inArray(purchasesTable.id, createdPurchaseIds));
      }
      if (createdProductIds.length > 0) {
        await db
          .delete(stockMovementsTable)
          .where(inArray(stockMovementsTable.productId, createdProductIds));
        await db.delete(productsTable).where(inArray(productsTable.id, createdProductIds));
      }
      if (createdCategoryIds.length > 0) {
        await db.delete(categoriesTable).where(inArray(categoriesTable.id, createdCategoryIds));
      }
      if (createdSupplierIds.length > 0) {
        await db.delete(suppliersTable).where(inArray(suppliersTable.id, createdSupplierIds));
      }
      if (createdCustomerIds.length > 0) {
        await db.delete(customersTable).where(inArray(customersTable.id, createdCustomerIds));
      }
      if (createdUserEmails.length > 0) {
        await db.delete(usersTable).where(inArray(usersTable.email, createdUserEmails));
      }
    } finally {
      await closeDatabasePool();
    }
  });

  it("enforces weightedAvgCost reversal on purchase void, minSinglePrice, and STAFF full-return RBAC", async () => {
    const ownerLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: ownerEmail, password: ownerPassword });
    expect(ownerLogin.status).toBe(200);
    const ownerToken = ownerLogin.body.data.accessToken as string;

    // Create a STAFF user
    const staffEmail = `audit_staff_${Date.now()}@hisabkhata.local`;
    createdUserEmails.push(staffEmail);

    const createUserRes = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Audit Staff",
        email: staffEmail,
        password: "StaffPass#2026!",
        roleCode: "STAFF",
        mustChangePassword: false,
      });
    expect(createUserRes.status).toBe(201);

    const staffLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: staffEmail, password: "StaffPass#2026!" });
    expect(staffLogin.status).toBe(200);
    const staffToken = staffLogin.body.data.accessToken as string;

    // Create category, supplier, customer, and product with minSinglePrice
    const catRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: `AuditCat_${Date.now()}` });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.data.id as string;
    createdCategoryIds.push(categoryId);

    const uniqueDigits = String(Date.now()).slice(-8);
    const supRes = await request(app)
      .post("/api/v1/suppliers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: `AuditSup_${Date.now()}`, phone: `017${uniqueDigits}` });
    expect(supRes.status).toBe(201);
    const supplierId = supRes.body.data.id as string;
    createdSupplierIds.push(supplierId);

    const custRes = await request(app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: `AuditCust_${Date.now()}`, phone: `018${uniqueDigits}`, customerType: "RETAIL" });
    expect(custRes.status).toBe(201);
    const customerId = custRes.body.data.id as string;
    createdCustomerIds.push(customerId);

    const prodRes = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        categoryId,
        name: "Audit Test Product",
        unitLabel: "pc",
        suggestedSinglePrice: 200,
        suggestedBulkPrice: 180,
        minSinglePrice: 150,
        minBulkPrice: 140,
        reorderLevel: 2,
      });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.id as string;
    createdProductIds.push(productId);

    // 1. Purchase 10 units @ 100, then void -> weightedAvgCost must return to 0.00
    const p1Res = await request(app)
      .post("/api/v1/purchases")
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .field(
        "payload",
        JSON.stringify({
          supplierId,
          purchaseDate: "2026-12-01",
          paidAmount: "0",
          items: [{ productId, qty: "10", unitCost: "100" }],
        }),
      );
    expect(p1Res.status).toBe(201);
    const p1Id = p1Res.body.data.id as string;
    createdPurchaseIds.push(p1Id);

    const [prodAfterP1] = await db
      .select({ weightedAvgCost: productsTable.weightedAvgCost })
      .from(productsTable)
      .where(eq(productsTable.id, productId));
    expect(prodAfterP1?.weightedAvgCost).toBe("100.00");

    const voidP1 = await request(app)
      .post(`/api/v1/purchases/${p1Id}/void`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ reason: "Wrong entry" });
    expect(voidP1.status).toBe(200);

    const [prodAfterVoid] = await db
      .select({
        currentStock: productsTable.currentStock,
        weightedAvgCost: productsTable.weightedAvgCost,
      })
      .from(productsTable)
      .where(eq(productsTable.id, productId));
    expect(Number(prodAfterVoid?.currentStock)).toBe(0);
    expect(prodAfterVoid?.weightedAvgCost).toBe("0.00");

    // 2. Re-purchase 5 units @ 120 for sale tests
    const p2Res = await request(app)
      .post("/api/v1/purchases")
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .field(
        "payload",
        JSON.stringify({
          supplierId,
          purchaseDate: "2026-12-01",
          paidAmount: "600",
          items: [{ productId, qty: "5", unitCost: "120" }],
        }),
      );
    expect(p2Res.status).toBe(201);
    createdPurchaseIds.push(p2Res.body.data.id as string);

    // 3. STAFF cannot sell below minSinglePrice (150.00)
    const belowMinSale = await request(app)
      .post("/api/v1/sales")
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerId,
        defaultSaleMode: "SINGLE",
        paidAmount: "100",
        items: [{ productId, saleMode: "SINGLE", qty: "1", unitPrice: "100" }],
      });
    expect(belowMinSale.status).toBe(400);
    expect(belowMinSale.body.error.code).toBe("PRICE_BELOW_MINIMUM");

    // 4. STAFF sells at valid price, then attempts full return -> must get 403 FORBIDDEN (needs SALES_VOID)
    const validSale = await request(app)
      .post("/api/v1/sales")
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerId,
        defaultSaleMode: "SINGLE",
        paidAmount: "200",
        items: [{ productId, saleMode: "SINGLE", qty: "1", unitPrice: "200" }],
      });
    expect(validSale.status).toBe(201);
    const saleId = validSale.body.data.id as string;
    const saleItemId = validSale.body.data.items[0].id as string;
    createdSaleIds.push(saleId);

    const staffFullReturn = await request(app)
      .post(`/api/v1/sales/${saleId}/return`)
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        reason: "Unauthorized full return",
        items: [{ saleItemId, returnQty: "1" }],
      });
    expect(staffFullReturn.status).toBe(403);

    // 5. Return endpoint requires Idempotency-Key and replays cleanly
    const missingIdemReturn = await request(app)
      .post(`/api/v1/sales/${saleId}/return`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        reason: "Missing key",
        items: [{ saleItemId, returnQty: "1" }],
      });
    expect(missingIdemReturn.status).toBe(400);

    const idemKey = crypto.randomUUID();
    const ownerFullReturn1 = await request(app)
      .post(`/api/v1/sales/${saleId}/return`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", idemKey)
      .send({
        reason: "Owner full return",
        items: [{ saleItemId, returnQty: "1" }],
      });
    expect(ownerFullReturn1.status).toBe(200);

    const ownerFullReturn2 = await request(app)
      .post(`/api/v1/sales/${saleId}/return`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", idemKey)
      .send({
        reason: "Owner full return",
        items: [{ saleItemId, returnQty: "1" }],
      });
    expect(ownerFullReturn2.status).toBe(200);
    expect(ownerFullReturn2.body.data.status).toBe("VOIDED");

    // 6. Supplier Stock Return (partial return 2 of 5 units on p2 -> stock 5->3, total 600->360)
    const p2Id = p2Res.body.data.id as string;
    const p2ItemId = p2Res.body.data.items[0].id as string;
    const purRetKey = crypto.randomUUID();
    const purRetRes1 = await request(app)
      .post(`/api/v1/purchases/${p2Id}/return`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", purRetKey)
      .send({
        reason: "Damaged units returned to supplier",
        items: [{ purchaseItemId: p2ItemId, returnQty: 2 }],
      });
    expect(purRetRes1.status).toBe(200);
    expect(purRetRes1.body.data.totalAmount).toBe("360.00");
    expect(purRetRes1.body.data.returns.length).toBe(1);

    const [prodAfterPurRet] = await db
      .select({ currentStock: productsTable.currentStock })
      .from(productsTable)
      .where(eq(productsTable.id, productId));
    expect(Number(prodAfterPurRet?.currentStock)).toBe(3);

    const purRetRes2 = await request(app)
      .post(`/api/v1/purchases/${p2Id}/return`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", purRetKey)
      .send({
        reason: "Damaged units returned to supplier",
        items: [{ purchaseItemId: p2ItemId, returnQty: 2 }],
      });
    expect(purRetRes2.status).toBe(200);
    expect(purRetRes2.body.data.totalAmount).toBe("360.00");
  });

  it("enforces login rate limiting (429 + Retry-After) when enabled", async () => {
    const rateEmail = `ratelimit_${Date.now()}@hisabkhata.local`;
    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .set("x-test-enforce-rate-limit", "true")
        .send({ email: rateEmail, password: "WrongPassword#1" });
      expect(res.status).toBe(401);
    }

    const blocked = await request(app)
      .post("/api/v1/auth/login")
      .set("x-test-enforce-rate-limit", "true")
      .send({ email: rateEmail, password: "WrongPassword#1" });
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
  });
});
