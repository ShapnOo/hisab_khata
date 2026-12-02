import crypto from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import sharp from "sharp";
import { eq, inArray } from "drizzle-orm";

let app: ReturnType<(typeof import("../../src/app.js"))["createApp"]>;
let db: (typeof import("../../src/config/database.js"))["db"];
let closeDatabasePool: (typeof import("../../src/config/database.js"))["closeDatabasePool"];
let categoriesTable: (typeof import("../../src/db/schema/index.js"))["categories"];
let productsTable: (typeof import("../../src/db/schema/index.js"))["products"];
let purchasesTable: (typeof import("../../src/db/schema/index.js"))["purchases"];
let supplierPaymentsTable: (typeof import("../../src/db/schema/index.js"))["supplierPayments"];
let suppliersTable: (typeof import("../../src/db/schema/index.js"))["suppliers"];
let stockMovementsTable: (typeof import("../../src/db/schema/index.js"))["stockMovements"];

let ownerEmail = "";
let ownerPassword = "";

const createdCategoryIds: string[] = [];
const createdProductIds: string[] = [];
const createdSupplierIds: string[] = [];
const createdPurchaseIds: string[] = [];
const createdPaymentIds: string[] = [];

describe("Slice 3 Integration: Multi-Item Stock-In, Attachment Security & Multi-Receive Payments", () => {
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
    categoriesTable = schemaMod.categories;
    productsTable = schemaMod.products;
    purchasesTable = schemaMod.purchases;
    supplierPaymentsTable = schemaMod.supplierPayments;
    suppliersTable = schemaMod.suppliers;
    stockMovementsTable = schemaMod.stockMovements;

    await seedCoreRbacAndOwner();
    app = createApp();
  });

  afterAll(async () => {
    if (createdPaymentIds.length > 0) {
      await db
        .delete(supplierPaymentsTable)
        .where(inArray(supplierPaymentsTable.id, createdPaymentIds));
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
    if (createdSupplierIds.length > 0) {
      await db.delete(suppliersTable).where(inArray(suppliersTable.id, createdSupplierIds));
    }
    for (const catId of [...createdCategoryIds].reverse()) {
      await db.delete(categoriesTable).where(eq(categoriesTable.id, catId));
    }
    await closeDatabasePool();
  });

  it("handles multi-item stock-in with sanitized PNG attachment, rejects spoofed HTML upload, and settles multiple receives in one payment voucher", async () => {
    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email: ownerEmail,
      password: ownerPassword,
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.accessToken as string;

    // 1. Create Supplier + 2 Products
    const supRes = await request(app)
      .post("/api/v1/suppliers")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Dhaka Wholesale Traders", phone: "01711000000" });
    expect(supRes.status).toBe(201);
    const supplierId = supRes.body.data.id as string;
    createdSupplierIds.push(supplierId);

    const p1Res = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Item Alpha", suggestedSinglePrice: 150, suggestedBulkPrice: 120 });
    const p2Res = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Item Beta", suggestedSinglePrice: 80, suggestedBulkPrice: 60 });
    const p1Id = p1Res.body.data.id as string;
    const p2Id = p2Res.body.data.id as string;
    createdProductIds.push(p1Id, p2Id);

    // 2. Reject spoofed .jpg containing XSS/HTML payload
    const fakeJpg = Buffer.from("<html><script>alert(1)</script></html>");
    const maliciousUpload = await request(app)
      .post("/api/v1/purchases")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .field(
        "payload",
        JSON.stringify({
          supplierId,
          purchaseDate: "2026-12-01",
          paidAmount: 0,
          items: [{ productId: p1Id, qty: 10, unitCost: 100 }],
        }),
      )
      .attach("attachments", fakeJpg, "spoofed.jpg");
    expect(maliciousUpload.status).toBe(400);
    expect(maliciousUpload.body.error.code).toBe("UNSUPPORTED_ATTACHMENT_TYPE");

    // 3. Create valid Receive #1 with 2 items + real PNG image (Due = 1000.00)
    const validPng = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 20, g: 120, b: 220 } },
    })
      .png()
      .toBuffer();

    const idemKey1 = crypto.randomUUID();
    const recv1Payload = {
      supplierId,
      purchaseDate: "2026-12-01",
      supplierInvoiceNo: "CH-101",
      paidAmount: 0,
      items: [
        { productId: p1Id, qty: 6, unitCost: 100 }, // 600
        { productId: p2Id, qty: 10, unitCost: 40 }, // 400 -> Total 1000
      ],
    };

    const recv1Res = await request(app)
      .post("/api/v1/purchases")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", idemKey1)
      .field("payload", JSON.stringify(recv1Payload))
      .attach("attachments", validPng, "challan-101.png");

    expect(recv1Res.status).toBe(201);
    const recv1Id = recv1Res.body.data.id as string;
    createdPurchaseIds.push(recv1Id);
    expect(recv1Res.body.data.totalAmount).toBe("1000.00");
    expect(recv1Res.body.data.dueAmount).toBe("1000.00");
    expect(recv1Res.body.data.attachments.length).toBe(1);

    const attachmentId = recv1Res.body.data.attachments[0].id as string;

    // 4. Verify unauthenticated download is blocked (401), authenticated has nosniff
    const unauthDownload = await request(app).get(
      `/api/v1/purchases/${recv1Id}/attachments/${attachmentId}`,
    );
    expect(unauthDownload.status).toBe(401);

    const authDownload = await request(app)
      .get(`/api/v1/purchases/${recv1Id}/attachments/${attachmentId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(authDownload.status).toBe(200);
    expect(authDownload.headers["x-content-type-options"]).toBe("nosniff");
    expect(authDownload.headers["cache-control"]).toBe("private, no-store");

    // 5. Idempotency replay returns cached 201 without double-adding stock
    const replayRes = await request(app)
      .post("/api/v1/purchases")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", idemKey1)
      .field("payload", JSON.stringify(recv1Payload))
      .attach("attachments", validPng, "challan-101.png");
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.id).toBe(recv1Id);

    const p1After = await db.select().from(productsTable).where(eq(productsTable.id, p1Id));
    expect(p1After[0]!.currentStock).toBe("6.000");

    // 6. Create Receive #2 (Due = 500.00) with updated Single & Wholesale sale prices -> Product price updates immediately
    const recv2Res = await request(app)
      .post("/api/v1/purchases")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        supplierId,
        purchaseDate: "2026-12-01",
        supplierInvoiceNo: "CH-102",
        paidAmount: 0,
        items: [
          {
            productId: p1Id,
            qty: 4,
            unitCost: 125,
            suggestedSinglePrice: 175,
            suggestedBulkPrice: 145,
          },
        ], // 500
      });
    expect(recv2Res.status).toBe(201);
    const recv2Id = recv2Res.body.data.id as string;
    createdPurchaseIds.push(recv2Id);

    // Verify Weighted Avg Cost AND latest receive price propagation to product:
    const p1Weighted = await db.select().from(productsTable).where(eq(productsTable.id, p1Id));
    expect(p1Weighted[0]!.currentStock).toBe("10.000");
    expect(p1Weighted[0]!.weightedAvgCost).toBe("110.00");
    expect(p1Weighted[0]!.latestPurchaseCost).toBe("125.00");
    expect(p1Weighted[0]!.suggestedSinglePrice).toBe("175.00");
    expect(p1Weighted[0]!.suggestedBulkPrice).toBe("145.00");

    // 7. Generate ONE supplier payment settling Receive #1 (1000) + Receive #2 (300) = 1300
    const payRes = await request(app)
      .post("/api/v1/supplier-payments")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        supplierId,
        paymentMethod: "BKASH",
        referenceNo: "TRX-8899",
        allocations: [
          { purchaseId: recv1Id, amount: 1000 },
          { purchaseId: recv2Id, amount: 300 },
        ],
      });
    expect(payRes.status).toBe(201);
    const paymentId = payRes.body.data.id as string;
    createdPaymentIds.push(paymentId);
    expect(payRes.body.data.amount).toBe("1300.00");
    expect(payRes.body.data.allocations.length).toBe(2);

    const ledgerRes = await request(app)
      .get(`/api/v1/suppliers/${supplierId}/ledger`)
      .set("Authorization", `Bearer ${token}`);
    expect(ledgerRes.status).toBe(200);
    expect(ledgerRes.body.data.supplier.currentPayable).toBe("200.00");
    expect(ledgerRes.body.data.unpaidReceives.length).toBe(1);
    expect(ledgerRes.body.data.unpaidReceives[0].dueAmount).toBe("200.00");

    // 8. Void the Multi-Receive payment voucher -> requires valid password, restores both receives and payable to 1500.00
    const badPwdVoid = await request(app)
      .post(`/api/v1/supplier-payments/${paymentId}/void`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reason: "Entered wrong bKash reference", password: "WrongPassword#1" });
    expect(badPwdVoid.status).toBe(403);
    expect(badPwdVoid.body.error.code).toBe("INVALID_PASSWORD");

    const voidPayRes = await request(app)
      .post(`/api/v1/supplier-payments/${paymentId}/void`)
      .set("Authorization", `Bearer ${token}`)
      .send({ reason: "Entered wrong bKash reference", password: ownerPassword });
    expect(voidPayRes.status).toBe(200);
    expect(voidPayRes.body.data.status).toBe("VOIDED");

    const ledgerAfterVoid = await request(app)
      .get(`/api/v1/suppliers/${supplierId}/ledger`)
      .set("Authorization", `Bearer ${token}`);
    expect(ledgerAfterVoid.body.data.supplier.currentPayable).toBe("1500.00");
    expect(ledgerAfterVoid.body.data.unpaidReceives.length).toBe(2);

    // 9. Category & Subcategory creation, assignment, and safe delete
    const catRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: `Mobile Acc ${Date.now()}` });
    expect(catRes.status).toBe(201);
    const parentCatId = catRes.body.data.id as string;
    createdCategoryIds.push(parentCatId);

    const subRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Fast Chargers", parentId: parentCatId });
    expect(subRes.status).toBe(201);
    const subCatId = subRes.body.data.id as string;
    createdCategoryIds.push(subCatId);

    const assignRes = await request(app)
      .patch(`/api/v1/products/${p1Id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ categoryId: parentCatId, subcategoryId: subCatId });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.subcategoryName).toBe("Fast Chargers");

    // Parent cannot be deleted while subcategory exists (409)
    const blockParentDel = await request(app)
      .delete(`/api/v1/categories/${parentCatId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(blockParentDel.status).toBe(409);

    // Deleting subcategory then parent succeeds cleanly and clears product reference
    const delSub = await request(app)
      .delete(`/api/v1/categories/${subCatId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(delSub.status).toBe(200);

    const delParent = await request(app)
      .delete(`/api/v1/categories/${parentCatId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(delParent.status).toBe(200);
  });
});
