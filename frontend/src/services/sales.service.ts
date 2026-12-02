import type {
  BusinessReportsResponse,
  CreateSalePayload,
  CustomerStatementReportResponse,
  DashboardSummaryResponse,
  GlobalSearchItem,
  LandedCostPaymentReportResponse,
  ProfitPaymentsReportResponse,
  ProfitVarianceReportResponse,
  SaleDetail,
  SaleListItem,
  SaleMode,
  SalePaymentStatus,
  SaleStatus,
  SupplierStatementReportResponse,
} from "@/types/api";
import { generateUUID } from "@/lib/utils";
import { apiRequest } from "./apiClient";

export const salesService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    customerId?: string;
    defaultSaleMode?: SaleMode | "";
    paymentStatus?: SalePaymentStatus | "";
    status?: SaleStatus | "";
    unpaidOnly?: boolean;
    from?: string;
    to?: string;
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set("page", String(params.page));
    if (params.limit) searchParams.set("limit", String(params.limit));
    if (params.search) searchParams.set("search", params.search);
    if (params.customerId) searchParams.set("customerId", params.customerId);
    if (params.defaultSaleMode) searchParams.set("defaultSaleMode", params.defaultSaleMode);
    if (params.paymentStatus) searchParams.set("paymentStatus", params.paymentStatus);
    if (params.status) searchParams.set("status", params.status);
    if (params.unpaidOnly) searchParams.set("unpaidOnly", "true");
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);
    const qs = searchParams.toString();
    return apiRequest<SaleListItem[]>(`/api/v1/sales${qs ? `?${qs}` : ""}`);
  },

  async getById(saleId: string) {
    const res = await apiRequest<SaleDetail>(`/api/v1/sales/${saleId}`);
    return res.data;
  },

  async create(payload: CreateSalePayload, idempotencyKey: string) {
    const res = await apiRequest<SaleDetail>("/api/v1/sales", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
    return res.data;
  },

  async voidSale(saleId: string, reason: string) {
    const res = await apiRequest<SaleDetail>(`/api/v1/sales/${saleId}/void`, {
      method: "POST",
      body: { reason },
    });
    return res.data;
  },

  async returnSale(
    saleId: string,
    payload: {
      reason: string;
      items: Array<{ saleItemId: string; returnQty: number }>;
    },
    idempotencyKey?: string,
  ) {
    const res = await apiRequest<SaleDetail>(`/api/v1/sales/${saleId}/return`, {
      method: "POST",
      body: payload,
      idempotencyKey: idempotencyKey ?? generateUUID(),
    });
    return res.data;
  },
};

export const reportsService = {
  async getDashboard() {
    const res = await apiRequest<DashboardSummaryResponse>("/api/v1/reports/dashboard");
    return res.data;
  },

  async getProfitVariance(params: {
    from?: string;
    to?: string;
    saleMode?: SaleMode | "";
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);
    if (params.saleMode) searchParams.set("saleMode", params.saleMode);
    const qs = searchParams.toString();
    const res = await apiRequest<ProfitVarianceReportResponse>(
      `/api/v1/reports/profit-variance${qs ? `?${qs}` : ""}`
    );
    return res.data;
  },

  async getBusinessReports(params: {
    from?: string;
    to?: string;
    saleMode?: SaleMode | "";
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);
    if (params.saleMode) searchParams.set("saleMode", params.saleMode);
    const qs = searchParams.toString();
    const res = await apiRequest<BusinessReportsResponse>(
      `/api/v1/reports/business${qs ? `?${qs}` : ""}`
    );
    return res.data;
  },

  async getCustomerStatement(params: {
    customerId?: string;
    from?: string;
    to?: string;
    saleMode?: SaleMode | "";
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.customerId) searchParams.set("customerId", params.customerId);
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);
    if (params.saleMode) searchParams.set("saleMode", params.saleMode);
    const qs = searchParams.toString();
    const res = await apiRequest<CustomerStatementReportResponse>(
      `/api/v1/reports/customer-statement${qs ? `?${qs}` : ""}`
    );
    return res.data;
  },

  async getSupplierStatement(params: {
    supplierId?: string;
    from?: string;
    to?: string;
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.supplierId) searchParams.set("supplierId", params.supplierId);
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);
    const qs = searchParams.toString();
    const res = await apiRequest<SupplierStatementReportResponse>(
      `/api/v1/reports/supplier-statement${qs ? `?${qs}` : ""}`
    );
    return res.data;
  },

  async getLandedCostPaymentsReport(params: {
    supplierId?: string;
    from?: string;
    to?: string;
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.supplierId) searchParams.set("supplierId", params.supplierId);
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);
    const qs = searchParams.toString();
    const res = await apiRequest<LandedCostPaymentReportResponse>(
      `/api/v1/reports/landed-cost-payments${qs ? `?${qs}` : ""}`
    );
    return res.data;
  },

  async getProfitPaymentsReport(params: {
    supplierId?: string;
    from?: string;
    to?: string;
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.supplierId) searchParams.set("supplierId", params.supplierId);
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);
    const qs = searchParams.toString();
    const res = await apiRequest<ProfitPaymentsReportResponse>(
      `/api/v1/reports/profit-payments${qs ? `?${qs}` : ""}`
    );
    return res.data;
  },

  async globalSearch(q: string, limit = 5) {
    const searchParams = new URLSearchParams({ q, limit: String(limit) });
    const res = await apiRequest<{ items: GlobalSearchItem[] }>(
      `/api/v1/reports/global-search?${searchParams.toString()}`
    );
    return res.data.items;
  },
};
