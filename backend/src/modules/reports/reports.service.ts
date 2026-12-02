import { and, asc, desc, eq, gt, gte, ilike, isNull, lte, ne, or, sql } from "drizzle-orm";
import { db } from "../../config/database.js";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { NotFoundError } from "../../common/errors/AppError.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import {
  customerPayments,
  customers,
  expenses,
  products,
  profitPayments,
  purchases,
  saleItems,
  sales,
  supplierPayments,
  suppliers,
  users,
} from "../../db/schema/index.js";
import type {
  CustomerStatementQuery,
  ProfitVarianceQuery,
  SupplierStatementQuery,
} from "./reports.schema.js";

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

  const expenseConditions = [eq(expenses.status, "COMPLETED")];
  if (query.from) {
    expenseConditions.push(gte(expenses.expenseDate, query.from));
  }
  if (query.to) {
    expenseConditions.push(lte(expenses.expenseDate, query.to));
  }

  const [
    productProfitRaw,
    billWiseRaw,
    purchaseRows,
    purchaseOtherCostTotals,
    customerDueRows,
    supplierPayableRows,
    stockRows,
    operatingExpensesTotals,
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

    // 7. Operating Expenses total
    db
      .select({
        totalOperatingExpenses: sql<string>`COALESCE(SUM(${expenses.amount}), 0)::numeric(14,2)::text`,
      })
      .from(expenses)
      .where(and(...expenseConditions)),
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
  const totalOperatingExpenses = toMoneyString(
    dec(operatingExpensesTotals[0]?.totalOperatingExpenses ?? 0),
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
    totalOperatingExpenses,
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
    .where(eq(customers.id, query.customerId))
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

export async function getSupplierStatementReport(query: SupplierStatementQuery) {
  const fromDate = query.from ? new Date(`${query.from}T00:00:00.000+06:00`) : null;
  const toDate = query.to ? new Date(`${query.to}T23:59:59.999+06:00`) : null;

  if (!query.supplierId) {
    const purConds = [eq(purchases.status, "COMPLETED")];
    if (query.from) purConds.push(gte(purchases.purchaseDate, query.from));
    if (query.to) purConds.push(lte(purchases.purchaseDate, query.to));

    const payConds = [eq(supplierPayments.status, "COMPLETED")];
    if (fromDate) payConds.push(gte(supplierPayments.paidAt, fromDate));
    if (toDate) payConds.push(lte(supplierPayments.paidAt, toDate));

    const [supplierList, purchasesAgg, paymentsAgg] = await Promise.all([
      db
        .select({
          id: suppliers.id,
          name: suppliers.name,
          phone: suppliers.phone,
          companyName: suppliers.companyName,
          currentPayable: suppliers.currentPayable,
        })
        .from(suppliers)
        .orderBy(desc(suppliers.currentPayable), asc(suppliers.name)),
      db
        .select({
          supplierId: purchases.supplierId,
          billed: sql<string>`COALESCE(SUM(${purchases.totalAmount}), 0)::numeric(14,2)::text`,
          count: sql<number>`count(*)::int`,
        })
        .from(purchases)
        .where(and(...purConds))
        .groupBy(purchases.supplierId),
      db
        .select({
          supplierId: supplierPayments.supplierId,
          paid: sql<string>`COALESCE(SUM(${supplierPayments.amount}), 0)::numeric(14,2)::text`,
          count: sql<number>`count(*)::int`,
        })
        .from(supplierPayments)
        .where(and(...payConds))
        .groupBy(supplierPayments.supplierId),
    ]);

    const purMap = new Map(purchasesAgg.map((r) => [r.supplierId, r]));
    const payMap = new Map(paymentsAgg.map((r) => [r.supplierId, r]));

    const supplierSummaries = supplierList.map((s) => {
      const p = purMap.get(s.id);
      const pm = payMap.get(s.id);
      return {
        supplierId: s.id,
        name: s.name,
        phone: s.phone,
        companyName: s.companyName,
        currentPayable: s.currentPayable,
        periodBilled: p?.billed ?? "0.00",
        periodPaid: pm?.paid ?? "0.00",
        receiveCount: p?.count ?? 0,
        paymentCount: pm?.count ?? 0,
      };
    });

    return {
      mode: "summary" as const,
      supplierSummaries,
    };
  }

  const supplierRows = await db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      phone: suppliers.phone,
      companyName: suppliers.companyName,
      address: suppliers.address,
      currentPayable: suppliers.currentPayable,
    })
    .from(suppliers)
    .where(eq(suppliers.id, query.supplierId))
    .limit(1);

  const supplier = supplierRows[0];
  if (!supplier) {
    throw new NotFoundError("Supplier not found", "SUPPLIER_NOT_FOUND");
  }

  const purConds = [eq(purchases.supplierId, query.supplierId), eq(purchases.status, "COMPLETED")];
  if (query.from) purConds.push(gte(purchases.purchaseDate, query.from));
  if (query.to) purConds.push(lte(purchases.purchaseDate, query.to));

  const payConds = [
    eq(supplierPayments.supplierId, query.supplierId),
    eq(supplierPayments.status, "COMPLETED"),
  ];
  if (fromDate) payConds.push(gte(supplierPayments.paidAt, fromDate));
  if (toDate) payConds.push(lte(supplierPayments.paidAt, toDate));

  const [purchaseRows, paymentRows, afterToPurRes, afterToPayRes] = await Promise.all([
    db
      .select({
        id: purchases.id,
        purchaseNo: purchases.purchaseNo,
        supplierInvoiceNo: purchases.supplierInvoiceNo,
        purchaseDate: purchases.purchaseDate,
        totalAmount: purchases.totalAmount,
        paidAmount: purchases.paidAmount,
        dueAmount: purchases.dueAmount,
        paymentStatus: purchases.paymentStatus,
        createdAt: purchases.createdAt,
      })
      .from(purchases)
      .where(and(...purConds))
      .orderBy(asc(purchases.purchaseDate), asc(purchases.createdAt)),
    db
      .select({
        id: supplierPayments.id,
        voucherNo: supplierPayments.voucherNo,
        amount: supplierPayments.amount,
        paymentMethod: supplierPayments.paymentMethod,
        referenceNo: supplierPayments.referenceNo,
        paidByName: users.name,
        paidAt: supplierPayments.paidAt,
      })
      .from(supplierPayments)
      .innerJoin(users, eq(supplierPayments.paidBy, users.id))
      .where(and(...payConds))
      .orderBy(asc(supplierPayments.paidAt)),
    query.to
      ? db
          .select({
            total: sql<string>`COALESCE(SUM(${purchases.totalAmount}), 0)::numeric(14,2)::text`,
          })
          .from(purchases)
          .where(
            and(
              eq(purchases.supplierId, query.supplierId),
              eq(purchases.status, "COMPLETED"),
              gt(purchases.purchaseDate, query.to),
            ),
          )
      : Promise.resolve([{ total: "0.00" }]),
    toDate
      ? db
          .select({
            total: sql<string>`COALESCE(SUM(${supplierPayments.amount}), 0)::numeric(14,2)::text`,
          })
          .from(supplierPayments)
          .where(
            and(
              eq(supplierPayments.supplierId, query.supplierId),
              eq(supplierPayments.status, "COMPLETED"),
              gt(supplierPayments.paidAt, toDate),
            ),
          )
      : Promise.resolve([{ total: "0.00" }]),
  ]);

  const totalBilledDec = purchaseRows.reduce((acc, p) => acc.plus(dec(p.totalAmount)), dec(0));
  const totalPaidDec = paymentRows.reduce((acc, p) => acc.plus(dec(p.amount)), dec(0));
  const billedAfterToDec = dec(afterToPurRes[0]?.total ?? 0);
  const paidAfterToDec = dec(afterToPayRes[0]?.total ?? 0);

  const closingPayableDec = dec(supplier.currentPayable).minus(
    billedAfterToDec.minus(paidAfterToDec),
  );
  const openingPayableDec = closingPayableDec.minus(totalBilledDec.minus(totalPaidDec));

  const dayMap = new Map<
    string,
    {
      date: string;
      receiveCount: number;
      paymentCount: number;
      billedDec: ReturnType<typeof dec>;
      paidDec: ReturnType<typeof dec>;
    }
  >();

  const ensureDay = (date: string) => {
    let entry = dayMap.get(date);
    if (!entry) {
      entry = {
        date,
        receiveCount: 0,
        paymentCount: 0,
        billedDec: dec(0),
        paidDec: dec(0),
      };
      dayMap.set(date, entry);
    }
    return entry;
  };

  for (const p of purchaseRows) {
    const entry = ensureDay(p.purchaseDate);
    entry.receiveCount += 1;
    entry.billedDec = entry.billedDec.plus(dec(p.totalAmount));
  }

  for (const pm of paymentRows) {
    const d = toBdDateString(new Date(pm.paidAt));
    const entry = ensureDay(d);
    entry.paymentCount += 1;
    entry.paidDec = entry.paidDec.plus(dec(pm.amount));
  }

  let runningDayPayable = openingPayableDec;
  const dailyRows = Array.from(dayMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => {
      const netDec = entry.billedDec.minus(entry.paidDec);
      runningDayPayable = runningDayPayable.plus(netDec);
      return {
        date: entry.date,
        receiveCount: entry.receiveCount,
        paymentCount: entry.paymentCount,
        billedAmount: toMoneyString(entry.billedDec),
        paidAmount: toMoneyString(entry.paidDec),
        netChange: toMoneyString(netDec),
        closingPayable: toMoneyString(runningDayPayable),
      };
    });

  const rawTx = [
    ...purchaseRows.map((p) => ({
      id: p.id,
      type: "PURCHASE" as const,
      date: p.createdAt,
      referenceNo: p.purchaseNo,
      modeOrMethod: p.supplierInvoiceNo ? `Bill: ${p.supplierInvoiceNo}` : "Stock-In Receive",
      billedAmount: p.totalAmount,
      paidAmount: "0.00",
      status: p.paymentStatus,
    })),
    ...paymentRows.map((pm) => ({
      id: pm.id,
      type: "PAYMENT" as const,
      date: pm.paidAt,
      referenceNo: pm.voucherNo,
      modeOrMethod: pm.paymentMethod + (pm.referenceNo ? ` · ${pm.referenceNo}` : ""),
      billedAmount: "0.00",
      paidAmount: pm.amount,
      status: pm.paidByName,
    })),
  ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let runningTxPayable = openingPayableDec;
  const transactions = rawTx.map((tx) => {
    runningTxPayable = runningTxPayable.plus(dec(tx.billedAmount)).minus(dec(tx.paidAmount));
    return {
      ...tx,
      balanceAfter: toMoneyString(runningTxPayable),
    };
  });

  return {
    mode: "detail" as const,
    supplier,
    summary: {
      openingPayable: toMoneyString(openingPayableDec),
      totalBilled: toMoneyString(totalBilledDec),
      totalPaid: toMoneyString(totalPaidDec),
      closingPayable: toMoneyString(closingPayableDec),
      currentPayable: supplier.currentPayable,
      receiveCount: purchaseRows.length,
      paymentCount: paymentRows.length,
    },
    dailyRows,
    transactions,
  };
}

export interface GlobalSearchItem {
  id: string;
  category:
    | "Product"
    | "Customer"
    | "Supplier"
    | "Sale Invoice"
    | "Purchase"
    | "Receipt"
    | "Voucher"
    | "Expense"
    | "User";
  title: string;
  subtitle: string;
  badge?: string;
  href: string;
}

export async function globalDeepSearch(
  rawQuery: string,
  limitPerGroup: number,
  permissions: Set<string>,
): Promise<{ items: GlobalSearchItem[] }> {
  const q = `%${rawQuery.trim()}%`;
  const lim = Math.min(Math.max(limitPerGroup, 1), 8);

  const [
    productRows,
    customerRows,
    supplierRows,
    saleRows,
    purchaseRows,
    receiptRows,
    voucherRows,
    expenseRows,
    userRows,
  ] = await Promise.all([
    permissions.has(PERMISSIONS.PRODUCTS_READ)
      ? db
          .select({
            id: products.id,
            name: products.name,
            sku: products.sku,
            currentStock: products.currentStock,
            unitLabel: products.unitLabel,
            suggestedSinglePrice: products.suggestedSinglePrice,
          })
          .from(products)
          .where(
            and(
              isNull(products.deletedAt),
              or(
                ilike(products.name, q),
                ilike(products.nameBn, q),
                ilike(products.sku, q),
                ilike(products.barcode, q),
              ),
            ),
          )
          .limit(lim)
      : Promise.resolve([]),

    permissions.has(PERMISSIONS.CUSTOMERS_READ)
      ? db
          .select({
            id: customers.id,
            name: customers.name,
            phone: customers.phone,
            customerType: customers.customerType,
            currentDue: customers.currentDue,
          })
          .from(customers)
          .where(or(ilike(customers.name, q), ilike(customers.phone, q)))
          .limit(lim)
      : Promise.resolve([]),

    permissions.has(PERMISSIONS.SUPPLIERS_READ)
      ? db
          .select({
            id: suppliers.id,
            name: suppliers.name,
            phone: suppliers.phone,
            companyName: suppliers.companyName,
            currentPayable: suppliers.currentPayable,
          })
          .from(suppliers)
          .where(
            or(
              ilike(suppliers.name, q),
              ilike(suppliers.phone, q),
              ilike(suppliers.companyName, q),
            ),
          )
          .limit(lim)
      : Promise.resolve([]),

    permissions.has(PERMISSIONS.SALES_READ)
      ? db
          .select({
            id: sales.id,
            invoiceNo: sales.invoiceNo,
            customerName: customers.name,
            totalAmount: sales.totalAmount,
            paymentStatus: sales.paymentStatus,
          })
          .from(sales)
          .innerJoin(customers, eq(sales.customerId, customers.id))
          .where(or(ilike(sales.invoiceNo, q), ilike(customers.name, q)))
          .orderBy(desc(sales.createdAt))
          .limit(lim)
      : Promise.resolve([]),

    permissions.has(PERMISSIONS.PURCHASES_READ)
      ? db
          .select({
            id: purchases.id,
            purchaseNo: purchases.purchaseNo,
            supplierInvoiceNo: purchases.supplierInvoiceNo,
            supplierName: suppliers.name,
            totalAmount: purchases.totalAmount,
            purchaseDate: purchases.purchaseDate,
          })
          .from(purchases)
          .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
          .where(
            or(
              ilike(purchases.purchaseNo, q),
              ilike(purchases.supplierInvoiceNo, q),
              ilike(purchases.challanNo, q),
              ilike(purchases.gatepassNo, q),
              ilike(suppliers.name, q),
            ),
          )
          .orderBy(desc(purchases.purchaseDate))
          .limit(lim)
      : Promise.resolve([]),

    permissions.has(PERMISSIONS.PAYMENTS_READ)
      ? db
          .select({
            id: customerPayments.id,
            receiptNo: customerPayments.receiptNo,
            customerName: customers.name,
            amount: customerPayments.amount,
            paymentMethod: customerPayments.paymentMethod,
          })
          .from(customerPayments)
          .innerJoin(customers, eq(customerPayments.customerId, customers.id))
          .where(or(ilike(customerPayments.receiptNo, q), ilike(customers.name, q)))
          .orderBy(desc(customerPayments.paidAt))
          .limit(lim)
      : Promise.resolve([]),

    permissions.has(PERMISSIONS.PAYMENTS_READ)
      ? db
          .select({
            id: supplierPayments.id,
            voucherNo: supplierPayments.voucherNo,
            supplierName: suppliers.name,
            amount: supplierPayments.amount,
            paymentMethod: supplierPayments.paymentMethod,
          })
          .from(supplierPayments)
          .innerJoin(suppliers, eq(supplierPayments.supplierId, suppliers.id))
          .where(or(ilike(supplierPayments.voucherNo, q), ilike(suppliers.name, q)))
          .orderBy(desc(supplierPayments.paidAt))
          .limit(lim)
      : Promise.resolve([]),

    permissions.has(PERMISSIONS.EXPENSES_READ)
      ? db
          .select({
            id: expenses.id,
            expenseNo: expenses.expenseNo,
            title: expenses.title,
            category: expenses.category,
            amount: expenses.amount,
            expenseDate: expenses.expenseDate,
          })
          .from(expenses)
          .where(
            or(
              ilike(expenses.expenseNo, q),
              ilike(expenses.title, q),
              ilike(expenses.category, q),
            ),
          )
          .orderBy(desc(expenses.expenseDate))
          .limit(lim)
      : Promise.resolve([]),

    permissions.has(PERMISSIONS.USERS_READ)
      ? db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
          })
          .from(users)
          .where(or(ilike(users.name, q), ilike(users.email, q)))
          .limit(lim)
      : Promise.resolve([]),
  ]);

  const items: GlobalSearchItem[] = [
    ...productRows.map((p) => ({
      id: p.id,
      category: "Product" as const,
      title: p.name,
      subtitle: `${p.sku} · Stock: ${Number(p.currentStock)} ${p.unitLabel}`,
      badge: `৳${Number(p.suggestedSinglePrice).toFixed(2)}`,
      href: `/products?search=${encodeURIComponent(p.sku)}`,
    })),
    ...customerRows.map((c) => ({
      id: c.id,
      category: "Customer" as const,
      title: c.name,
      subtitle: `${c.phone ?? "No phone"} · ${c.customerType}`,
      badge: Number(c.currentDue) > 0 ? `Due ৳${Number(c.currentDue).toFixed(2)}` : "Clear",
      href: `/customers?search=${encodeURIComponent(c.name)}`,
    })),
    ...supplierRows.map((s) => ({
      id: s.id,
      category: "Supplier" as const,
      title: s.name,
      subtitle: [s.companyName, s.phone].filter(Boolean).join(" · ") || "Supplier",
      badge:
        Number(s.currentPayable) > 0 ? `Payable ৳${Number(s.currentPayable).toFixed(2)}` : "Clear",
      href: `/suppliers?search=${encodeURIComponent(s.name)}`,
    })),
    ...saleRows.map((s) => ({
      id: s.id,
      category: "Sale Invoice" as const,
      title: s.invoiceNo,
      subtitle: `${s.customerName} · ${s.paymentStatus}`,
      badge: `৳${Number(s.totalAmount).toFixed(2)}`,
      href: `/sales?search=${encodeURIComponent(s.invoiceNo)}`,
    })),
    ...purchaseRows.map((p) => ({
      id: p.id,
      category: "Purchase" as const,
      title: p.purchaseNo,
      subtitle: `${p.supplierName} · ${p.purchaseDate}`,
      badge: `৳${Number(p.totalAmount).toFixed(2)}`,
      href: `/purchases?search=${encodeURIComponent(p.purchaseNo)}`,
    })),
    ...receiptRows.map((r) => ({
      id: r.id,
      category: "Receipt" as const,
      title: r.receiptNo,
      subtitle: `${r.customerName} · ${r.paymentMethod}`,
      badge: `৳${Number(r.amount).toFixed(2)}`,
      href: `/payments`,
    })),
    ...voucherRows.map((v) => ({
      id: v.id,
      category: "Voucher" as const,
      title: v.voucherNo,
      subtitle: `${v.supplierName} · ${v.paymentMethod}`,
      badge: `৳${Number(v.amount).toFixed(2)}`,
      href: `/payments`,
    })),
    ...expenseRows.map((e) => ({
      id: e.id,
      category: "Expense" as const,
      title: `${e.expenseNo} · ${e.title}`,
      subtitle: `${e.category} · ${e.expenseDate}`,
      badge: `৳${Number(e.amount).toFixed(2)}`,
      href: `/expenses?search=${encodeURIComponent(e.expenseNo)}`,
    })),
    ...userRows.map((u) => ({
      id: u.id,
      category: "User" as const,
      title: u.name,
      subtitle: u.email,
      href: `/admin/users`,
    })),
  ];

  return { items };
}

export async function getLandedCostPaymentsReport(query: SupplierStatementQuery) {
  const conds = [eq(purchases.status, "COMPLETED")];
  if (query.supplierId) conds.push(eq(purchases.supplierId, query.supplierId));
  if (query.from) conds.push(gte(purchases.purchaseDate, query.from));
  if (query.to) conds.push(lte(purchases.purchaseDate, query.to));

  const rows = await db
    .select({
      id: purchases.id,
      purchaseNo: purchases.purchaseNo,
      purchaseDate: purchases.purchaseDate,
      supplierId: purchases.supplierId,
      supplierName: suppliers.name,
      challanNo: purchases.challanNo,
      challanDate: purchases.challanDate,
      supplierInvoiceNo: purchases.supplierInvoiceNo,
      purchaseAmount: purchases.totalAmount,
      otherCostAmount: purchases.otherCostAmount,
      paidAmount: purchases.paidAmount,
      dueAmount: purchases.dueAmount,
      paymentStatus: purchases.paymentStatus,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .where(and(...conds))
    .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt));

  let totalPurchaseCost = dec(0);
  let totalOtherCost = dec(0);
  let totalLandedCost = dec(0);
  let totalPaid = dec(0);
  let totalDue = dec(0);

  const enriched = rows.map((r) => {
    const purDec = dec(r.purchaseAmount);
    const otherDec = dec(r.otherCostAmount ?? 0);
    const landedDec = purDec.plus(otherDec);
    const paidDec = dec(r.paidAmount);
    const dueDec = dec(r.dueAmount);

    totalPurchaseCost = totalPurchaseCost.plus(purDec);
    totalOtherCost = totalOtherCost.plus(otherDec);
    totalLandedCost = totalLandedCost.plus(landedDec);
    totalPaid = totalPaid.plus(paidDec);
    totalDue = totalDue.plus(dueDec);

    return {
      ...r,
      landedCost: toMoneyString(landedDec),
    };
  });

  return {
    summary: {
      receiveCount: enriched.length,
      totalPurchaseCost: toMoneyString(totalPurchaseCost),
      totalOtherCost: toMoneyString(totalOtherCost),
      totalLandedCost: toMoneyString(totalLandedCost),
      totalPaid: toMoneyString(totalPaid),
      totalDue: toMoneyString(totalDue),
    },
    rows: enriched,
  };
}

export async function getProfitPaymentsReport(query: SupplierStatementQuery) {
  const conds = [eq(profitPayments.status, "COMPLETED")];
  if (query.supplierId) conds.push(eq(profitPayments.supplierId, query.supplierId));
  if (query.from) conds.push(gte(profitPayments.paymentDate, query.from));
  if (query.to) conds.push(lte(profitPayments.paymentDate, query.to));

  const rows = await db
    .select({
      id: profitPayments.id,
      voucherNo: profitPayments.voucherNo,
      paymentDate: profitPayments.paymentDate,
      supplierId: profitPayments.supplierId,
      supplierName: suppliers.name,
      paymentMethod: profitPayments.paymentMethod,
      referenceNo: profitPayments.referenceNo,
      amount: profitPayments.amount,
      notes: profitPayments.notes,
      paidByName: users.name,
      challanCount: sql<number>`(SELECT count(*)::int FROM profit_payment_allocations ppa WHERE ppa.profit_payment_id = ${profitPayments.id})`,
      attachmentCount: sql<number>`(SELECT count(*)::int FROM profit_payment_attachments pat WHERE pat.profit_payment_id = ${profitPayments.id})`,
    })
    .from(profitPayments)
    .leftJoin(suppliers, eq(profitPayments.supplierId, suppliers.id))
    .innerJoin(users, eq(profitPayments.paidBy, users.id))
    .where(and(...conds))
    .orderBy(desc(profitPayments.paymentDate), desc(profitPayments.createdAt));

  let totalProfitPaid = dec(0);
  let cashTotal = dec(0);
  let bkashTotal = dec(0);
  let nagadTotal = dec(0);
  let bankTotal = dec(0);
  let cardTotal = dec(0);

  for (const r of rows) {
    const amt = dec(r.amount);
    totalProfitPaid = totalProfitPaid.plus(amt);
    if (r.paymentMethod === "CASH") cashTotal = cashTotal.plus(amt);
    else if (r.paymentMethod === "BKASH") bkashTotal = bkashTotal.plus(amt);
    else if (r.paymentMethod === "NAGAD") nagadTotal = nagadTotal.plus(amt);
    else if (r.paymentMethod === "BANK") bankTotal = bankTotal.plus(amt);
    else if (r.paymentMethod === "CARD") cardTotal = cardTotal.plus(amt);
  }

  return {
    summary: {
      voucherCount: rows.length,
      totalProfitPaid: toMoneyString(totalProfitPaid),
      cashTotal: toMoneyString(cashTotal),
      bkashTotal: toMoneyString(bkashTotal),
      nagadTotal: toMoneyString(nagadTotal),
      bankTotal: toMoneyString(bankTotal),
      cardTotal: toMoneyString(cardTotal),
    },
    rows,
  };
}
