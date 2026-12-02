import type { Request, Response } from "express";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type {
  CustomerStatementQuery,
  GlobalSearchQuery,
  ProfitVarianceQuery,
  SupplierStatementQuery,
} from "./reports.schema.js";
import {
  getBusinessReports,
  getCustomerStatementReport,
  getDashboardSummary,
  getLandedCostPaymentsReport,
  getProfitAndVarianceReport,
  getProfitPaymentsReport,
  getSupplierStatementReport,
  globalDeepSearch,
} from "./reports.service.js";

export async function dashboardSummaryHandler(req: Request, res: Response): Promise<void> {
  const canViewCost =
    req.auth?.permissions.has(PERMISSIONS.INVENTORY_VIEW_COST) ||
    req.auth?.permissions.has(PERMISSIONS.REPORTS_VIEW_PROFIT) ||
    false;
  const summary = await getDashboardSummary(canViewCost);
  sendSuccess(res, summary);
}

export async function profitVarianceReportHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ProfitVarianceQuery;
  const report = await getProfitAndVarianceReport(query);
  sendSuccess(res, report);
}

export async function businessReportsHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ProfitVarianceQuery;
  const report = await getBusinessReports(query);
  sendSuccess(res, report);
}

export async function customerStatementReportHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as CustomerStatementQuery;
  const report = await getCustomerStatementReport(query);
  sendSuccess(res, report);
}

export async function supplierStatementReportHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as SupplierStatementQuery;
  const report = await getSupplierStatementReport(query);
  sendSuccess(res, report);
}

export async function landedCostPaymentsReportHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as SupplierStatementQuery;
  const report = await getLandedCostPaymentsReport(query);
  sendSuccess(res, report);
}

export async function profitPaymentsReportHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as SupplierStatementQuery;
  const report = await getProfitPaymentsReport(query);
  sendSuccess(res, report);
}

export async function globalSearchHandler(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as GlobalSearchQuery;
  const permissions = req.auth?.permissions ?? new Set<string>();
  const results = await globalDeepSearch(query.q, query.limit ?? 5, permissions);
  sendSuccess(res, results);
}
