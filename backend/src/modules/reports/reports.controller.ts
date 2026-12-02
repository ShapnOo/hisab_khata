import type { Request, Response } from "express";
import { PERMISSIONS } from "../../common/constants/permissions.js";
import { sendSuccess } from "../../common/http/apiResponse.js";
import type { CustomerStatementQuery, ProfitVarianceQuery } from "./reports.schema.js";
import {
  getBusinessReports,
  getCustomerStatementReport,
  getDashboardSummary,
  getProfitAndVarianceReport,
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
