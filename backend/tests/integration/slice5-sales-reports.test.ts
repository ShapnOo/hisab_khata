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
let customersTable: (typeof import("../../src/db/schema/index.js"))["customers"];
let salesTable: (typeof import("../../src/db/schema/index.js"))["sales"];
let saleReturnsTable: (typeof import("../../src/db/schema/index.js"))["saleReturns"];
let customerPaymentsTable: (typeof import("../../src/db/schema/index.js"))["customerPayments"];

let ownerEmail = "";
let ownerPassword = "";

const createdUserEmails: string[] = [];
const createdSaleIds: string[] = [];
const createdPurchaseIds: string[] = [];
const createdProductIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdSupplierIds: string[] = [];
const createdCustomerIds: string[] = [];

describe("Slice 5 Integration: Dual-Mode POS Sales, Price Variance, Credit Limit & Reports", () => {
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
    productsTable = schemaMod.products;
    stockMovementsTable = schemaMod.stockMovements;
    categoriesTable = schemaMod.categories;
    suppliersTable = schemaMod.suppliers;
    supplierPaymentsTable = schemaMod.supplierPayments;
    purchasesTable = schemaMod.purchases;
    customersTable = schemaMod.customers;
    salesTable = schemaMod.sales;
    saleReturnsTable = schemaMod.saleReturns;
    customerPaymentsTable = schemaMod.customerPayments;

    await seedCoreRbacAndOwner();
    app = createApp();
  });

  afterAll(async () => {
    if (createdSaleIds.length > 0) {
      await db.delete(saleReturnsTable).where(inArray(saleReturnsTable.saleId, createdSaleIds));
      await db.delete(customerPaymentsTable).where(inArray(customerPaymentsTable.saleId, createdSaleIds));
      await db.delete(salesTable).where(inArray(salesTable.id, createdSaleIds));
    }
    if (createdSupplierIds.length > 0) {
      await db
        .delete(supplierPaymentsTable)
        .where(inArray(supplierPaymentsTable.supplierId, createdSupplierIds));
    }
    if (createdPurchaseIds.length > 0) {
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
    await closeDatabasePool();
  });

  it("handles dual-mode sales, manual price variance, credit limit override, idempotency, staff cost-hiding, reports & void reversal", async () => {
    const ownerLogin = await request(app).post("/api/v1/auth/login").send({
      email: ownerEmail,
      password: ownerPassword,
    });
    expect(ownerLogin.status).toBe(200);
    const ownerToken = ownerLogin.body.data.accessToken as string;

    // Create a STAFF user
    const staffEmail = `staff.slice5.${Date.now()}@hisabkhata.local`;
    createdUserEmails.push(staffEmail);
    await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "POS Cashier",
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

    // Setup category, supplier, product, stock-in (20 pcs @ cost 500, single 800, bulk 650)
    const catRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: `S5 Cat ${Date.now()}` });
    const categoryId = catRes.body.data.id as string;
    createdCategoryIds.push(categoryId);

    const supRes = await request(app)
      .post("/api/v1/suppliers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: `S5 Supplier ${Date.now()}`, phone: `017${String(Date.now()).slice(-8)}` });
    const supplierId = supRes.body.data.id as string;
    createdSupplierIds.push(supplierId);

    const prodRes = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: `S5 Test Adapter ${Date.now()}`,
        categoryId,
        unitLabel: "piece",
        suggestedSinglePrice: 800,
        suggestedBulkPrice: 650,
      });
    const productId = prodRes.body.data.id as string;
    createdProductIds.push(productId);

    const purRes = await request(app)
      .post("/api/v1/purchases")
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .field(
        "payload",
        JSON.stringify({
          supplierId,
          purchaseDate: "2026-12-01",
          paidAmount: 10000,
          paymentMethod: "CASH",
          items: [
            {
              productId,
              qty: 20,
              unitCost: 500,
              suggestedSinglePrice: 800,
              suggestedBulkPrice: 650,
            },
          ],
        })
      );
    expect(purRes.status).toBe(201);
    createdPurchaseIds.push(purRes.body.data.id);

    // Create customer with credit limit 1000
    const custRes = await request(app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: `S5 Buyer ${Date.now()}`,
        phone: `018${String(Date.now()).slice(-8)}`,
        customerType: "WHOLESALE",
        creditLimit: 1000,
      });
    expect(custRes.status).toBe(201);
    const customerId = custRes.body.data.id as string;
    createdCustomerIds.push(customerId);

    // 1. Walk-in Customer cannot buy on Baki
    const walkInList = await request(app)
      .get("/api/v1/customers?search=Walk-in")
      .set("Authorization", `Bearer ${staffToken}`);
    const walkIn = (walkInList.body.data as Array<{ id: string; isWalkIn: boolean }>).find(
      (c) => c.isWalkIn
    );
    expect(walkIn).toBeDefined();

    const walkInBakiRes = await request(app)
      .post("/api/v1/sales")
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerId: walkIn!.id,
        defaultSaleMode: "SINGLE",
        paidAmount: 0,
        items: [{ productId, saleMode: "SINGLE", qty: 1, unitPrice: 800 }],
      });
    expect(walkInBakiRes.status).toBe(400);

    // 2. Credit limit exceeded without override -> 409
    const creditConflictRes = await request(app)
      .post("/api/v1/sales")
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerId,
        defaultSaleMode: "BULK",
        paidAmount: 0,
        items: [{ productId, saleMode: "BULK", qty: 3, unitPrice: 600 }], // due 1800 > 1000
      });
    expect(creditConflictRes.status).toBe(409);

    // 3. Owner creates Dual-Mode Wholesale Sale with credit override + manual unitPrice below suggested (600 vs 650) + idempotency
    const saleIdemKey = crypto.randomUUID();
    const salePayload = {
      customerId,
      defaultSaleMode: "BULK",
      discountAmount: 100,
      paidAmount: 500,
      paymentMethod: "CASH",
      overrideCreditLimit: true,
      items: [{ productId, saleMode: "BULK", qty: 3, unitPrice: 600 }], // subtotal 1800, net 1700, paid 500, due 1200
    };

    const saleRes = await request(app)
      .post("/api/v1/sales")
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", saleIdemKey)
      .send(salePayload);
    expect(saleRes.status).toBe(201);
    const saleId = saleRes.body.data.id as string;
    createdSaleIds.push(saleId);

    expect(saleRes.body.data.totalAmount).toBe("1700.00");
    expect(saleRes.body.data.paidAmount).toBe("500.00");
    expect(saleRes.body.data.dueAmount).toBe("1200.00");
    expect(saleRes.body.data.paymentStatus).toBe("PARTIAL");
    expect(saleRes.body.data.creditLimitOverridden).toBe(true);
    expect(saleRes.body.data.items[0].isBelowSuggested).toBe(true);
    expect(saleRes.body.data.items[0].unitCostSnapshot).toBe("500.00");

    // Idempotency replay
    const replayRes = await request(app)
      .post("/api/v1/sales")
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("Idempotency-Key", saleIdemKey)
      .send(salePayload);
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.id).toBe(saleId);

    // Verify stock deducted (20 - 3 = 17)
    const prodAfterSale = await db
      .select({ currentStock: productsTable.currentStock })
      .from(productsTable)
      .where(eq(productsTable.id, productId));
    expect(prodAfterSale[0]!.currentStock).toBe("17.000");

    // 4. Staff cannot see cost snapshot or profit report
    const staffSaleDetail = await request(app)
      .get(`/api/v1/sales/${saleId}`)
      .set("Authorization", `Bearer ${staffToken}`);
    expect(staffSaleDetail.status).toBe(200);
    expect(staffSaleDetail.body.data.items[0].unitCostSnapshot).toBeUndefined();

    const staffReportRes = await request(app)
      .get("/api/v1/reports/profit-variance")
      .set("Authorization", `Bearer ${staffToken}`);
    expect(staffReportRes.status).toBe(403);

    // 5. Owner views Dashboard & Profit Variance Report
    const dashRes = await request(app)
      .get("/api/v1/reports/dashboard")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(dashRes.status).toBe(200);
    expect(Number(dashRes.body.data.todayBulkSales)).toBeGreaterThanOrEqual(1700);

    const reportRes = await request(app)
      .get("/api/v1/reports/profit-variance")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.variances.some((v: { saleId: string }) => v.saleId === saleId)).toBe(true);

    // 5b. Partial Return (1 of 3 units @ 600 -> stock 17->18, total 1700->1100, due 1200->600)
    const saleItemId = saleRes.body.data.items[0].id as string;
    const returnRes = await request(app)
      .post(`/api/v1/sales/${saleId}/return`)
      .set("Authorization", `Bearer ${staffToken}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        reason: "Customer returned 1 unit",
        items: [{ saleItemId, returnQty: 1 }],
      });
    expect(returnRes.status).toBe(200);
    expect(returnRes.body.data.totalAmount).toBe("1100.00");
    expect(returnRes.body.data.dueAmount).toBe("600.00");
    expect(returnRes.body.data.items[0].qty).toBe("2.000");

    // 6. Void Sale restores stock (18 -> 20) and reverses customer Baki due (600 -> 0)
    const voidRes = await request(app)
      .post(`/api/v1/sales/${saleId}/void`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ reason: "Customer cancelled wholesale order" });
    expect(voidRes.status).toBe(200);
    expect(voidRes.body.data.status).toBe("VOIDED");

    const prodAfterVoid = await db
      .select({ currentStock: productsTable.currentStock })
      .from(productsTable)
      .where(eq(productsTable.id, productId));
    expect(prodAfterVoid[0]!.currentStock).toBe("20.000");

    const custAfterVoid = await db
      .select({ currentDue: customersTable.currentDue })
      .from(customersTable)
      .where(eq(customersTable.id, customerId));
    expect(custAfterVoid[0]!.currentDue).toBe("0.00");
  });
});
