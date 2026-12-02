import sharp from "sharp";
import { eq } from "drizzle-orm";
import { db, pool } from "../../config/database.js";
import {
  billSubmissionPurchases,
  billSubmissions,
  categories,
  products,
  purchaseAttachments,
  purchaseItems,
  purchases,
  suppliers,
  users,
} from "../schema/index.js";
import { savePrivateFile } from "../../infrastructure/storage/localStorage.provider.js";

async function createMockGatepassPng(): Promise<Buffer> {
  const svg = `
  <svg width="900" height="620" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#ffffff"/>
    <rect x="24" y="24" width="852" height="572" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
    <rect x="24" y="24" width="852" height="82" rx="8" fill="#1e293b"/>
    <text x="52" y="62" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="#ffffff">WAREHOUSE GATEPASS #GP-902</text>
    <text x="52" y="88" font-family="Arial, sans-serif" font-size="14" fill="#cbd5e1">Mahir Electronics Ltd. · Authorized Stock Out Verification</text>
    <text x="640" y="62" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#ffffff">Date: 2026-12-02</text>
    <text x="640" y="88" font-family="Arial, sans-serif" font-size="13" fill="#cbd5e1">Ref Challan: CH-1039</text>

    <rect x="52" y="135" width="796" height="40" fill="#e2e8f0"/>
    <text x="70" y="160" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">SL</text>
    <text x="140" y="160" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">Product Description</text>
    <text x="560" y="160" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">Qty / Cartons</text>
    <text x="720" y="160" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#0f172a">Remarks</text>

    <line x1="52" y1="225" x2="848" y2="225" stroke="#cbd5e1" stroke-width="1"/>
    <text x="70" y="205" font-family="Arial, sans-serif" font-size="14" fill="#0f172a">1</text>
    <text x="140" y="205" font-family="Arial, sans-serif" font-size="14" fill="#0f172a">Baseus USB-C 100W Cable (HK-BAS100)</text>
    <text x="560" y="205" font-family="Arial, sans-serif" font-size="14" fill="#0f172a">20 pc</text>
    <text x="720" y="205" font-family="Arial, sans-serif" font-size="14" fill="#047857">Sealed Box</text>

    <line x1="52" y1="275" x2="848" y2="275" stroke="#cbd5e1" stroke-width="1"/>
    <text x="70" y="255" font-family="Arial, sans-serif" font-size="14" fill="#0f172a">2</text>
    <text x="140" y="255" font-family="Arial, sans-serif" font-size="14" fill="#0f172a">Samsung T7 Shield 1TB SSD (HK-SAMT71)</text>
    <text x="560" y="255" font-family="Arial, sans-serif" font-size="14" fill="#0f172a">10 pc</text>
    <text x="720" y="255" font-family="Arial, sans-serif" font-size="14" fill="#047857">Verified OK</text>

    <rect x="52" y="330" width="796" height="90" rx="6" fill="#ecfdf5" stroke="#6ee7b7"/>
    <text x="74" y="365" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#065f46">GATE SECURITY STAMP: PASSED</text>
    <text x="74" y="392" font-family="Arial, sans-serif" font-size="13" fill="#047857">Vehicle: Dhaka Metro-TA 14-8821 · Driver: Karim Mia · Total 30 pcs Dispatched</text>

    <line x1="80" y1="530" x2="280" y2="530" stroke="#64748b" stroke-width="1.5"/>
    <text x="115" y="552" font-family="Arial, sans-serif" font-size="13" fill="#475569">Store In-Charge</text>
    <line x1="600" y1="530" x2="800" y2="530" stroke="#64748b" stroke-width="1.5"/>
    <text x="645" y="552" font-family="Arial, sans-serif" font-size="13" fill="#475569">Security Officer</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function createMinimalValidPdfBuffer(): Buffer {
  // Valid single-page A4 PDF with Mahir Electronics Challan #CH-1024 text
  const content = [
    "BT",
    "/F1 18 Tf 50 770 Td (MAHIR ELECTRONICS LTD. - DELIVERY CHALLAN #CH-1024) Tj",
    "/F1 11 Tf 0 -26 Td (Date: 2026-12-01  |  Supplier Invoice: INV-441  |  Gatepass: GP-889) Tj",
    "0 -30 Td (----------------------------------------------------------------------------) Tj",
    "0 -22 Td (1. Anker 65W GaN Charger       x 10 pc   @ 3,500.00   =   35,000.00 BDT) Tj",
    "0 -20 Td (2. Logitech MX Master 3S       x  5 pc   @ 18,000.00  =   90,000.00 BDT) Tj",
    "0 -22 Td (----------------------------------------------------------------------------) Tj",
    "/F1 13 Tf 0 -24 Td (TOTAL CHALLAN AMOUNT: 125,000.00 BDT (+ Transport 800.00 BDT)) Tj",
    "ET",
  ].join("\n");

  const objects: string[] = [];
  objects.push("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n");
  objects.push("2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n");
  objects.push(
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
  );
  objects.push(
    `4 0 obj << /Length ${Buffer.byteLength(content, "utf8")} >> stream\n${content}\nendstream endobj\n`,
  );
  objects.push(
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  );

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

async function run() {
  const existing = await db
    .select({ id: billSubmissions.id })
    .from(billSubmissions)
    .where(eq(billSubmissions.submissionNo, "BS-MOCK-20261202-01"))
    .limit(1);

  if (existing.length > 0) {
    process.stdout.write("Mock bill submission BS-MOCK-20261202-01 already exists. Skipping.\n");
    return;
  }

  const ownerRows = await db.select({ id: users.id }).from(users).limit(1);
  const ownerId = ownerRows[0]?.id;
  if (!ownerId) throw new Error("No users found in database");

  // 1. Supplier
  let [sup] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.name, "Mahir Electronics Ltd."))
    .limit(1);
  if (!sup) {
    [sup] = await db
      .insert(suppliers)
      .values({
        name: "Mahir Electronics Ltd.",
        companyName: "Mahir Electronics Ltd.",
        phone: "+8801711-000111",
        address: "Multiplan Center, Dhaka",
      })
      .returning();
  }

  // 2. Category
  let [cat] = await db
    .select()
    .from(categories)
    .where(eq(categories.name, "Electronics & Gadgets"))
    .limit(1);
  if (!cat) {
    [cat] = await db
      .insert(categories)
      .values({
        name: "Electronics & Gadgets",
        description: "Chargers, mice, cables, SSDs",
      })
      .returning();
  }

  // 3. Products
  const productSpecs = [
    {
      sku: "HK-ANK065",
      name: "Anker 65W GaN Charger",
      cost: "3500.00",
      single: "4400.00",
      bulk: "4100.00",
      minSingle: "4000.00",
      stock: "10.000",
    },
    {
      sku: "HK-LOG3S",
      name: "Logitech MX Master 3S",
      cost: "18000.00",
      single: "21500.00",
      bulk: "20500.00",
      minSingle: "19500.00",
      stock: "5.000",
    },
    {
      sku: "HK-BAS100",
      name: "Baseus USB-C 100W Cable",
      cost: "500.00",
      single: "650.00",
      bulk: "600.00",
      minSingle: "580.00",
      stock: "20.000",
    },
    {
      sku: "HK-SAMT71",
      name: "Samsung T7 Shield 1TB SSD",
      cost: "5000.00",
      single: "6000.00",
      bulk: "5700.00",
      minSingle: "5500.00",
      stock: "10.000",
    },
  ];

  const prodMap: Record<string, string> = {};
  for (const spec of productSpecs) {
    let [prod] = await db.select().from(products).where(eq(products.sku, spec.sku)).limit(1);
    if (!prod) {
      [prod] = await db
        .insert(products)
        .values({
          sku: spec.sku,
          name: spec.name,
          categoryId: cat!.id,
          unitLabel: "pc",
          currentStock: spec.stock,
          weightedAvgCost: spec.cost,
          latestPurchaseCost: spec.cost,
          suggestedSinglePrice: spec.single,
          suggestedBulkPrice: spec.bulk,
          minSinglePrice: spec.minSingle,
        })
        .returning();
    }
    prodMap[spec.sku] = prod!.id;
  }

  // 4. Two Completed Stock-In Receives
  const [pur1] = await db
    .insert(purchases)
    .values({
      purchaseNo: "PUR-MOCK-20261201-01",
      supplierId: sup!.id,
      supplierInvoiceNo: "INV-441",
      challanNo: "CH-1024",
      challanDate: "2026-12-01",
      gatepassNo: "GP-889",
      gatepassDate: "2026-12-01",
      purchaseDate: "2026-12-01",
      totalAmount: "125000.00",
      otherCostAmount: "800.00",
      otherCostNote: "Van fare & labor",
      paidAmount: "125000.00",
      dueAmount: "0.00",
      paymentStatus: "PAID",
      status: "COMPLETED",
      createdBy: ownerId,
    })
    .returning();

  const [pur2] = await db
    .insert(purchases)
    .values({
      purchaseNo: "PUR-MOCK-20261202-02",
      supplierId: sup!.id,
      supplierInvoiceNo: "INV-458",
      challanNo: "CH-1039",
      challanDate: "2026-12-02",
      gatepassNo: "GP-902",
      gatepassDate: "2026-12-02",
      purchaseDate: "2026-12-02",
      totalAmount: "60000.00",
      otherCostAmount: "400.00",
      otherCostNote: "Courier & packaging",
      paidAmount: "30000.00",
      dueAmount: "30000.00",
      paymentStatus: "PARTIAL",
      status: "COMPLETED",
      createdBy: ownerId,
    })
    .returning();

  await db.insert(purchaseItems).values([
    {
      purchaseId: pur1!.id,
      productId: prodMap["HK-ANK065"]!,
      qty: "10.000",
      unitCost: "3500.00",
      lineTotal: "35000.00",
      suggestedSinglePrice: "4400.00",
      suggestedBulkPrice: "4100.00",
    },
    {
      purchaseId: pur1!.id,
      productId: prodMap["HK-LOG3S"]!,
      qty: "5.000",
      unitCost: "18000.00",
      lineTotal: "90000.00",
      suggestedSinglePrice: "21500.00",
      suggestedBulkPrice: "20500.00",
    },
    {
      purchaseId: pur2!.id,
      productId: prodMap["HK-BAS100"]!,
      qty: "20.000",
      unitCost: "500.00",
      lineTotal: "10000.00",
      suggestedSinglePrice: "650.00",
      suggestedBulkPrice: "600.00",
    },
    {
      purchaseId: pur2!.id,
      productId: prodMap["HK-SAMT71"]!,
      qty: "10.000",
      unitCost: "5000.00",
      lineTotal: "50000.00",
      suggestedSinglePrice: "6000.00",
      suggestedBulkPrice: "5700.00",
    },
  ]);

  // 5. Real PDF & PNG Attachments
  const pdfBuf = createMinimalValidPdfBuffer();
  const savedPdf = await savePrivateFile("purchases", "pdf", pdfBuf);

  const pngBuf = await createMockGatepassPng();
  const savedPng = await savePrivateFile("purchases", "png", pngBuf);

  await db.insert(purchaseAttachments).values([
    {
      purchaseId: pur1!.id,
      originalFilename: "supplier_challan_1024.pdf",
      storageKey: savedPdf.storageKey,
      mimeType: "application/pdf",
      fileSizeBytes: savedPdf.sizeBytes,
      sha256Checksum: savedPdf.sha256Checksum,
      uploadedBy: ownerId,
    },
    {
      purchaseId: pur2!.id,
      originalFilename: "gatepass_902.png",
      storageKey: savedPng.storageKey,
      mimeType: "image/png",
      fileSizeBytes: savedPng.sizeBytes,
      sha256Checksum: savedPng.sha256Checksum,
      uploadedBy: ownerId,
    },
  ]);

  // 6. Bill Submission linking both receives
  const [submission] = await db
    .insert(billSubmissions)
    .values({
      submissionNo: "BS-MOCK-20261202-01",
      submissionDate: "2026-12-02",
      title: "Mahir Electronics Ltd. — December Batch (2 Receives)",
      supplierId: sup!.id,
      totalPurchaseCost: "185000.00",
      totalOtherCost: "1200.00",
      totalLandedCost: "186200.00",
      expectedSingleSaleValue: "224500.00",
      expectedBulkSaleValue: "212500.00",
      estimatedProfit: "38300.00",
      notes: "Sample Accounts submission with PDF challan & PNG gatepass attachments.",
      status: "SUBMITTED",
      createdBy: ownerId,
    })
    .returning();

  await db.insert(billSubmissionPurchases).values([
    { billSubmissionId: submission!.id, purchaseId: pur1!.id },
    { billSubmissionId: submission!.id, purchaseId: pur2!.id },
  ]);

  process.stdout.write(`Seeded mock bill submission: ${submission!.submissionNo}\n`);
}

run()
  .catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.stack : String(err)}\n`);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
