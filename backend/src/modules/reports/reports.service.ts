import { and, asc, desc, eq, gte, isNull, lte, ne, sql } from "drizzle-orm";
import { db } from "../../config/database.js";
import { dec, toMoneyString } from "../../common/utils/decimal.js";
import {
  customerPayments,
  customers,
  products,
  saleItems,
  sales,
  supplierPayments,
  suppliers,
  users,
} from "../../db/schema/index.js";
import type { ProfitVarianceQuery } from "./reports.schema.js";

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

  const [
    todaySalesByMode,
    inventoryStats,
    customerDueRes,
    supplierPayableRes,
    todayCollectedRes,
    todaySupplierPaidRes,
    lowStockProducts,
    recentSales,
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
  ]);

  const singleRow = todaySalesByMode.find((r) => r.mode === "SINGLE");
  const bulkRow = todaySalesByMode.find((r) => r.mode === "BULK");
  const invStat = inventoryStats[0];

  return {
    asOfDate: bdDate,
    todaySingleSales: singleRow?.total ?? "0.00",
    todaySingleCount: singleRow?.count ?? 0,
    todayBulkSales: bulkRow?.total ?? "0.00",
    todayBulkCount: bulkRow?.count ?? 0,
    totalStockValue: canViewCost ? (invStat?.totalStockValue ?? "0.00") : null,
    totalProducts: invStat?.totalProducts ?? 0,
    lowStockCount: invStat?.lowStockCount ?? 0,
    customerBakiTotal: customerDueRes[0]?.total ?? "0.00",
    supplierPayableTotal: supplierPayableRes[0]?.total ?? "0.00",
    todayBakiCollected: todayCollectedRes[0]?.total ?? "0.00",
    todaySupplierPaid: todaySupplierPaidRes[0]?.total ?? "0.00",
    lowStockProducts,
    recentSales,
  };
}

export async function getProfitAndVarianceReport(query: ProfitVarianceQuery) {
  const saleConditions = [eq(sales.status, "COMPLETED")];
  if (query.from) {
    saleConditions.push(gte(sales.createdAt, new Date(`${query.from}T00:00:00.000+06:00`)));
  }
  if (query.to) {
    saleConditions.push(lte(sales.createdAt, new Date(`${query.to}T23:59:59.999+06:00`)));
  }
  if (query.saleMode) {
    saleConditions.push(eq(sales.defaultSaleMode, query.saleMode));
  }

  const saleWhere = and(...saleConditions);

  const itemConditions = [...saleConditions];
  if (query.saleMode) {
    itemConditions.push(eq(saleItems.saleMode, query.saleMode));
  }
  const itemWhere = and(...itemConditions);

  const [salesSummaryRows, itemCostRows, variances, staffSalesRows, staffPaymentRows] =
    await Promise.all([
      db
        .select({
          mode: sales.defaultSaleMode,
          revenue: sql<string>`COALESCE(SUM(${sales.totalAmount}), 0)::numeric(14,2)::text`,
          discount: sql<string>`COALESCE(SUM(${sales.discountAmount}), 0)::numeric(14,2)::text`,
          count: sql<number>`count(*)::int`,
        })
        .from(sales)
        .where(saleWhere)
        .groupBy(sales.defaultSaleMode),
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

  const singleRow = salesSummaryRows.find((r) => r.mode === "SINGLE");
  const bulkRow = salesSummaryRows.find((r) => r.mode === "BULK");

  const singleRevDec = dec(singleRow?.revenue ?? 0);
  const bulkRevDec = dec(bulkRow?.revenue ?? 0);
  const totalRevenueDec = singleRevDec.plus(bulkRevDec);
  const totalDiscountDec = dec(singleRow?.discount ?? 0).plus(dec(bulkRow?.discount ?? 0));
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
