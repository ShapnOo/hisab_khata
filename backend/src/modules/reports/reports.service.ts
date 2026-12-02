import { and, asc, desc, eq, gt, gte, isNull, lte, ne, sql } from "drizzle-orm";
import { db } from "../../config/database.js";
import { NotFoundError } from "../../common/errors/AppError.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import {
  customerPayments,
  customers,
  products,
  purchases,
  saleItems,
  sales,
  supplierPayments,
  suppliers,
  users,
} from "../../db/schema/index.js";
import type { CustomerStatementQuery, ProfitVarianceQuery } from "./reports.schema.js";

function getBdTodayRange(): { bdDate: string; start: Date; end: Date } {
  const bdDate = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return {
    bdDate,
    start: new Date(`${bdDate}T00:00:00.000+06:00`),
    end: new Date(`${bdDate}T23:59:59.999+06:00`),
  };
}

export async function getDashboardSummary(canViewCost: boolean) {
  const { bdDate, start, end } = getBdTodayRange();
  const sevenDaysAgo = new Date(start.getTime() - 6 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(start.getTime() - 29 * 24 * 60 * 60 * 1000);

  const [
    todaySalesByMode,
    todayCogsRes,
    inventoryStats,
    customerDueRes,
    supplierPayableRes,
    todayCollectedRes,
    todaySupplierPaidRes,
    lowStockProducts,
    recentSales,
    recentPurchases,
    topCustomerDues,
    topSupplierPayables,
    topProducts,
    trendRaw,
  ] = await Promise.all([
    db
      .select({
        mode: sales.defaultSaleMode,
        total: sql<string>`COALESCE(SUM(${sales.totalAmount}), 0)::numeric(14,2)::text`,
        count: sql<number>`count(*)::int`,
      })
      .from(sales)
      .where(
        and(
          eq(sales.status, "COMPLETED"),
          gte(sales.createdAt, start),
          lte(sales.createdAt, end),
        ),
      )
      .groupBy(sales.defaultSaleMode),
    db
      .select({
        cogs: sql<string>`COALESCE(SUM(${saleItems.qty} * ${saleItems.unitCostSnapshot}), 0)::numeric(14,2)::text`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(saleItems.saleId, sales.id))
      .where(
        and(
          eq(sales.status, "COMPLETED"),
          gte(sales.createdAt, start),
          lte(sales.createdAt, end),
        ),
      ),
    db
      .select({
        totalStockValue: sql<string>`COALESCE(SUM(${products.currentStock} * ${products.weightedAvgCost}), 0)::numeric(14,2)::text`,
        totalProducts: sql<number>`count(*)::int`,
        lowStockCount: sql<number>`COALESCE(SUM(CASE WHEN ${products.currentStock} <= ${products.reorderLevel} THEN 1 ELSE 0 END), 0)::int`,
      })
      .from(products)
      .where(and(eq(products.isActive, true), isNull(products.deletedAt))),
    db
      .select({
        total: sql<string>`COALESCE(SUM(${customers.currentDue}), 0)::numeric(14,2)::text`,
      })
      .from(customers)
      .where(eq(customers.isActive, true)),
    db
      .select({
        total: sql<string>`COALESCE(SUM(${suppliers.currentPayable}), 0)::numeric(14,2)::text`,
      })
      .from(suppliers)
      .where(eq(suppliers.isActive, true)),
    db
      .select({
        total: sql<string>`COALESCE(SUM(${customerPayments.amount}), 0)::numeric(14,2)::text`,
      })
      .from(customerPayments)
      .where(
        and(
          eq(customerPayments.status, "COMPLETED"),
          gte(customerPayments.paidAt, start),
          lte(customerPayments.paidAt, end),
        ),
      ),
    db
      .select({
        total: sql<string>`COALESCE(SUM(${supplierPayments.amount}), 0)::numeric(14,2)::text`,
      })
      .from(supplierPayments)
      .where(
        and(
          eq(supplierPayments.status, "COMPLETED"),
          gte(supplierPayments.paidAt, start),
          lte(supplierPayments.paidAt, end),
        ),
      ),
    db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        unitLabel: products.unitLabel,
        currentStock: products.currentStock,
        reorderLevel: products.reorderLevel,
      })
      .from(products)
      .where(
        and(
          eq(products.isActive, true),
          isNull(products.deletedAt),
          lte(products.currentStock, products.reorderLevel),
        ),
      )
      .orderBy(asc(sql`${products.currentStock} - ${products.reorderLevel}`))
      .limit(5),
    db
      .select({
        id: sales.id,
        invoiceNo: sales.invoiceNo,
        customerName: customers.name,
        defaultSaleMode: sales.defaultSaleMode,
        totalAmount: sales.totalAmount,
        dueAmount: sales.dueAmount,
        paymentStatus: sales.paymentStatus,
        createdByName: users.name,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .innerJoin(users, eq(sales.createdBy, users.id))
      .where(eq(sales.status, "COMPLETED"))
      .orderBy(desc(sales.createdAt))
      .limit(5),
    db
      .select({
        id: purchases.id,
        purchaseNo: purchases.purchaseNo,
        supplierName: suppliers.name,
        purchaseDate: purchases.purchaseDate,
        totalAmount: purchases.totalAmount,
        dueAmount: purchases.dueAmount,
        paymentStatus: purchases.paymentStatus,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .where(eq(purchases.status, "COMPLETED"))
      .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt))
      .limit(5),
    db
      .select({
        id: customers.id,
        name: customers.name,
        phone: customers.phone,
        customerType: customers.customerType,
        currentDue: customers.currentDue,
      })
      .from(customers)
      .where(and(eq(customers.isActive, true), sql`${customers.currentDue} > 0`))
      .orderBy(desc(customers.currentDue))
      .limit(5),
    db
      .select({
        id: suppliers.id,
        name: suppliers.name,
        companyName: suppliers.companyName,
        currentPayable: suppliers.currentPayable,
      })
      .from(suppliers)
      .where(and(eq(suppliers.isActive, true), sql`${suppliers.currentPayable} > 0`))
      .orderBy(desc(suppliers.currentPayable))
      .limit(5),
    db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        unitLabel: products.unitLabel,
        qtySold: sql<string>`COALESCE(SUM(${saleItems.qty}), 0)`,
        revenue: sql<string>`COALESCE(SUM(${saleItems.lineTotal}), 0)::numeric(14,2)::text`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(saleItems.saleId, sales.id))
      .innerJoin(products, eq(saleItems.productId, products.id))
      .where(and(eq(sales.status, "COMPLETED"), gte(sales.createdAt, thirtyDaysAgo)))
      .groupBy(products.id, products.name, products.sku, products.unitLabel)
      .orderBy(desc(sql`COALESCE(SUM(${saleItems.lineTotal}), 0)`))
      .limit(5),
    db
      .select({
        day: sql<string>`to_char(${sales.createdAt} AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM-DD')`,
        mode: sales.defaultSaleMode,
        total: sql<string>`COALESCE(SUM(${sales.totalAmount}), 0)::numeric(14,2)::text`,
      })
      .from(sales)
      .where(and(eq(sales.status, "COMPLETED"), gte(sales.createdAt, sevenDaysAgo)))
      .groupBy(
        sql`to_char(${sales.createdAt} AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM-DD')`,
        sales.defaultSaleMode,
      ),
  ]);

  const singleRow = todaySalesByMode.find((r) => r.mode === "SINGLE");
  const bulkRow = todaySalesByMode.find((r) => r.mode === "BULK");
  const invStat = inventoryStats[0];

  const todayRevenueDec = dec(singleRow?.total ?? 0).plus(dec(bulkRow?.total ?? 0));
  const todayCogsDec = dec(todayCogsRes[0]?.cogs ?? 0);
  const todayGrossProfit = canViewCost ? toMoneyString(todayRevenueDec.minus(todayCogsDec)) : null;

  const trendMap = new Map<string, { singleSales: number; bulkSales: number }>();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(start.getTime() - i * 24 * 60 * 60 * 1000 + 6 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    trendMap.set(d, { singleSales: 0, bulkSales: 0 });
  }
  for (const row of trendRaw) {
    const bucket = trendMap.get(row.day);
    if (!bucket) continue;
    if (row.mode === "BULK") bucket.bulkSales = Number(row.total);
    else bucket.singleSales = Number(row.total);
  }
  const salesTrend7d = Array.from(trendMap.entries()).map(([date, vals]) => ({
    date,
    singleSales: vals.singleSales,
    bulkSales: vals.bulkSales,
  }));

  return {
    asOfDate: bdDate,
    todaySingleSales: singleRow?.total ?? "0.00",
    todaySingleCount: singleRow?.count ?? 0,
    todayBulkSales: bulkRow?.total ?? "0.00",
    todayBulkCount: bulkRow?.count ?? 0,
    todayGrossProfit,
    totalStockValue: canViewCost ? (invStat?.totalStockValue ?? "0.00") : null,
    totalProducts: invStat?.totalProducts ?? 0,
    lowStockCount: invStat?.lowStockCount ?? 0,
    customerBakiTotal: customerDueRes[0]?.total ?? "0.00",
    supplierPayableTotal: supplierPayableRes[0]?.total ?? "0.00",
    todayBakiCollected: todayCollectedRes[0]?.total ?? "0.00",
    todaySupplierPaid: todaySupplierPaidRes[0]?.total ?? "0.00",
    lowStockProducts,
    recentSales,
    recentPurchases,
    topCustomerDues,
    topSupplierPayables,
    topProducts,
    salesTrend7d,
  };
}

export async function getProfitAndVarianceReport(query: ProfitVarianceQuery) {
  const baseSaleConditions = [eq(sales.status, "COMPLETED")];
  if (query.from) {
    baseSaleConditions.push(gte(sales.createdAt, new Date(`${query.from}T00:00:00.000+06:00`)));
  }
  if (query.to) {
    baseSaleConditions.push(lte(sales.createdAt, new Date(`${query.to}T23:59:59.999+06:00`)));
  }

  const saleWhere = and(
    ...baseSaleConditions,
    ...(query.saleMode ? [eq(sales.defaultSaleMode, query.saleMode)] : []),
  );

  const itemConditions = [...baseSaleConditions];
  if (query.saleMode) {
    itemConditions.push(eq(saleItems.saleMode, query.saleMode));
  }
  const itemWhere = and(...itemConditions);

  const [invoiceTotalsRows, itemModeRows, itemCostRows, variances, staffSalesRows, staffPaymentRows] =
    await Promise.all([
      db
        .select({
          revenue: sql<string>`COALESCE(SUM(${sales.totalAmount}), 0)::numeric(14,2)::text`,
          discount: sql<string>`COALESCE(SUM(${sales.discountAmount}), 0)::numeric(14,2)::text`,
        })
        .from(sales)
        .where(and(...baseSaleConditions)),
      db
        .select({
          mode: saleItems.saleMode,
          revenue: sql<string>`COALESCE(SUM(CASE WHEN ${sales.subtotalAmount} > 0 THEN ${saleItems.lineTotal} * (${sales.totalAmount} / ${sales.subtotalAmount}) ELSE ${saleItems.lineTotal} END), 0)::numeric(14,2)::text`,
          count: sql<number>`COUNT(DISTINCT ${saleItems.saleId})::int`,
        })
        .from(saleItems)
        .innerJoin(sales, eq(saleItems.saleId, sales.id))
        .where(itemWhere)
        .groupBy(saleItems.saleMode),
      db
        .select({
          cogs: sql<string>`COALESCE(SUM(${saleItems.qty} * ${saleItems.unitCostSnapshot}), 0)::numeric(14,2)::text`,
          belowSuggestedCount: sql<number>`COALESCE(SUM(CASE WHEN ${saleItems.isBelowSuggested} THEN 1 ELSE 0 END), 0)::int`,
          belowCostCount: sql<number>`COALESCE(SUM(CASE WHEN ${saleItems.isBelowCost} THEN 1 ELSE 0 END), 0)::int`,
        })
        .from(saleItems)
        .innerJoin(sales, eq(saleItems.saleId, sales.id))
        .where(itemWhere),
      db
        .select({
          id: saleItems.id,
          saleId: sales.id,
          invoiceNo: sales.invoiceNo,
          soldAt: sales.createdAt,
          cashierName: users.name,
          productName: products.name,
          productSku: products.sku,
          unitLabel: products.unitLabel,
          saleMode: saleItems.saleMode,
          qty: saleItems.qty,
          suggestedPrice: saleItems.suggestedPriceSnapshot,
          soldPrice: saleItems.unitPrice,
          unitCost: saleItems.unitCostSnapshot,
          isBelowSuggested: saleItems.isBelowSuggested,
          isBelowCost: saleItems.isBelowCost,
        })
        .from(saleItems)
        .innerJoin(sales, eq(saleItems.saleId, sales.id))
        .innerJoin(products, eq(saleItems.productId, products.id))
        .innerJoin(users, eq(sales.createdBy, users.id))
        .where(and(itemWhere, ne(saleItems.unitPrice, saleItems.suggestedPriceSnapshot)))
        .orderBy(desc(sales.createdAt))
        .limit(50),
      db
        .select({
          userId: sales.createdBy,
          staffName: users.name,
          salesCount: sql<number>`count(*)::int`,
          totalBilled: sql<string>`COALESCE(SUM(${sales.totalAmount}), 0)::numeric(14,2)::text`,
          posCollected: sql<string>`COALESCE(SUM(${sales.paidAmount}), 0)::numeric(14,2)::text`,
          bakiGiven: sql<string>`COALESCE(SUM(${sales.dueAmount}), 0)::numeric(14,2)::text`,
        })
        .from(sales)
        .innerJoin(users, eq(sales.createdBy, users.id))
        .where(saleWhere)
        .groupBy(sales.createdBy, users.name),
      db
        .select({
          userId: customerPayments.receivedBy,
          staffName: users.name,
          totalReceiptsCollected: sql<string>`COALESCE(SUM(${customerPayments.amount}), 0)::numeric(14,2)::text`,
          receiptCount: sql<number>`count(*)::int`,
        })
        .from(customerPayments)
        .innerJoin(users, eq(customerPayments.receivedBy, users.id))
        .where(
          and(
            eq(customerPayments.status, "COMPLETED"),
            ...(query.from
              ? [gte(customerPayments.paidAt, new Date(`${query.from}T00:00:00.000+06:00`))]
              : []),
            ...(query.to
              ? [lte(customerPayments.paidAt, new Date(`${query.to}T23:59:59.999+06:00`))]
              : []),
          ),
        )
        .groupBy(customerPayments.receivedBy, users.name),
    ]);

  const singleRow = itemModeRows.find((r) => r.mode === "SINGLE");
  const bulkRow = itemModeRows.find((r) => r.mode === "BULK");

  const singleRevDec = dec(singleRow?.revenue ?? 0);
  const bulkRevDec = dec(bulkRow?.revenue ?? 0);
  const totalRevenueDec = query.saleMode
    ? singleRevDec.plus(bulkRevDec)
    : dec(invoiceTotalsRows[0]?.revenue ?? 0);
  const totalDiscountDec = dec(invoiceTotalsRows[0]?.discount ?? 0);
  const cogsDec = dec(itemCostRows[0]?.cogs ?? 0);
  const grossProfitDec = totalRevenueDec.minus(cogsDec);
  const grossMarginPct = totalRevenueDec.greaterThan(0)
    ? grossProfitDec.div(totalRevenueDec).mul(100).toDecimalPlaces(2).toFixed(2)
    : "0.00";

  // Merge staff sales + staff Baki collections by userId
  const staffMap = new Map<
    string,
    {
      userId: string;
      staffName: string;
      salesCount: number;
      totalBilled: string;
      posCollected: string;
      bakiGiven: string;
      receiptCount: number;
      totalReceiptsCollected: string;
    }
  >();

  for (const s of staffSalesRows) {
    staffMap.set(s.userId, {
      userId: s.userId,
      staffName: s.staffName,
      salesCount: s.salesCount,
      totalBilled: s.totalBilled,
      posCollected: s.posCollected,
      bakiGiven: s.bakiGiven,
      receiptCount: 0,
      totalReceiptsCollected: "0.00",
    });
  }

  for (const p of staffPaymentRows) {
    const existing = staffMap.get(p.userId);
    if (existing) {
      existing.receiptCount = p.receiptCount;
      existing.totalReceiptsCollected = p.totalReceiptsCollected;
    } else {
      staffMap.set(p.userId, {
        userId: p.userId,
        staffName: p.staffName,
        salesCount: 0,
        totalBilled: "0.00",
        posCollected: "0.00",
        bakiGiven: "0.00",
        receiptCount: p.receiptCount,
        totalReceiptsCollected: p.totalReceiptsCollected,
      });
    }
  }

  return {
    summary: {
      totalRevenue: toMoneyString(totalRevenueDec),
      totalCostOfGoods: toMoneyString(cogsDec),
      grossProfit: toMoneyString(grossProfitDec),
      grossMarginPct,
      totalDiscount: toMoneyString(totalDiscountDec),
      singleRevenue: toMoneyString(singleRevDec),
      singleCount: singleRow?.count ?? 0,
      bulkRevenue: toMoneyString(bulkRevDec),
      bulkCount: bulkRow?.count ?? 0,
      belowSuggestedCount: itemCostRows[0]?.belowSuggestedCount ?? 0,
      belowCostCount: itemCostRows[0]?.belowCostCount ?? 0,
    },
    variances: variances.map((v) => ({
      ...v,
      variancePerUnit: dec(v.soldPrice).minus(dec(v.suggestedPrice)).toFixed(2),
    })),
    staffCollections: Array.from(staffMap.values()),
  };
}

export async function getBusinessReports(query: ProfitVarianceQuery) {
  const rowLimit = query.limit ?? 500;
  const baseSaleConditions = [eq(sales.status, "COMPLETED")];
  if (query.from) {
    baseSaleConditions.push(gte(sales.createdAt, new Date(`${query.from}T00:00:00.000+06:00`)));
  }
  if (query.to) {
    baseSaleConditions.push(lte(sales.createdAt, new Date(`${query.to}T23:59:59.999+06:00`)));
  }

  const saleConditions = [
    ...baseSaleConditions,
    ...(query.saleMode ? [eq(sales.defaultSaleMode, query.saleMode)] : []),
  ];
  const productSaleItemConditions = [
    ...baseSaleConditions,
    ...(query.saleMode ? [eq(saleItems.saleMode, query.saleMode)] : []),
  ];

  const purchaseConditions = [eq(purchases.status, "COMPLETED")];
  if (query.from) {
    purchaseConditions.push(gte(purchases.purchaseDate, query.from));
  }
  if (query.to) {
    purchaseConditions.push(lte(purchases.purchaseDate, query.to));
  }

  const [
    productProfitRaw,
    billWiseRaw,
    purchaseRows,
    purchaseOtherCostTotals,
    customerDueRows,
    supplierPayableRows,
    stockRows,
  ] = await Promise.all([
    // 1. Product-wise P&L
    db
      .select({
        productId: products.id,
        productName: products.name,
        productSku: products.sku,
        unitLabel: products.unitLabel,
        qtySold: sql<string>`COALESCE(SUM(${saleItems.qty}), 0)`,
        revenue: sql<string>`COALESCE(SUM(${saleItems.lineTotal}), 0)`,
        costOfGoods: sql<string>`COALESCE(SUM(${saleItems.qty} * ${saleItems.unitCostSnapshot}), 0)`,
      })
      .from(saleItems)
      .innerJoin(sales, eq(saleItems.saleId, sales.id))
      .innerJoin(products, eq(saleItems.productId, products.id))
      .where(and(...productSaleItemConditions))
      .groupBy(products.id, products.name, products.sku, products.unitLabel)
      .orderBy(desc(sql`COALESCE(SUM(${saleItems.lineTotal}), 0)`)),

    // 2. Bill-wise P&L + Sales Register
    db
      .select({
        saleId: sales.id,
        invoiceNo: sales.invoiceNo,
        soldAt: sales.createdAt,
        customerName: customers.name,
        defaultSaleMode: sales.defaultSaleMode,
        discountAmount: sales.discountAmount,
        totalAmount: sales.totalAmount,
        paidAmount: sales.paidAmount,
        dueAmount: sales.dueAmount,
        paymentStatus: sales.paymentStatus,
        itemCount: sql<number>`COUNT(${saleItems.id})::int`,
        costOfGoods: sql<string>`COALESCE(SUM(${saleItems.qty} * ${saleItems.unitCostSnapshot}), 0)`,
      })
      .from(sales)
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .leftJoin(saleItems, eq(sales.id, saleItems.saleId))
      .where(and(...saleConditions))
      .groupBy(
        sales.id,
        sales.invoiceNo,
        sales.createdAt,
        customers.name,
        sales.defaultSaleMode,
        sales.discountAmount,
        sales.totalAmount,
        sales.paidAmount,
        sales.dueAmount,
        sales.paymentStatus,
      )
      .orderBy(desc(sales.createdAt))
      .limit(rowLimit),

    // 3. Purchase (Stock-In) Register
    db
      .select({
        purchaseId: purchases.id,
        purchaseNo: purchases.purchaseNo,
        purchaseDate: purchases.purchaseDate,
        supplierName: suppliers.name,
        supplierInvoiceNo: purchases.supplierInvoiceNo,
        totalAmount: purchases.totalAmount,
        otherCostAmount: purchases.otherCostAmount,
        otherCostNote: purchases.otherCostNote,
        paidAmount: purchases.paidAmount,
        dueAmount: purchases.dueAmount,
        paymentStatus: purchases.paymentStatus,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .where(and(...purchaseConditions))
      .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt))
      .limit(rowLimit),

    db
      .select({
        totalOtherCost: sql<string>`COALESCE(SUM(${purchases.otherCostAmount}), 0)::numeric(14,2)::text`,
      })
      .from(purchases)
      .where(and(...purchaseConditions)),

    // 4. Customer Baki Due Report
    db
      .select({
        customerId: customers.id,
        name: customers.name,
        phone: customers.phone,
        customerType: customers.customerType,
        creditLimit: customers.creditLimit,
        currentDue: customers.currentDue,
      })
      .from(customers)
      .where(and(eq(customers.isActive, true), sql`${customers.currentDue} > 0`))
      .orderBy(desc(customers.currentDue)),

    // 5. Supplier Payable Report
    db
      .select({
        supplierId: suppliers.id,
        name: suppliers.name,
        phone: suppliers.phone,
        companyName: suppliers.companyName,
        currentPayable: suppliers.currentPayable,
      })
      .from(suppliers)
      .where(and(eq(suppliers.isActive, true), sql`${suppliers.currentPayable} > 0`))
      .orderBy(desc(suppliers.currentPayable)),

    // 6. Stock Valuation Report
    db
      .select({
        productId: products.id,
        name: products.name,
        sku: products.sku,
        unitLabel: products.unitLabel,
        currentStock: products.currentStock,
        reorderLevel: products.reorderLevel,
        weightedAvgCost: products.weightedAvgCost,
        suggestedSinglePrice: products.suggestedSinglePrice,
      })
      .from(products)
      .where(and(isNull(products.deletedAt), eq(products.isActive, true)))
      .orderBy(asc(products.name)),
  ]);

  const productProfitRows = productProfitRaw.map((r) => {
    const rev = dec(r.revenue);
    const cogs = dec(r.costOfGoods);
    const profit = rev.minus(cogs);
    const marginPct = rev.greaterThan(0)
      ? profit.div(rev).mul(100).toDecimalPlaces(2).toFixed(2)
      : "0.00";
    return {
      productId: r.productId,
      productName: r.productName,
      productSku: r.productSku,
      unitLabel: r.unitLabel,
      qtySold: r.qtySold,
      revenue: toMoneyString(rev),
      costOfGoods: toMoneyString(cogs),
      profit: toMoneyString(profit),
      marginPct,
    };
  });

  const billWiseProfitRows = billWiseRaw.map((b) => {
    const total = dec(b.totalAmount);
    const cogs = dec(b.costOfGoods);
    const profit = total.minus(cogs);
    const marginPct = total.greaterThan(0)
      ? profit.div(total).mul(100).toDecimalPlaces(2).toFixed(2)
      : "0.00";
    return {
      saleId: b.saleId,
      invoiceNo: b.invoiceNo,
      soldAt: b.soldAt,
      customerName: b.customerName,
      defaultSaleMode: b.defaultSaleMode,
      itemCount: b.itemCount,
      discountAmount: b.discountAmount,
      totalAmount: b.totalAmount,
      costOfGoods: toMoneyString(cogs),
      profit: toMoneyString(profit),
      marginPct,
      paidAmount: b.paidAmount,
      dueAmount: b.dueAmount,
      paymentStatus: b.paymentStatus,
    };
  });

  const stockValuationRows = stockRows.map((p) => {
    const qty = dec(p.currentStock);
    const avgCost = dec(p.weightedAvgCost);
    const singlePrice = dec(p.suggestedSinglePrice);
    const stockValue = qty.mul(avgCost);
    const retailValue = qty.mul(singlePrice);
    return {
      productId: p.productId,
      name: p.name,
      sku: p.sku,
      unitLabel: p.unitLabel,
      currentStock: p.currentStock,
      reorderLevel: p.reorderLevel,
      weightedAvgCost: p.weightedAvgCost,
      stockValue: toMoneyString(stockValue),
      retailValue: toMoneyString(retailValue),
      isLowStock: qty.lessThanOrEqualTo(dec(p.reorderLevel)),
    };
  });

  const totalPurchaseOtherCost = toMoneyString(
    dec(purchaseOtherCostTotals[0]?.totalOtherCost ?? 0),
  );
  const purchaseRowsWithLanded = purchaseRows.map((p) => {
    const otherDec = dec(p.otherCostAmount);
    return {
      ...p,
      landedTotal: toMoneyString(dec(p.totalAmount).plus(otherDec)),
    };
  });

  return {
    totalPurchaseOtherCost,
    productProfitRows,
    billWiseProfitRows,
    purchaseRows: purchaseRowsWithLanded,
    customerDueRows,
    supplierPayableRows,
    stockValuationRows,
  };
}

function toBdDateString(date: Date): string {
  return new Date(date.getTime() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export async function getCustomerStatementReport(query: CustomerStatementQuery) {
  const fromDate = query.from ? new Date(`${query.from}T00:00:00.000+06:00`) : null;
  const toDate = query.to ? new Date(`${query.to}T23:59:59.999+06:00`) : null;

  if (!query.customerId) {
    const salesConds = [eq(sales.status, "COMPLETED")];
    if (fromDate) salesConds.push(gte(sales.createdAt, fromDate));
    if (toDate) salesConds.push(lte(sales.createdAt, toDate));
    if (query.saleMode) salesConds.push(eq(sales.defaultSaleMode, query.saleMode));

    const payConds = [eq(customerPayments.status, "COMPLETED")];
    if (fromDate) payConds.push(gte(customerPayments.paidAt, fromDate));
    if (toDate) payConds.push(lte(customerPayments.paidAt, toDate));

    const [customerList, salesAgg, paymentsAgg] = await Promise.all([
      db
        .select({
          id: customers.id,
          name: customers.name,
          phone: customers.phone,
          customerType: customers.customerType,
          creditLimit: customers.creditLimit,
          currentDue: customers.currentDue,
        })
        .from(customers)
        .where(isNull(customers.deletedAt))
        .orderBy(desc(customers.currentDue), asc(customers.name)),
      db
        .select({
          customerId: sales.customerId,
          billed: sql<string>`COALESCE(SUM(${sales.totalAmount}), 0)::numeric(14,2)::text`,
          count: sql<number>`count(*)::int`,
        })
        .from(sales)
        .where(and(...salesConds))
        .groupBy(sales.customerId),
      db
        .select({
          customerId: customerPayments.customerId,
          paid: sql<string>`COALESCE(SUM(${customerPayments.amount}), 0)::numeric(14,2)::text`,
          count: sql<number>`count(*)::int`,
        })
        .from(customerPayments)
        .where(and(...payConds))
        .groupBy(customerPayments.customerId),
    ]);

    const salesMap = new Map(salesAgg.map((r) => [r.customerId, r]));
    const payMap = new Map(paymentsAgg.map((r) => [r.customerId, r]));

    const customerSummaries = customerList.map((c) => {
      const s = salesMap.get(c.id);
      const p = payMap.get(c.id);
      return {
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        customerType: c.customerType,
        creditLimit: c.creditLimit,
        currentDue: c.currentDue,
        periodBilled: s?.billed ?? "0.00",
        periodPaid: p?.paid ?? "0.00",
        invoiceCount: s?.count ?? 0,
        paymentCount: p?.count ?? 0,
      };
    });

    return {
      mode: "summary" as const,
      customerSummaries,
    };
  }

  const customerRows = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      address: customers.address,
      customerType: customers.customerType,
      creditLimit: customers.creditLimit,
      currentDue: customers.currentDue,
    })
    .from(customers)
    .where(and(eq(customers.id, query.customerId), isNull(customers.deletedAt)))
    .limit(1);

  const customer = customerRows[0];
  if (!customer) {
    throw new NotFoundError("Customer not found", "CUSTOMER_NOT_FOUND");
  }

  const salesConds = [eq(sales.customerId, query.customerId), eq(sales.status, "COMPLETED")];
  if (fromDate) salesConds.push(gte(sales.createdAt, fromDate));
  if (toDate) salesConds.push(lte(sales.createdAt, toDate));
  if (query.saleMode) salesConds.push(eq(sales.defaultSaleMode, query.saleMode));

  const payConds = [
    eq(customerPayments.customerId, query.customerId),
    eq(customerPayments.status, "COMPLETED"),
  ];
  if (fromDate) payConds.push(gte(customerPayments.paidAt, fromDate));
  if (toDate) payConds.push(lte(customerPayments.paidAt, toDate));

  const [saleRows, paymentRows, afterToSalesRes, afterToPaymentsRes] = await Promise.all([
    db
      .select({
        id: sales.id,
        invoiceNo: sales.invoiceNo,
        defaultSaleMode: sales.defaultSaleMode,
        totalAmount: sales.totalAmount,
        paidAmount: sales.paidAmount,
        dueAmount: sales.dueAmount,
        paymentStatus: sales.paymentStatus,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .where(and(...salesConds))
      .orderBy(asc(sales.createdAt)),
    db
      .select({
        id: customerPayments.id,
        receiptNo: customerPayments.receiptNo,
        amount: customerPayments.amount,
        paymentMethod: customerPayments.paymentMethod,
        referenceNo: customerPayments.referenceNo,
        receivedByName: users.name,
        paidAt: customerPayments.paidAt,
      })
      .from(customerPayments)
      .innerJoin(users, eq(customerPayments.receivedBy, users.id))
      .where(and(...payConds))
      .orderBy(asc(customerPayments.paidAt)),
    toDate
      ? db
          .select({
            total: sql<string>`COALESCE(SUM(${sales.totalAmount}), 0)::numeric(14,2)::text`,
          })
          .from(sales)
          .where(
            and(
              eq(sales.customerId, query.customerId),
              eq(sales.status, "COMPLETED"),
              gt(sales.createdAt, toDate),
            ),
          )
      : Promise.resolve([{ total: "0.00" }]),
    toDate
      ? db
          .select({
            total: sql<string>`COALESCE(SUM(${customerPayments.amount}), 0)::numeric(14,2)::text`,
          })
          .from(customerPayments)
          .where(
            and(
              eq(customerPayments.customerId, query.customerId),
              eq(customerPayments.status, "COMPLETED"),
              gt(customerPayments.paidAt, toDate),
            ),
          )
      : Promise.resolve([{ total: "0.00" }]),
  ]);

  const totalBilledDec = saleRows.reduce((acc, s) => acc.plus(dec(s.totalAmount)), dec(0));
  const totalPaidDec = paymentRows.reduce((acc, p) => acc.plus(dec(p.amount)), dec(0));
  const billedAfterToDec = dec(afterToSalesRes[0]?.total ?? 0);
  const paidAfterToDec = dec(afterToPaymentsRes[0]?.total ?? 0);

  const closingDueDec = dec(customer.currentDue).minus(billedAfterToDec.minus(paidAfterToDec));
  const openingDueDec = closingDueDec.minus(totalBilledDec.minus(totalPaidDec));

  // Group by BD date (YYYY-MM-DD)
  const dayMap = new Map<
    string,
    {
      date: string;
      invoiceCount: number;
      paymentCount: number;
      billedDec: ReturnType<typeof dec>;
      paidDec: ReturnType<typeof dec>;
      invoiceNos: string[];
      receiptNos: string[];
    }
  >();

  const ensureDay = (date: string) => {
    let entry = dayMap.get(date);
    if (!entry) {
      entry = {
        date,
        invoiceCount: 0,
        paymentCount: 0,
        billedDec: dec(0),
        paidDec: dec(0),
        invoiceNos: [],
        receiptNos: [],
      };
      dayMap.set(date, entry);
    }
    return entry;
  };

  for (const s of saleRows) {
    const d = toBdDateString(new Date(s.createdAt));
    const entry = ensureDay(d);
    entry.invoiceCount += 1;
    entry.billedDec = entry.billedDec.plus(dec(s.totalAmount));
    entry.invoiceNos.push(s.invoiceNo);
  }

  for (const p of paymentRows) {
    const d = toBdDateString(new Date(p.paidAt));
    const entry = ensureDay(d);
    entry.paymentCount += 1;
    entry.paidDec = entry.paidDec.plus(dec(p.amount));
    entry.receiptNos.push(p.receiptNo);
  }

  let runningDayDue = openingDueDec;
  const dailyRows = Array.from(dayMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => {
      const netDec = entry.billedDec.minus(entry.paidDec);
      runningDayDue = runningDayDue.plus(netDec);
      return {
        date: entry.date,
        invoiceCount: entry.invoiceCount,
        paymentCount: entry.paymentCount,
        billedAmount: toMoneyString(entry.billedDec),
        paidAmount: toMoneyString(entry.paidDec),
        netChange: toMoneyString(netDec),
        closingDue: toMoneyString(runningDayDue),
        invoiceNos: entry.invoiceNos,
        receiptNos: entry.receiptNos,
      };
    });

  // Chronological transactions with running balance
  const rawTx = [
    ...saleRows.map((s) => ({
      id: s.id,
      type: "SALE" as const,
      date: s.createdAt,
      referenceNo: s.invoiceNo,
      modeOrMethod: s.defaultSaleMode === "BULK" ? "Wholesale" : "Single Retail",
      billedAmount: s.totalAmount,
      paidAmount: "0.00",
      status: s.paymentStatus,
    })),
    ...paymentRows.map((p) => ({
      id: p.id,
      type: "PAYMENT" as const,
      date: p.paidAt,
      referenceNo: p.receiptNo,
      modeOrMethod: p.paymentMethod + (p.referenceNo ? ` · ${p.referenceNo}` : ""),
      billedAmount: "0.00",
      paidAmount: p.amount,
      status: p.receivedByName,
    })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let runningTxDue = openingDueDec;
  const transactions = rawTx.map((tx) => {
    runningTxDue = runningTxDue.plus(dec(tx.billedAmount)).minus(dec(tx.paidAmount));
    return {
      ...tx,
      balanceAfter: toMoneyString(runningTxDue),
    };
  });

  return {
    mode: "detail" as const,
    customer,
    summary: {
      openingDue: toMoneyString(openingDueDec),
      totalBilled: toMoneyString(totalBilledDec),
      totalPaid: toMoneyString(totalPaidDec),
      closingDue: toMoneyString(closingDueDec),
      currentDue: customer.currentDue,
      invoiceCount: saleRows.length,
      paymentCount: paymentRows.length,
    },
    dailyRows,
    transactions,
  };
}
