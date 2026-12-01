import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { inArray } from "drizzle-orm";

let app: ReturnType<(typeof import("../../src/app.js"))["createApp"]>;
let db: (typeof import("../../src/config/database.js"))["db"];
let closeDatabasePool: (typeof import("../../src/config/database.js"))["closeDatabasePool"];
let usersTable: (typeof import("../../src/db/schema/index.js"))["users"];
let brandsTable: (typeof import("../../src/db/schema/index.js"))["brands"];
let productsTable: (typeof import("../../src/db/schema/index.js"))["products"];
let categoriesTable: (typeof import("../../src/db/schema/index.js"))["categories"];

let ownerEmail = "";
let ownerPassword = "";

const createdUserEmails: string[] = [];
const createdBrandIds: string[] = [];
const createdProductIds: string[] = [];
const createdCategoryIds: string[] = [];

describe("Slice 2 Integration: Categories, Products & Cost Confidentiality", () => {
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
    brandsTable = schemaMod.brands;
    productsTable = schemaMod.products;
    categoriesTable = schemaMod.categories;

    await seedCoreRbacAndOwner();
    app = createApp();
  });

  afterAll(async () => {
    if (createdProductIds.length > 0) {
      await db.delete(productsTable).where(inArray(productsTable.id, createdProductIds));
    }
    if (createdBrandIds.length > 0) {
      await db.delete(brandsTable).where(inArray(brandsTable.id, createdBrandIds));
    }
    if (createdCategoryIds.length > 0) {
      await db.delete(categoriesTable).where(inArray(categoriesTable.id, createdCategoryIds));
    }
    if (createdUserEmails.length > 0) {
      await db.delete(usersTable).where(inArray(usersTable.email, createdUserEmails));
    }
    await closeDatabasePool();
  });

  it("creates categories and piece-based products with auto-SKU, strips cost for STAFF, and blocks unauthorized writes", async () => {
    const ownerLogin = await request(app).post("/api/v1/auth/login").send({
      email: ownerEmail,
      password: ownerPassword,
    });
    expect(ownerLogin.status).toBe(200);
    const ownerToken = ownerLogin.body.data.accessToken as string;

    // Create Staff user to verify cost stripping and RBAC
    const staffEmail = `staff.slice2.${Date.now()}@hisabkhata.local`;
    createdUserEmails.push(staffEmail);
    await request(app)
      .post("/api/v1/users")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Staff Viewer",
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

    // 1. Create Category as Owner
    const catRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: `Accessories-${Date.now()}` });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.data.id as string;
    createdCategoryIds.push(categoryId);

    // 1b. Create Brand as Owner
    const brandRes = await request(app)
      .post("/api/v1/brands")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: `Brand-${Date.now()}` });
    expect(brandRes.status).toBe(201);
    const brandId = brandRes.body.data.id as string;
    createdBrandIds.push(brandId);

    // 2. Reject mass-assignment of currentStock
    const badProductRes = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Tampered Product",
        suggestedSinglePrice: 100,
        suggestedBulkPrice: 80,
        currentStock: 999,
      });
    expect(badProductRes.status).toBe(422);

    // 3. Create Product with auto SKU & Barcode + optional Bengali name and Brand
    const prodRes = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Fast USB-C Cable",
        nameBn: "ফাস্ট ইউএসবি-সি ক্যাবল",
        categoryId,
        brandId,
        unitLabel: "pc",
        suggestedSinglePrice: 250,
        suggestedBulkPrice: 180,
        reorderLevel: 10,
      });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.id as string;
    createdProductIds.push(productId);
    expect(prodRes.body.data.sku).toMatch(/^HK-[A-F0-9]{6}$/);
    expect(prodRes.body.data.barcode).toMatch(/^\d{7,8}$/);
    expect(prodRes.body.data.nameBn).toBe("ফাস্ট ইউএসবি-সি ক্যাবল");
    expect(prodRes.body.data.brandId).toBe(brandId);
    expect(prodRes.body.data.weightedAvgCost).toBe("0.00");

    // 3b. SKU and Barcode cannot be modified after creation (422)
    const mutateSkuAttempt = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ sku: "HK-HACK99" });
    expect(mutateSkuAttempt.status).toBe(422);

    // 4. Staff cannot create or update products (403)
    const staffCreateAttempt = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${staffToken}`)
      .send({
        name: "Unauthorized Item",
        suggestedSinglePrice: 50,
        suggestedBulkPrice: 40,
      });
    expect(staffCreateAttempt.status).toBe(403);

    // 5. Staff can read products, and purchase cost fields are strictly omitted
    const staffReadRes = await request(app)
      .get(`/api/v1/products/${productId}`)
      .set("Authorization", `Bearer ${staffToken}`);
    expect(staffReadRes.status).toBe(200);
    expect(staffReadRes.body.data.suggestedSinglePrice).toBe("250.00");
    expect(staffReadRes.body.data.suggestedBulkPrice).toBe("180.00");
    expect(staffReadRes.body.data.weightedAvgCost).toBeUndefined();
    expect(staffReadRes.body.data.latestPurchaseCost).toBeUndefined();

    // 6. Owner updates suggested prices cleanly
    const patchRes = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ suggestedBulkPrice: 175 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.suggestedBulkPrice).toBe("175.00");
  });
});
