import type { ExpenseRecord, PaymentMethod } from "@/types/api";
import { apiRequest } from "./apiClient";

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salary",
  "Utilities",
  "Transport",
  "Maintenance",
  "Supplies",
  "Marketing",
  "Other",
] as const;

export const expensesService = {
  async list(params: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    status?: "COMPLETED" | "VOIDED" | "";
    from?: string;
    to?: string;
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set("page", String(params.page));
    if (params.limit) searchParams.set("limit", String(params.limit));
    if (params.search) searchParams.set("search", params.search);
    if (params.category) searchParams.set("category", params.category);
    if (params.status) searchParams.set("status", params.status);
    if (params.from) searchParams.set("from", params.from);
    if (params.to) searchParams.set("to", params.to);
    const qs = searchParams.toString();
    return apiRequest<{
      items: ExpenseRecord[];
      summary: { completedTotal: string };
    }>(`/api/v1/expenses${qs ? `?${qs}` : ""}`);
  },

  async create(payload: {
    expenseDate: string;
    category: string;
    title: string;
    amount: number;
    paymentMethod: PaymentMethod;
    referenceNo?: string | null;
    notes?: string | null;
  }) {
    const res = await apiRequest<ExpenseRecord>("/api/v1/expenses", {
      method: "POST",
      body: payload,
    });
    return res.data;
  },

  async void(expenseId: string, reason: string) {
    const res = await apiRequest<ExpenseRecord>(`/api/v1/expenses/${expenseId}/void`, {
      method: "POST",
      body: { reason },
    });
    return res.data;
  },
};
