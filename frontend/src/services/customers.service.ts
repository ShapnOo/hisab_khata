import type {
  CustomerLedgerResponse,
  CustomerPaymentDetail,
  CustomerPaymentListItem,
  CustomerRecord,
  CustomerType,
  PaymentMethod,
} from "@/types/api";
import { apiRequest } from "./apiClient";

export interface SaveCustomerPayload {
  name: string;
  phone?: string | null;
  customerType?: CustomerType;
  address?: string | null;
  creditLimit?: number | null;
  openingDue?: number;
  notes?: string | null;
  isActive?: boolean;
}

export const customersService = {
  async list(
    params: {
      page?: number;
      limit?: number;
      search?: string;
      customerType?: CustomerType;
      activeOnly?: boolean;
      withDueOnly?: boolean;
    } = {},
  ) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.search) sp.set("search", params.search);
    if (params.customerType) sp.set("customerType", params.customerType);
    if (params.activeOnly) sp.set("activeOnly", "true");
    if (params.withDueOnly) sp.set("withDueOnly", "true");
    const qs = sp.toString();
    return apiRequest<CustomerRecord[]>(`/api/v1/customers${qs ? `?${qs}` : ""}`);
  },

  async create(payload: Omit<SaveCustomerPayload, "isActive">) {
    const res = await apiRequest<CustomerRecord>("/api/v1/customers", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async update(customerId: string, payload: Partial<Omit<SaveCustomerPayload, "openingDue">>) {
    const res = await apiRequest<CustomerRecord>(`/api/v1/customers/${customerId}`, {
      method: "PATCH",
      body: payload,
    });
    return res.data;
  },

  async getLedger(customerId: string) {
    const res = await apiRequest<CustomerLedgerResponse>(`/api/v1/customers/${customerId}/ledger`);
    return res.data;
  },
};

export const customerPaymentsService = {
  async list(
    params: { page?: number; limit?: number; customerId?: string; status?: string } = {},
  ) {
    const sp = new URLSearchParams();
    if (params.page) sp.set("page", String(params.page));
    if (params.limit) sp.set("limit", String(params.limit));
    if (params.customerId) sp.set("customerId", params.customerId);
    if (params.status) sp.set("status", params.status);
    const qs = sp.toString();
    return apiRequest<CustomerPaymentListItem[]>(
      `/api/v1/customer-payments${qs ? `?${qs}` : ""}`,
    );
  },

  async getById(paymentId: string) {
    const res = await apiRequest<CustomerPaymentDetail>(
      `/api/v1/customer-payments/${paymentId}`,
    );
    return res.data;
  },

  async collect(
    payload: {
      customerId: string;
      paymentMethod: PaymentMethod;
      referenceNo?: string | null;
      notes?: string | null;
      generalAmount?: number;
      allocations?: Array<{ saleId: string; amount: number }>;
    },
    idempotencyKey: string,
  ) {
    const res = await apiRequest<CustomerPaymentDetail>("/api/v1/customer-payments", {
      method: "POST",
      body: payload,
      idempotencyKey,
    });
    return res.data;
  },

  async void(paymentId: string, reason: string) {
    const res = await apiRequest<CustomerPaymentDetail>(
      `/api/v1/customer-payments/${paymentId}/void`,
      {
        method: "POST",
        body: { reason },
      },
    );
    return res.data;
  },
};
