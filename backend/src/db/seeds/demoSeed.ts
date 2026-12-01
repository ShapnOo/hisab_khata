import { pathToFileURL } from "node:url";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, closeDatabasePool } from "../../config/database.js";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { dec, toMoneyString, toQtyString } from "../../common/utils/decimal.js";
import {
  brands,
  categories,
  customerPayments,
  customers,
  products,
  purchaseItems,
  purchases,
  saleItems,
  sales,
  stockMovements,
  supplierPaymentAllocations,
  supplierPayments,
  suppliers,
  users,
} from "../schema/index.js";
import { seedCoreRbacAndOwner } from "./seed.js";

async function findOrCreateBrand(name: string, description: string): Promise<string> {
  const existing = await db
    .select({ id: brands.id })
    .from(brands)
    .where(sql`lower(${brands.name}) = ${name.toLowerCase()}`)
    .limit(1);
  if (existing[0]) return existing[0].id;

  const inserted = await db.insert(brands).values({ name, description }).returning({ id: brands.id });
  return inserted[0]!.id;
}

async function findOrCreateCategory(
  name: string,
  parentId: string | null,
  description: string,
): Promise<string> {
  const existing = await db
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        sql`lower(${categories.name}) = ${name.toLowerCase()}`,
        parentId ? eq(categories.parentId, parentId) : isNull(categories.parentId),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0].id;

  const inserted = await db
    .insert(categories)
    .values({ name, parentId, description })
    .returning({ id: categories.id });
  return inserted[0]!.id;
}

export async function seedDemoBusinessData(): Promise<void> {
  await seedCoreRbacAndOwner();

  const ownerEmail = env.SEED_OWNER_EMAIL.trim().toLowerCase();
  const ownerRows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, ownerEmail))
    .limit(1);
  const actorId = ownerRows[0]?.id;
  if (!actorId) {
    throw new Error("Seed owner account missing; run seedCoreRbacAndOwner first");
  }

  const existingDemo = await db
    .select({ id: purchases.id })
    .from(purchases)
    .where(eq(purchases.purchaseNo, "PUR-DEMO-1001"))
    .limit(1);

  if (existingDemo.length > 0) {
    logger.info("Inventory demo data already seeded (PUR-DEMO-1001 exists); skipping");
  } else {

  // 1. Brands
  const brandSamsung = await findOrCreateBrand("Samsung", "Official adapters and accessories");
  const brandAnker = await findOrCreateBrand("Anker", "Premium charging & power banks");
  const brandBaseus = await findOrCreateBrand("Baseus", "Fast cables & USB hubs");
  const brandXiaomi = await findOrCreateBrand("Xiaomi", "Audio & smart gadgets");
  const brandOraimo = await findOrCreateBrand("Oraimo", "Budget earphones & accessories");
  const brandA4Tech = await findOrCreateBrand("A4Tech", "Computer peripherals");

  // 2. Categories & Subcategories
  const catMobile = await findOrCreateCategory(
    "Mobile Accessories",
    null,
    "Chargers, cables, and portable power",
  );
  const subChargers = await findOrCreateCategory(
    "Fast Chargers",
    catMobile,
    "PD & QC wall adapters",
  );
  const subCables = await findOrCreateCategory(
    "Data Cables",
    catMobile,
    "Type-C & Lightning cables",
  );
  const subPowerBanks = await findOrCreateCategory(
    "Power Banks",
    catMobile,
    "10000mAh & 20000mAh backups",
  );

  const catAudio = await findOrCreateCategory(
    "Audio & Gadgets",
    null,
    "Wireless earbuds, neckbands & speakers",
  );
  const subTws = await findOrCreateCategory("TWS Earbuds", catAudio, "True wireless stereo earbuds");
  const subNeckbands = await findOrCreateCategory("Neckbands", catAudio, "Bluetooth neckbands");
  const subSpeakers = await findOrCreateCategory(
    "Bluetooth Speakers",
    catAudio,
    "Portable wireless speakers",
  );

  const catComputer = await findOrCreateCategory(
    "Computer & Office",
    null,
    "Office peripherals & hubs",
  );
  const subPeripherals = await findOrCreateCategory(
    "Keyboards & Mouse",
    catComputer,
    "Wired & wireless input devices",
  );
  const subHubs = await findOrCreateCategory("USB Hubs", catComputer, "Multi-port Type-C & USB hubs");

  // 3. Products (with initial baseline prices; receives below will update stock & latest prices)
  const productSeeds = [
    {
      sku: "HK-100101",
      barcode: "5442912",
      name: "Samsung 25W PD Adapter",
      nameBn: "স্যামসাং ২৫ ওয়াট চার্জার",
      categoryId: catMobile,
      subcategoryId: subChargers,
      brandId: brandSamsung,
      single: 1350,
      bulk: 1120,
      reorderLevel: 6,
    },
    {
      sku: "HK-100102",
      barcode: "5442918",
      name: "Baseus 100W Type-C Cable",
      nameBn: "বেসাস ১০০ ওয়াট টাইপ-সি ক্যাবল",
      categoryId: catMobile,
      subcategoryId: subCables,
      brandId: brandBaseus,
      single: 480,
      bulk: 370,
      reorderLevel: 10,
    },
    {
      sku: "HK-100103",
      barcode: "5442925",
      name: "Anker PowerCore 10000mAh",
      nameBn: "অ্যাঙ্কার ১০০০০ এমএএইচ পাওয়ার ব্যাংক",
      categoryId: catMobile,
      subcategoryId: subPowerBanks,
      brandId: brandAnker,
      single: 2200,
      bulk: 1850,
      reorderLevel: 4,
    },
    {
      sku: "HK-100104",
      barcode: "5442931",
      name: "Xiaomi Redmi Buds 5",
      nameBn: "শাওমি রেডমি বাডস ৫",
      categoryId: catAudio,
      subcategoryId: subTws,
      brandId: brandXiaomi,
      single: 2650,
      bulk: 2250,
      reorderLevel: 5,
    },
    {
      sku: "HK-100105",
      barcode: "5442947",
      name: "Oraimo Shark 4 Neckband",
      nameBn: "ওরাইমো শার্ক ৪ নেকব্যান্ড",
      categoryId: catAudio,
      subcategoryId: subNeckbands,
      brandId: brandOraimo,
      single: 1050,
      bulk: 890,
      reorderLevel: 5,
    },
    {
      sku: "HK-100106",
      barcode: "5442953",
      name: "Portable Mini Bluetooth Speaker",
      nameBn: "মিনি ব্লুটুথ স্পিকার",
      categoryId: catAudio,
      subcategoryId: subSpeakers,
      brandId: null,
      single: 3100,
      bulk: 2650,
      reorderLevel: 3,
    },
    {
      sku: "HK-100107",
      barcode: "5442964",
      name: "A4Tech OP-720 Optical Mouse",
      nameBn: "এ৪টেক অপটিক্যাল মাউস",
      categoryId: catComputer,
      subcategoryId: subPeripherals,
      brandId: brandA4Tech,
      single: 380,
      bulk: 310,
      reorderLevel: 8,
    },
    {
      sku: "HK-100108",
      barcode: "5442979",
      name: "Baseus 4-Port USB 3.0 Hub",
      nameBn: "বেসাস ৪ পোর্ট ইউএসবি হাব",
      categoryId: catComputer,
      subcategoryId: subHubs,
      brandId: brandBaseus,
      single: 820,
      bulk: 680,
      reorderLevel: 10,
    },
  ];

  const productIdBySku = new Map<string, string>();
  for (const p of productSeeds) {
    const existing = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.sku, p.sku))
      .limit(1);
    if (existing[0]) {
      productIdBySku.set(p.sku, existing[0].id);
      continue;
    }

    const inserted = await db
      .insert(products)
      .values({
        sku: p.sku,
        barcode: p.barcode,
        name: p.name,
        nameBn: p.nameBn,
        categoryId: p.categoryId,
        subcategoryId: p.subcategoryId,
        brandId: p.brandId,
        unitLabel: "pc",
        suggestedSinglePrice: toMoneyString(p.single),
        suggestedBulkPrice: toMoneyString(p.bulk),
        reorderLevel: toQtyString(p.reorderLevel),
        createdBy: actorId,
      })
      .returning({ id: products.id });
    productIdBySku.set(p.sku, inserted[0]!.id);
  }

  // 4. Suppliers
  const supRahim = (
    await db
      .insert(suppliers)
      .values({
        name: "M/S Rahim Electronics",
        phone: "01711234567",
        companyName: "Sundarban Square Super Market",
        address: "Shop 42, Ground Floor, Gulistan, Dhaka",
        notes: "Primary Samsung & Baseus importer",
        createdBy: actorId,
      })
      .returning({ id: suppliers.id })
  )[0]!.id;

  const supBismillah = (
    await db
      .insert(suppliers)
      .values({
        name: "Bismillah Gadget Wholesale",
        phone: "01819876543",
        companyName: "Motaleb Plaza Gadget Zone",
        address: "Level 3, Shop 312, Hatirpool, Dhaka",
        notes: "Audio & power bank credit supplier",
        createdBy: actorId,
      })
      .returning({ id: suppliers.id })
  )[0]!.id;

  const supPadma = (
    await db
      .insert(suppliers)
      .values({
        name: "Padma Tech Distribution",
        phone: "01912345678",
        companyName: "Multiplan Computer City",
        address: "Elephant Road, Dhaka-1205",
        notes: "PC peripherals & hubs",
        createdBy: actorId,
      })
      .returning({ id: suppliers.id })
  )[0]!.id;

  // 5. Realistic Stock-In Receives, Stock Ledger & Supplier Payment Vouchers inside one transaction
  await db.transaction(async (tx) => {
    const productState = new Map<string, { stock: ReturnType<typeof dec>; avgCost: ReturnType<typeof dec> }>();

    const recordReceive = async (opts: {
      purchaseNo: string;
      supplierId: string;
      invoiceNo: string;
      purchaseDate: string;
      paidAmount: number;
      dueAmount: number;
      paymentStatus: "PAID" | "PARTIAL" | "DUE";
      notes: string;
      lines: Array<{
        sku: string;
        qty: number;
        unitCost: number;
        singlePrice: number;
        bulkPrice: number;
      }>;
    }) => {
      const total = opts.lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
      const pRow = (
        await tx
          .insert(purchases)
          .values({
            purchaseNo: opts.purchaseNo,
            supplierId: opts.supplierId,
            supplierInvoiceNo: opts.invoiceNo,
            purchaseDate: opts.purchaseDate,
            totalAmount: toMoneyString(total),
            paidAmount: toMoneyString(opts.paidAmount),
            dueAmount: toMoneyString(opts.dueAmount),
            paymentStatus: opts.paymentStatus,
            status: "COMPLETED",
            notes: opts.notes,
            createdBy: actorId,
          })
          .returning({ id: purchases.id })
      )[0]!;

      for (const l of opts.lines) {
        const productId = productIdBySku.get(l.sku)!;
        const qtyDec = dec(l.qty);
        const costDec = dec(l.unitCost);
        const prev = productState.get(productId) ?? { stock: dec(0), avgCost: dec(0) };
        const nextStock = prev.stock.plus(qtyDec);
        const nextAvgCost = prev.stock
          .mul(prev.avgCost)
          .plus(qtyDec.mul(costDec))
          .div(nextStock)
          .toDecimalPlaces(2);

        productState.set(productId, { stock: nextStock, avgCost: nextAvgCost });

        await tx.insert(purchaseItems).values({
          purchaseId: pRow.id,
          productId,
          qty: toQtyString(qtyDec),
          unitCost: toMoneyString(costDec),
          lineTotal: toMoneyString(qtyDec.mul(costDec)),
          suggestedSinglePrice: toMoneyString(l.singlePrice),
          suggestedBulkPrice: toMoneyString(l.bulkPrice),
        });

        await tx
          .update(products)
          .set({
            currentStock: toQtyString(nextStock),
            weightedAvgCost: toMoneyString(nextAvgCost),
            latestPurchaseCost: toMoneyString(costDec),
            suggestedSinglePrice: toMoneyString(l.singlePrice),
            suggestedBulkPrice: toMoneyString(l.bulkPrice),
            updatedAt: new Date(),
          })
          .where(eq(products.id, productId));

        await tx.insert(stockMovements).values({
          productId,
          movementType: "PURCHASE_IN",
          qtyDelta: toQtyString(qtyDec),
          balanceAfter: toQtyString(nextStock),
          unitCost: toMoneyString(costDec),
          referenceType: "PURCHASE",
          referenceId: pRow.id,
          notes: `Demo stock-in via ${opts.purchaseNo}`,
          createdBy: actorId,
        });
      }

      return pRow.id;
    };

    // PUR-DEMO-1001: Fully Paid at receive (Rahim Electronics)
    const pur1 = await recordReceive({
      purchaseNo: "PUR-DEMO-1001",
      supplierId: supRahim,
      invoiceNo: "CH-RE-801",
      purchaseDate: "2026-11-20",
      paidAmount: 15500,
      dueAmount: 0,
      paymentStatus: "PAID",
      notes: "Initial charger & cable lot — full cash settled",
      lines: [
        { sku: "HK-100101", qty: 10, unitCost: 850, singlePrice: 1350, bulkPrice: 1120 },
        { sku: "HK-100102", qty: 25, unitCost: 280, singlePrice: 480, bulkPrice: 370 },
      ],
    });

    const vch1 = (
      await tx
        .insert(supplierPayments)
        .values({
          voucherNo: "VCH-DEMO-2001",
          supplierId: supRahim,
          purchaseId: pur1,
          amount: "15500.00",
          paymentMethod: "CASH",
          referenceNo: "CASH-2011",
          notes: "Full payment at stock-in (PUR-DEMO-1001)",
          status: "COMPLETED",
          paidBy: actorId,
        })
        .returning({ id: supplierPayments.id })
    )[0]!.id;
    await tx.insert(supplierPaymentAllocations).values({
      supplierPaymentId: vch1,
      purchaseId: pur1,
      allocatedAmount: "15500.00",
    });

    // PUR-DEMO-1002 & PUR-DEMO-1003: Settled via ONE Multi-Receive Voucher (1 Full + 1 Partial)
    const pur2 = await recordReceive({
      purchaseNo: "PUR-DEMO-1002",
      supplierId: supBismillah,
      invoiceNo: "BGW-304",
      purchaseDate: "2026-11-24",
      paidAmount: 14500,
      dueAmount: 0,
      paymentStatus: "PAID",
      notes: "Anker power bank shipment",
      lines: [{ sku: "HK-100103", qty: 10, unitCost: 1450, singlePrice: 2200, bulkPrice: 1850 }],
    });

    const pur3 = await recordReceive({
      purchaseNo: "PUR-DEMO-1003",
      supplierId: supBismillah,
      invoiceNo: "BGW-319",
      purchaseDate: "2026-11-27",
      paidAmount: 6600,
      dueAmount: 15000,
      paymentStatus: "PARTIAL",
      notes: "Audio earbuds & neckband bulk lot (partially settled)",
      lines: [
        { sku: "HK-100104", qty: 8, unitCost: 1850, singlePrice: 2650, bulkPrice: 2250 },
        { sku: "HK-100105", qty: 10, unitCost: 680, singlePrice: 1050, bulkPrice: 890 },
      ],
    });

    const vch2 = (
      await tx
        .insert(supplierPayments)
        .values({
          voucherNo: "VCH-DEMO-2002",
          supplierId: supBismillah,
          purchaseId: null,
          amount: "21100.00",
          paymentMethod: "BKASH",
          referenceNo: "BKX994210",
          notes: "Multi-receive bKash payment (Full PUR-DEMO-1002 + Partial PUR-DEMO-1003)",
          status: "COMPLETED",
          paidBy: actorId,
        })
        .returning({ id: supplierPayments.id })
    )[0]!.id;
    await tx.insert(supplierPaymentAllocations).values([
      { supplierPaymentId: vch2, purchaseId: pur2, allocatedAmount: "14500.00" },
      { supplierPaymentId: vch2, purchaseId: pur3, allocatedAmount: "6600.00" },
    ]);

    // PUR-DEMO-1004: Unpaid DUE receive from Bismillah (also updates Samsung 25W latest cost/prices!)
    await recordReceive({
      purchaseNo: "PUR-DEMO-1004",
      supplierId: supBismillah,
      invoiceNo: "BGW-340",
      purchaseDate: "2026-11-30",
      paidAmount: 0,
      dueAmount: 12800,
      paymentStatus: "DUE",
      notes: "New Samsung 25W lot with updated rate + Mini speakers (Full Due)",
      lines: [
        { sku: "HK-100101", qty: 5, unitCost: 880, singlePrice: 1400, bulkPrice: 1150 },
        { sku: "HK-100106", qty: 4, unitCost: 2100, singlePrice: 3100, bulkPrice: 2650 },
      ],
    });

    // Update Bismillah supplier currentPayable = 15000 + 12800 = 27800.00
    await tx
      .update(suppliers)
      .set({ currentPayable: "27800.00", updatedAt: new Date() })
      .where(eq(suppliers.id, supBismillah));

    // PUR-DEMO-1005: Partial receive from Padma Tech Distribution (includes low-stock USB Hub)
    const pur5 = await recordReceive({
      purchaseNo: "PUR-DEMO-1005",
      supplierId: supPadma,
      invoiceNo: "PTD-112",
      purchaseDate: "2026-12-01",
      paidAmount: 2000,
      dueAmount: 4880,
      paymentStatus: "PARTIAL",
      notes: "Mouse & USB hubs (partial Nagad payment at counter)",
      lines: [
        { sku: "HK-100107", qty: 20, unitCost: 240, singlePrice: 380, bulkPrice: 310 },
        { sku: "HK-100108", qty: 4, unitCost: 520, singlePrice: 820, bulkPrice: 680 },
      ],
    });

    const vch3 = (
      await tx
        .insert(supplierPayments)
        .values({
          voucherNo: "VCH-DEMO-2003",
          supplierId: supPadma,
          purchaseId: pur5,
          amount: "2000.00",
          paymentMethod: "NAGAD",
          referenceNo: "NGD771024",
          notes: "Partial initial payment at stock-in (PUR-DEMO-1005)",
          status: "COMPLETED",
          paidBy: actorId,
        })
        .returning({ id: supplierPayments.id })
    )[0]!.id;
    await tx.insert(supplierPaymentAllocations).values({
      supplierPaymentId: vch3,
      purchaseId: pur5,
      allocatedAmount: "2000.00",
    });

    await tx
      .update(suppliers)
      .set({ currentPayable: "4880.00", updatedAt: new Date() })
      .where(eq(suppliers.id, supPadma));
  });

  logger.info("Seeded realistic demo brands, categories, products, stock-ins, and supplier payments");
  }

  // 6. Seed Demo Customers & Baki Collection Receipt cleanly (idempotent)
  const existingBakiDemo = await db
    .select({ id: customerPayments.id })
    .from(customerPayments)
    .where(eq(customerPayments.receiptNo, "RCP-DEMO-3001"))
    .limit(1);

  if (existingBakiDemo.length > 0) {
    logger.info("Customer & Baki demo data already seeded (RCP-DEMO-3001 exists); skipping");
  } else {

  const findOrCreateDemoCustomer = async (seed: {
    name: string;
    phone: string;
    customerType: "RETAIL" | "WHOLESALE" | "BOTH";
    address: string;
    creditLimit: string | null;
    openingDue: string;
    currentDue: string;
    notes: string;
  }) => {
    const found = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, seed.phone))
      .limit(1);
    if (found[0]) return found[0].id;

    const inserted = await db
      .insert(customers)
      .values({ ...seed, isWalkIn: false, createdBy: actorId })
      .returning({ id: customers.id });
    return inserted[0]!.id;
  };

  const custKarimId = await findOrCreateDemoCustomer({
    name: "Karim Telecom",
    phone: "01722334455",
    customerType: "RETAIL",
    address: "Mirpur-10 Golchattar, Dhaka",
    creditLimit: "10000.00",
    openingDue: "4500.00",
    currentDue: "3000.00",
    notes: "Regular retail phone shop Baki account",
  });

  await findOrCreateDemoCustomer({
    name: "Bhai Bhai Mobile House",
    phone: "01833445566",
    customerType: "WHOLESALE",
    address: "Bashundhara City, Level-1 Block-D",
    creditLimit: "50000.00",
    openingDue: "18000.00",
    currentDue: "18000.00",
    notes: "Weekly bulk wholesale buyer",
  });

  await findOrCreateDemoCustomer({
    name: "Habib Gadget & Telecom",
    phone: "01944556677",
    customerType: "BOTH",
    address: "Uttara Sector-7, Mascot Plaza",
    creditLimit: null,
    openingDue: "0.00",
    currentDue: "0.00",
    notes: "Trusted corporate/mixed buyer (unlimited limit)",
  });

  await db.insert(customerPayments).values({
    receiptNo: "RCP-DEMO-3001",
    customerId: custKarimId,
    saleId: null,
    amount: "1500.00",
    paymentMethod: "BKASH",
    referenceNo: "BKX88011",
    notes: "Partial collection against opening Baki balance",
    status: "COMPLETED",
    receivedBy: actorId,
  });

  logger.info("Seeded realistic demo customers and Baki collection receipt");
  }

  // 7. Demo Sales (Idempotent)
  const existingSales = await db
    .select({ id: sales.id })
    .from(sales)
    .where(eq(sales.invoiceNo, "INV-DEMO-4001"))
    .limit(1);

  if (existingSales.length === 0) {
    const [walkIn] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.isWalkIn, true))
      .limit(1);
    const [wholesaleCust] = await db
      .select({ id: customers.id, currentDue: customers.currentDue })
      .from(customers)
      .where(eq(customers.name, "Bhai Bhai Mobile House"))
      .limit(1);
    const [prodAdapter] = await db
      .select()
      .from(products)
      .where(eq(products.sku, "HK-100101"))
      .limit(1);
    const [prodCable] = await db
      .select()
      .from(products)
      .where(eq(products.sku, "HK-100102"))
      .limit(1);

    if (walkIn && prodAdapter && prodCable) {
      await db.transaction(async (tx) => {
        // Sale 1: Single Cash (Walk-in)
        const s1Total = dec(prodAdapter.suggestedSinglePrice).mul(2).plus(dec(prodCable.suggestedSinglePrice));
        const [s1] = await tx
          .insert(sales)
          .values({
            invoiceNo: "INV-DEMO-4001",
            customerId: walkIn.id,
            defaultSaleMode: "SINGLE",
            subtotalAmount: toMoneyString(s1Total),
            discountAmount: "0.00",
            totalAmount: toMoneyString(s1Total),
            paidAmount: toMoneyString(s1Total),
            dueAmount: "0.00",
            paymentStatus: "PAID",
            status: "COMPLETED",
            notes: "Demo walk-in single retail sale",
            createdBy: actorId,
          })
          .returning({ id: sales.id });

        await tx.insert(saleItems).values([
          {
            saleId: s1!.id,
            productId: prodAdapter.id,
            saleMode: "SINGLE",
            qty: "2.000",
            suggestedPriceSnapshot: prodAdapter.suggestedSinglePrice,
            unitPrice: prodAdapter.suggestedSinglePrice,
            lineTotal: toMoneyString(dec(prodAdapter.suggestedSinglePrice).mul(2)),
            unitCostSnapshot: prodAdapter.weightedAvgCost,
            isBelowSuggested: false,
            isBelowCost: false,
          },
          {
            saleId: s1!.id,
            productId: prodCable.id,
            saleMode: "SINGLE",
            qty: "1.000",
            suggestedPriceSnapshot: prodCable.suggestedSinglePrice,
            unitPrice: prodCable.suggestedSinglePrice,
            lineTotal: toMoneyString(prodCable.suggestedSinglePrice),
            unitCostSnapshot: prodCable.weightedAvgCost,
            isBelowSuggested: false,
            isBelowCost: false,
          },
        ]);

        const nextAdapterStock = dec(prodAdapter.currentStock).minus(2);
        const nextCableStock = dec(prodCable.currentStock).minus(1);

        await tx
          .update(products)
          .set({ currentStock: toQtyString(nextAdapterStock), updatedAt: new Date() })
          .where(eq(products.id, prodAdapter.id));
        await tx
          .update(products)
          .set({ currentStock: toQtyString(nextCableStock), updatedAt: new Date() })
          .where(eq(products.id, prodCable.id));

        await tx.insert(stockMovements).values([
          {
            productId: prodAdapter.id,
            movementType: "SALE_OUT",
            qtyDelta: "-2.000",
            balanceAfter: toQtyString(nextAdapterStock),
            unitCost: prodAdapter.weightedAvgCost,
            referenceType: "SALE",
            referenceId: s1!.id,
            notes: "Demo sale INV-DEMO-4001",
            createdBy: actorId,
          },
          {
            productId: prodCable.id,
            movementType: "SALE_OUT",
            qtyDelta: "-1.000",
            balanceAfter: toQtyString(nextCableStock),
            unitCost: prodCable.weightedAvgCost,
            referenceType: "SALE",
            referenceId: s1!.id,
            notes: "Demo sale INV-DEMO-4001",
            createdBy: actorId,
          },
        ]);

        // Sale 2: Wholesale Partial Baki with manual price override
        if (wholesaleCust) {
          const overrideRate = dec(prodCable.suggestedBulkPrice).minus(20);
          const s2Total = overrideRate.mul(5);
          const s2Paid = dec(1000);
          const s2Due = s2Total.minus(s2Paid);

          const [s2] = await tx
            .insert(sales)
            .values({
              invoiceNo: "INV-DEMO-4002",
              customerId: wholesaleCust.id,
              defaultSaleMode: "BULK",
              subtotalAmount: toMoneyString(s2Total),
              discountAmount: "0.00",
              totalAmount: toMoneyString(s2Total),
              paidAmount: toMoneyString(s2Paid),
              dueAmount: toMoneyString(s2Due),
              paymentStatus: "PARTIAL",
              status: "COMPLETED",
              notes: "Demo wholesale bulk invoice with manual price adjustment",
              createdBy: actorId,
            })
            .returning({ id: sales.id });

          await tx.insert(saleItems).values({
            saleId: s2!.id,
            productId: prodCable.id,
            saleMode: "BULK",
            qty: "5.000",
            suggestedPriceSnapshot: prodCable.suggestedBulkPrice,
            unitPrice: toMoneyString(overrideRate),
            lineTotal: toMoneyString(s2Total),
            unitCostSnapshot: prodCable.weightedAvgCost,
            isBelowSuggested: true,
            isBelowCost: overrideRate.lt(dec(prodCable.weightedAvgCost)),
          });

          const nextCableStock2 = nextCableStock.minus(5);
          await tx
            .update(products)
            .set({ currentStock: toQtyString(nextCableStock2), updatedAt: new Date() })
            .where(eq(products.id, prodCable.id));

          await tx.insert(stockMovements).values({
            productId: prodCable.id,
            movementType: "SALE_OUT",
            qtyDelta: "-5.000",
            balanceAfter: toQtyString(nextCableStock2),
            unitCost: prodCable.weightedAvgCost,
            referenceType: "SALE",
            referenceId: s2!.id,
            notes: "Demo sale INV-DEMO-4002",
            createdBy: actorId,
          });

          await tx
            .update(customers)
            .set({
              currentDue: toMoneyString(dec(wholesaleCust.currentDue).plus(s2Due)),
              updatedAt: new Date(),
            })
            .where(eq(customers.id, wholesaleCust.id));
        }
      });

      logger.info("Seeded realistic demo sales invoices (INV-DEMO-4001, INV-DEMO-4002)");
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  seedDemoBusinessData()
    .then(async () => {
      await closeDatabasePool();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error({ err }, "Demo seed failed");
      await closeDatabasePool();
      process.exit(1);
    });
}
