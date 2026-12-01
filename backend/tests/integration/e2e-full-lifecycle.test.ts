import crypto from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import sharp from "sharp";
import { eq, inArray } from "drizzle-orm";

let app: ReturnType<(typeof import("../../src/app.js"))["createApp"]>;
let db: (typeof import("../../src/config/database.js"))["db"];
let closeDatabasePool: (typeof import("../../src/config/database.js"))["closeDatabasePool"];
let usersTable: (typeof import("../../src/db/schema/index.js"))["users"];
let rolesTable: (typeof import("../../src/db/schema/index.js"))["roles"];
let brandsTable: (typeof import("../../src/db/schema/index.js"))["brands"];
let categoriesTable: (typeof import("../../src/db/schema/index.js"))["categories"];
let productsTable: (typeof import("../../src/db/schema/index.js"))["products"];
let stockMovementsTable: (typeof import("../../src/db/schema/index.js"))["stockMovements"];
let suppliersTable: (typeof import("../../src/db/schema/index.js"))["suppliers"];
let supplierPaymentsTable: (typeof import("../../src/db/schema/index.js"))["supplierPayments"];
let purchasesTable: (typeof import("../../src/db/schema/index.js"))["purchases"];
let customersTable: (typeof import("../../src/db/schema/index.js"))["customers"];
let customerPaymentsTable: (typeof import("../../src/db/schema/index.js"))["customerPayments"];
let salesTable: (typeof import("../../src/db/schema/index.js"))["sales"];
let saleReturnsTable: (typeof import("../../src/db/schema/index.js"))["saleReturns"];

let ownerEmail = "";
let ownerPassword = "";

const createdUserIds: string[] = [];
const createdRoleIds: string[] = [];
const createdSaleIds: string[] = [];
const createdPurchaseIds: string[] = [];
const createdProductIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdBrandIds: string[] = [];
const createdSupplierIds: string[] = [];
const createdCustomerIds: string[] = [];

describe("Full Business Lifecycle E2E: Catalog -> Stock-In (Other Cost) -> Supplier Payment -> Dual POS -> Return -> Baki -> Reports -> Custom Roles", () => {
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
    rolesTable = schemaMod.roles;
    brandsTable = schemaMod.brands;
    categoriesTable = schemaMod.categories;
    productsTable = schemaMod.products;
    stockMovementsTable = schemaMod.stockMovements;
    suppliersTable = schemaMod.suppliers;
    supplierPaymentsTable = schemaMod.supplierPayments;
    purchasesTable = schemaMod.purchases;
    customersTable = schemaMod.customers;
    customerPaymentsTable = schemaMod.customerPayments;
    salesTable = schemaMod.sales;
    saleReturnsTable = schemaMod.saleReturns;

    await seedCoreRbacAndOwner();
    app = createApp();
  });

  afterAll(async () => {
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
    if (createdBrandIds.length > 0) {
      await db.delete(brandsTable).where(inArray(brandsTable.id, createdBrandIds));
    }
    if (createdSupplierIds.length > 0) {
      await db.delete(suppliersTable).where(inArray(suppliersTable.id, createdSupplierIds));
    }
    if (createdCustomerIds.length > 0) {
      await db.delete(customersTable).where(inArray(customersTable.id, createdCustomerIds));
    }
    if (createdUserIds.length > 0) {
      await db.delete(usersTable).where(inArray(usersTable.id, createdUserIds));
    }
    if (createdRoleIds.length > 0) {
      await db.delete(rolesTable).where(inArray(rolesTable.id, createdRoleIds));
    }
    await closeDatabasePool();
  });

  it("executes the full lifecycle cleanly with zero financial or stock drift", async () => {
    const ts = Date.now();
    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email: ownerEmail,
      password: ownerPassword,
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.accessToken as string;

    // 1. Custom Role + User Assignment
    const roleCode = `E2E_AUDITOR_${String(ts).slice(-5)}`;
    const roleRes = await request(app)
      .post("/api/v1/roles")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: `E2E Auditor ${ts}`,
        code: roleCode,
        description: "Temporary E2E role",
        permissionKeys: ["reports:dashboard", "reports:view_profit"],
      });
    expect(roleRes.status).toBe(201);
    const roleId = roleRes.body.data.id as string;
    createdRoleIds.push(roleId);

    const userRes = await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "E2E Auditor User",
        email: `e2e.auditor.${ts}@hisabkhata.local`,
        password: "StrongPassword#2026",
        roleCode,
        mustChangePassword: false,
      });
    expect(userRes.status).toBe(201);
    createdUserIds.push(userRes.body.data.id);

    // 2. Brand, Category, Subcategory & Product
    const brandRes = await request(app)
      .post("/api/v1/brands")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: `E2E Brand ${ts}` });
    expect(brandRes.status).toBe(201);
    const brandId = brandRes.body.data.id as string;
    createdBrandIds.push(brandId);

    const catRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: `E2E Cat ${ts}` });
    expect(catRes.status).toBe(201);
    const catId = catRes.body.data.id as string;
    createdCategoryIds.push(catId);

    const subRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: `E2E Sub ${ts}`, parentId: catId });
    expect(subRes.status).toBe(201);
    const subId = subRes.body.data.id as string;
    createdCategoryIds.unshift(subId);

    const prodRes = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: `E2E Power Bank ${ts}`,
        brandId,
        categoryId: catId,
        subcategoryId: subId,
        suggestedSinglePrice: 1200,
        suggestedBulkPrice: 1000,
      });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.id as string;
    createdProductIds.push(productId);
    expect(prodRes.body.data.sku).toBeTruthy();
    expect(prodRes.body.data.barcode).toBeTruthy();

    // 3. Supplier + Stock-In Receive (with PNG attachment + Other Costing 250 + Latest Price Auto-Update)
    const supRes = await request(app)
      .post("/api/v1/suppliers")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: `E2E Supplier ${ts}`, phone: `017${String(ts).slice(-8)}` });
    expect(supRes.status).toBe(201);
    const supplierId = supRes.body.data.id as string;
    createdSupplierIds.push(supplierId);

    const pngBuf = await sharp({
      create: { width: 8, height: 8, channels: 3, background: { r: 10, g: 100, b: 200 } },
    })
      .png()
      .toBuffer();

    const purRes = await request(app)
      .post("/api/v1/purchases")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .field(
        "payload",
        JSON.stringify({
          supplierId,
          purchaseDate: "2026-12-01",
          otherCostAmount: 250,
          otherCostNote: "Van fare & labor",
          paidAmount: 2000, // Total 10*700 = 7000, Due = 5000
          paymentMethod: "CASH",
          items: [
            {
              productId,
              qty: 10,
              unitCost: 700,
              suggestedSinglePrice: 1300,
              suggestedBulkPrice: 1050,
            },
          ],
        }),
      )
      .attach("attachments", pngBuf, "challan.png");
    expect(purRes.status).toBe(201);
    const purchaseId = purRes.body.data.id as string;
    createdPurchaseIds.push(purchaseId);
    expect(purRes.body.data.otherCostAmount).toBe("250.00");
    expect(purRes.body.data.dueAmount).toBe("5000.00");

    // Verify product prices updated from latest receive
    const prodCheck = await db
      .select()
      .from(productsTable)
      .where(eq(productsTable.id, productId));
    expect(prodCheck[0]!.currentStock).toBe("10.000");
    expect(prodCheck[0]!.suggestedSinglePrice).toBe("1300.00");
    expect(prodCheck[0]!.suggestedBulkPrice).toBe("1050.00");

    // 4. Supplier Payment (settle remaining 5000 due)
    const supPayRes = await request(app)
      .post("/api/v1/supplier-payments")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        supplierId,
        paymentMethod: "BKASH",
        allocations: [{ purchaseId, amount: 5000 }],
      });
    expect(supPayRes.status).toBe(201);

    // 5. Customer + Dual-Mode POS Sale (Wholesale 4 pcs @ manual price 1000 = 4000, Paid 1500, Due 2500)
    const custRes = await request(app)
      .post("/api/v1/customers")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: `E2E Buyer ${ts}`,
        phone: `019${String(ts).slice(-8)}`,
        customerType: "WHOLESALE",
        creditLimit: 10000,
      });
    expect(custRes.status).toBe(201);
    const customerId = custRes.body.data.id as string;
    createdCustomerIds.push(customerId);

    const saleRes = await request(app)
      .post("/api/v1/sales")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerId,
        defaultSaleMode: "BULK",
        paidAmount: 1500,
        paymentMethod: "CASH",
        items: [{ productId, saleMode: "BULK", qty: 4, unitPrice: 1000 }],
      });
    expect(saleRes.status).toBe(201);
    const saleId = saleRes.body.data.id as string;
    createdSaleIds.push(saleId);
    const saleItemId = saleRes.body.data.items[0].id as string;

    // 6. Customer Partial Return (1 pc @ 1000 -> Stock 6->7, Total 4000->3000, Due 2500->1500)
    const retRes = await request(app)
      .post(`/api/v1/sales/${saleId}/return`)
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", `e2e-return-${Date.now()}`)
      .send({
        reason: "E2E return 1 pc",
        items: [{ saleItemId, returnQty: 1 }],
      });
    expect(retRes.status).toBe(200);
    expect(retRes.body.data.dueAmount).toBe("1500.00");

    // 7. Collect Remaining 1500 Baki from Customer
    const bakiRes = await request(app)
      .post("/api/v1/customer-payments")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerId,
        paymentMethod: "NAGAD",
        allocations: [{ saleId, amount: 1500 }],
      });
    expect(bakiRes.status).toBe(201);

    // 8. Business Reports Endpoint (P&L, Bill-Wise, Purchase with Other Cost, Stock Valuation)
    const bizRes = await request(app)
      .get("/api/v1/reports/business")
      .set("Authorization", `Bearer ${token}`);
    expect(bizRes.status).toBe(200);
    expect(Number(bizRes.body.data.totalPurchaseOtherCost)).toBeGreaterThanOrEqual(250);
    expect(
      bizRes.body.data.billWiseProfitRows.some((b: { saleId: string }) => b.saleId === saleId),
    ).toBe(true);
    expect(
      bizRes.body.data.purchaseRows.some((p: { purchaseId: string }) => p.purchaseId === purchaseId),
    ).toBe(true);
  });
});
