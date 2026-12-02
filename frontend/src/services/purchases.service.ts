import type {
  PaymentMethod,
  PurchaseAttachmentMeta,
  PurchaseDetail,
  PurchaseListItem,
  SupplierLedgerResponse,
  SupplierPaymentDetail,
  SupplierPaymentListItem,
  SupplierRecord,
} from "@/types/api";
import { generateUUID } from "@/lib/utils";
import { apiRequest } from "./apiClient";

export const suppliersService = {
  async list(
    params: {
      page?: number;
      limit?: number;
      search?: string;
      activeOnly?: boolean;
      isActive?: "true" | "false";
      withPayableOnly?: boolean;
    } = {},
  ) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.search) sp.set("search", params.search);
    if (params.activeOnly) sp.set("activeOnly", "true");
    if (params.isActive) sp.set("isActive", params.isActive);
    if (params.withPayableOnly) sp.set("withPayableOnly", "true");
    const qs = sp.toString();
    return apiRequest<SupplierRecord[]>(`/api/v1/suppliers${qs ? `?${qs}` : ""}`);
  },

  async create(payload: {
    name: string;
    phone?: string | null;
    companyName?: string | null;
    address?: string | null;
    notes?: string | null;
    openingPayable?: number;
  }) {
    const res = await apiRequest<SupplierRecord>("/api/v1/suppliers", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async update(
    supplierId: string,
    payload: {
      name?: string;
      phone?: string | null;
      companyName?: string | null;
      address?: string | null;
      notes?: string | null;
      isActive?: boolean;
    },
  ) {
    const res = await apiRequest<SupplierRecord>(`/api/v1/suppliers/${supplierId}`, {
      method: "PATCH",
      body: payload,
    });
    return res.data;
  },

  async getLedger(supplierId: string, params: { from?: string; to?: string } = {}) {
    const sp = new URLSearchParams();
    if (params.from) sp.set("from", params.from);
    if (params.to) sp.set("to", params.to);
    const qs = sp.toString();
    const res = await apiRequest<SupplierLedgerResponse>(
      `/api/v1/suppliers/${supplierId}/ledger${qs ? `?${qs}` : ""}`,
    );
    return res.data;
  },
};

export interface CreatePurchasePayload {
  supplierId: string;
  purchaseDate: string;
  supplierInvoiceNo?: string | null;
  challanNo?: string | null;
  challanDate?: string | null;
  gatepassNo?: string | null;
  gatepassDate?: string | null;
  otherCostAmount?: number;
  otherCostNote?: string | null;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  paymentReferenceNo?: string | null;
  notes?: string | null;
  items: Array<{
    productId: string;
    qty: number;
    unitCost: number;
    suggestedSinglePrice?: number | null;
    suggestedBulkPrice?: number | null;
  }>;
}

export const purchasesService = {
  async list(
    params: {
      page?: number;
      limit?: number;
      search?: string;
      supplierId?: string;
      paymentStatus?: string;
      status?: string;
      unpaidOnly?: boolean;
      from?: string;
      to?: string;
    } = {},
  ) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.search) sp.set("search", params.search);
    if (params.supplierId) sp.set("supplierId", params.supplierId);
    if (params.paymentStatus) sp.set("paymentStatus", params.paymentStatus);
    if (params.status) sp.set("status", params.status);
    if (params.unpaidOnly) sp.set("unpaidOnly", "true");
    if (params.from) sp.set("from", params.from);
    if (params.to) sp.set("to", params.to);
    const qs = sp.toString();
    return apiRequest<PurchaseListItem[]>(`/api/v1/purchases${qs ? `?${qs}` : ""}`);
  },

  async getById(purchaseId: string) {
    const res = await apiRequest<PurchaseDetail>(`/api/v1/purchases/${purchaseId}`);
    return res.data;
  },

  async create(payload: CreatePurchasePayload, files: File[], idempotencyKey: string) {
    const formData = new FormData();
    formData.append("payload", JSON.stringify(payload));
    for (const file of files) {
      formData.append("attachments", file);
    }
    const res = await apiRequest<PurchaseDetail>("/api/v1/purchases", {
      method: "POST",
      body: formData,
      idempotencyKey,
    });
    return res.data;
  },

  async addAttachments(purchaseId: string, files: File[]) {
    const formData = new FormData();
    for (const file of files) {
      formData.append("attachments", file);
    }
    const res = await apiRequest<PurchaseAttachmentMeta[]>(
      `/api/v1/purchases/${purchaseId}/attachments`,
      {
        method: "POST",
        body: formData,
      },
    );
    return res.data;
  },

  getAttachmentUrl(purchaseId: string, attachmentId: string): string {
    return `/api/v1/purchases/${purchaseId}/attachments/${attachmentId}`;
  },

  async void(purchaseId: string, reason: string) {
    const res = await apiRequest<PurchaseDetail>(`/api/v1/purchases/${purchaseId}/void`, {
      method: "POST",
      body: { reason },
    });
    return res.data;
  },

  async returnPurchase(
    purchaseId: string,
    payload: {
      reason: string;
      items: Array<{ purchaseItemId: string; returnQty: number }>;
    },
    idempotencyKey?: string,
  ) {
    const res = await apiRequest<PurchaseDetail>(`/api/v1/purchases/${purchaseId}/return`, {
      method: "POST",
      body: payload,
      idempotencyKey: idempotencyKey ?? generateUUID(),
    });
    return res.data;
  },
};

export const supplierPaymentsService = {
  async list(
    params: {
      page?: number;
      limit?: number;
      search?: string;
      supplierId?: string;
      paymentMethod?: string;
      status?: string;
      from?: string;
      to?: string;
    } = {},
  ) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.search) sp.set("search", params.search);
    if (params.supplierId) sp.set("supplierId", params.supplierId);
    if (params.paymentMethod) sp.set("paymentMethod", params.paymentMethod);
    if (params.status) sp.set("status", params.status);
    if (params.from) sp.set("from", params.from);
    if (params.to) sp.set("to", params.to);
    const qs = sp.toString();
    return apiRequest<SupplierPaymentListItem[]>(
      `/api/v1/supplier-payments${qs ? `?${qs}` : ""}`,
    );
  },

  async getById(paymentId: string) {
    const res = await apiRequest<SupplierPaymentDetail>(
      `/api/v1/supplier-payments/${paymentId}`,
    );
    return res.data;
  },

  async create(
    payload: {
      supplierId: string;
      paymentMethod: PaymentMethod;
      referenceNo?: string | null;
      notes?: string | null;
      allocations: Array<{ purchaseId: string; amount: number }>;
    },
    idempotencyKey: string,
  ) {
    const res = await apiRequest<SupplierPaymentDetail>("/api/v1/supplier-payments", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
    return res.data;
  },

  async void(paymentId: string, reason: string, password: string) {
    const res = await apiRequest<SupplierPaymentDetail>(
      `/api/v1/supplier-payments/${paymentId}/void`,
      {
        method: "POST",
        body: { reason, password },
      },
    );
    return res.data;
  },

  async addAttachments(paymentId: string, files: File[]) {
    const formData = new FormData();
    for (const file of files) {
      formData.append("attachments", file);
    }
    const res = await apiRequest<PurchaseAttachmentMeta[]>(
      `/api/v1/supplier-payments/${paymentId}/attachments`,
      {
        method: "POST",
        body: formData,
      },
    );
    return res.data;
  },

  getAttachmentUrl(paymentId: string, attachmentId: string): string {
    return `/api/v1/supplier-payments/${paymentId}/attachments/${attachmentId}`;
  },
};

export const billSubmissionsService = {
  async list(params?: {
    page?: number;
    limit?: number;
    search?: string;
    supplierId?: string;
    status?: import("@/types/api").BillSubmissionStatus;
    from?: string;
    to?: string;
  }) {
    const sp = new URLSearchParams();
    sp.set("limit", String(params?.limit ?? 25));
    if (params?.page) sp.set("page", String(params.page));
    if (params?.search) sp.set("search", params.search);
    if (params?.supplierId) sp.set("supplierId", params.supplierId);
    if (params?.status) sp.set("status", params.status);
    if (params?.from) sp.set("from", params.from);
    if (params?.to) sp.set("to", params.to);
    const res = await apiRequest<import("@/types/api").BillSubmissionListItem[]>(
      `/api/v1/bill-submissions?${sp.toString()}`,
    );
    return res;
  },

  async create(payload: {
    purchaseIds: string[];
    submissionDate: string;
    title?: string | null;
    notes?: string | null;
  }) {
    const res = await apiRequest<import("@/types/api").BillSubmissionDetail>(
      "/api/v1/bill-submissions",
      {
        method: "POST",
        body: payload,
      },
    );
    return res.data;
  },

  async getById(submissionId: string) {
    const res = await apiRequest<import("@/types/api").BillSubmissionDetail>(
      `/api/v1/bill-submissions/${submissionId}`,
    );
    return res.data;
  },

  async updateStatus(
    submissionId: string,
    status: "APPROVED" | "PAID",
  ) {
    const res = await apiRequest<import("@/types/api").BillSubmissionDetail>(
      `/api/v1/bill-submissions/${submissionId}/status`,
      {
        method: "PATCH",
        body: { status },
      },
    );
    return res.data;
  },

  async void(submissionId: string, reason: string) {
    const res = await apiRequest<import("@/types/api").BillSubmissionDetail>(
      `/api/v1/bill-submissions/${submissionId}/void`,
      {
        method: "POST",
        body: { reason },
      },
    );
    return res.data;
  },
};

export const profitPaymentsService = {
  async listReceives(params?: {
    page?: number;
    limit?: number;
    search?: string;
    supplierId?: string;
    onlyUnpaid?: boolean;
  }) {
    const sp = new URLSearchParams();
    sp.set("limit", String(params?.limit ?? 25));
    if (params?.page) sp.set("page", String(params.page));
    if (params?.search) sp.set("search", params.search);
    if (params?.supplierId) sp.set("supplierId", params.supplierId);
    if (params?.onlyUnpaid) sp.set("onlyUnpaid", "true");
    return apiRequest<import("@/types/api").PayableProfitReceive[]>(
      `/api/v1/profit-payments/receives?${sp.toString()}`,
    );
  },

  async list(params?: {
    page?: number;
    limit?: number;
    search?: string;
    supplierId?: string;
    paymentMethod?: PaymentMethod;
    status?: "COMPLETED" | "VOIDED";
    from?: string;
    to?: string;
  }) {
    const sp = new URLSearchParams();
    sp.set("limit", String(params?.limit ?? 25));
    if (params?.page) sp.set("page", String(params.page));
    if (params?.search) sp.set("search", params.search);
    if (params?.supplierId) sp.set("supplierId", params.supplierId);
    if (params?.paymentMethod) sp.set("paymentMethod", params.paymentMethod);
    if (params?.status) sp.set("status", params.status);
    if (params?.from) sp.set("from", params.from);
    if (params?.to) sp.set("to", params.to);
    return apiRequest<import("@/types/api").ProfitPaymentListItem[]>(
      `/api/v1/profit-payments?${sp.toString()}`,
    );
  },

  async create(payload: {
    paymentDate: string;
    paymentMethod: PaymentMethod;
    referenceNo?: string | null;
    notes?: string | null;
    allocations: Array<{ purchaseId: string; amount: number }>;
  }) {
    const res = await apiRequest<import("@/types/api").ProfitPaymentDetail>(
      "/api/v1/profit-payments",
      {
        method: "POST",
        body: payload,
      },
    );
    return res.data;
  },

  async getById(paymentId: string) {
    const res = await apiRequest<import("@/types/api").ProfitPaymentDetail>(
      `/api/v1/profit-payments/${paymentId}`,
    );
    return res.data;
  },

  async void(paymentId: string, reason: string) {
    const res = await apiRequest<import("@/types/api").ProfitPaymentDetail>(
      `/api/v1/profit-payments/${paymentId}/void`,
      {
        method: "POST",
        body: { reason },
      },
    );
    return res.data;
  },

  async addAttachments(paymentId: string, files: File[]) {
    const formData = new FormData();
    for (const file of files) {
      formData.append("attachments", file);
    }
    const res = await apiRequest<PurchaseAttachmentMeta[]>(
      `/api/v1/profit-payments/${paymentId}/attachments`,
      {
        method: "POST",
        body: formData,
      },
    );
    return res.data;
  },

  getAttachmentUrl(paymentId: string, attachmentId: string): string {
    return `/api/v1/profit-payments/${paymentId}/attachments/${attachmentId}`;
  },
};
