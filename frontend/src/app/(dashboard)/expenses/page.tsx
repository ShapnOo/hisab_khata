"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Plus, Receipt, RotateCcw, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { NativeModal } from "@/components/shared/NativeModal";
import { PageHeader } from "@/components/shared/PageHeader";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, formatDateTime, getUrlSearchParam } from "@/lib/utils";
import { ApiClientError } from "@/services/apiClient";
import { EXPENSE_CATEGORIES, expensesService } from "@/services/expenses.service";
import type { ExpenseRecord, PaymentMethod } from "@/types/api";

function getTodayBd(): string {
  return new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export default function ExpensesPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canRead = hasPermission("expenses:read");
  const canWrite = hasPermission("expenses:write");
  const canVoid = hasPermission("expenses:void");

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() => getUrlSearchParam("search"));
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<"COMPLETED" | "VOIDED" | "">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [expDate, setExpDate] = useState(getTodayBd);
  const [expCategory, setExpCategory] = useState<string>("Rent");
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expMethod, setExpMethod] = useState<PaymentMethod>("CASH");
  const [expRef, setExpRef] = useState("");
  const [expNotes, setExpNotes] = useState("");

  const [voidTarget, setVoidTarget] = useState<ExpenseRecord | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const listQuery = useQuery({
    queryKey: ["expenses", page, search, category, status, fromDate, toDate],
    queryFn: () =>
      expensesService.list({
        page,
        limit: 20,
        search: search.trim() || undefined,
        category: category || undefined,
        status: status || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
    enabled: canRead,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      expensesService.create({
        expenseDate: expDate,
        category: expCategory,
        title: expTitle.trim(),
        amount: Number(expAmount),
        paymentMethod: expMethod,
        referenceNo: expRef.trim() || null,
        notes: expNotes.trim() || null,
      }),
    onSuccess: (created) => {
      toast.success(`Expense ${created.expenseNo} recorded`);
      setCreateOpen(false);
      setExpTitle("");
      setExpAmount("");
      setExpRef("");
      setExpNotes("");
      void queryClient.invalidateQueries({ queryKey: ["expenses"] });
      void queryClient.invalidateQueries({ queryKey: ["business-reports"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to record expense");
    },
  });

  const voidMutation = useMutation({
    mutationFn: () => expensesService.void(voidTarget!.id, voidReason.trim()),
    onSuccess: (updated) => {
      toast.success(`Expense ${updated.expenseNo} voided`);
      setVoidTarget(null);
      setVoidReason("");
      void queryClient.invalidateQueries({ queryKey: ["expenses"] });
      void queryClient.invalidateQueries({ queryKey: ["business-reports"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to void expense");
    },
  });

  if (!canRead) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Operating Expenses"
          subtitle="Track daily rent, salary, utilities, transport & cash-out expenses."
          icon={Wallet}
        />
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            You do not have permission (`expenses:read`) to view operating expenses.
          </CardContent>
        </Card>
      </div>
    );
  }

  const rows = listQuery.data?.data?.items ?? [];
  const summaryTotal = listQuery.data?.data?.summary?.completedTotal ?? "0.00";
  const meta = listQuery.data?.meta;

  const columns: DataTableColumn<ExpenseRecord>[] = [
    {
      key: "expenseNo",
      header: "Expense #",
      render: (r) => (
        <div>
          <div className="font-mono font-bold text-primary">{r.expenseNo}</div>
          <div className="text-[11px] text-muted-foreground">{r.expenseDate}</div>
        </div>
      ),
    },
    {
      key: "title",
      header: "Title & Category",
      render: (r) => (
        <div>
          <div className="font-semibold text-foreground">{r.title}</div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <Badge variant="neutral">{r.category}</Badge>
            {r.notes && <span className="text-[11px] text-muted-foreground truncate max-w-[220px]">{r.notes}</span>}
          </div>
        </div>
      ),
    },
    {
      key: "method",
      header: "Method",
      render: (r) => (
        <div>
          <Badge variant="info">{r.paymentMethod}</Badge>
          {r.referenceNo && (
            <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
              Ref: {r.referenceNo}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (r) => (
        <span
          className={`font-mono font-bold tabular-nums ${
            r.status === "VOIDED" ? "line-through text-muted-foreground" : "text-red-600 dark:text-red-400"
          }`}
        >
          {formatCurrency(r.amount)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <div>
          <Badge variant={r.status === "VOIDED" ? "destructive" : "success"}>{r.status}</Badge>
          <div className="text-[10px] text-muted-foreground mt-0.5">
            By {r.createdByName} · {formatDateTime(r.createdAt)}
          </div>
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (r) =>
        canVoid && r.status === "COMPLETED" ? (
          <Button
            variant="destructiveSoft"
            size="xs"
            onClick={(e) => {
              e.stopPropagation();
              setVoidTarget(r);
              setVoidReason("");
            }}
          >
            <Ban className="size-3.5" />
            Void
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Operating Expenses"
        subtitle="Record shop rent, staff salary, utilities, transport & daily cash-out expenses."
        icon={Wallet}
        actions={
          canWrite ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Add Expense
            </Button>
          ) : undefined
        }
      />

      <div className="grid sm:grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Operating Expenses (Filtered)
            </p>
            <p className="mt-1 text-2xl font-extrabold font-mono text-red-600 dark:text-red-400">
              {formatCurrency(summaryTotal)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border/70 bg-card px-3.5 py-2.5">
        <div className="w-56">
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search title, EXP-#, ref..."
          />
        </div>
        <div className="w-40">
          <Select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-36">
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as "COMPLETED" | "VOIDED" | "");
              setPage(1);
            }}
          >
            <option value="">All Status</option>
            <option value="COMPLETED">Completed</option>
            <option value="VOIDED">Voided</option>
          </Select>
        </div>
        <div className="w-40">
          <DatePicker
            value={fromDate}
            onChange={(v) => {
              setFromDate(v);
              setPage(1);
            }}
            placeholder="From date"
          />
        </div>
        <div className="w-40">
          <DatePicker
            value={toDate}
            onChange={(v) => {
              setToDate(v);
              setPage(1);
            }}
            placeholder="To date"
          />
        </div>
        {(search || category || status || fromDate || toDate) && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setSearch("");
              setCategory("");
              setStatus("");
              setFromDate("");
              setToDate("");
              setPage(1);
            }}
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
        )}
      </div>

      <DataTable
        ariaLabel="Operating expenses table"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        isLoading={listQuery.isLoading}
        emptyMessage="No expenses recorded. Add rent, salary, utilities, or transport expenses to track true Net Profit."
        pagination={meta}
        onPageChange={setPage}
      />

      {createOpen && (
        <NativeModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Record Operating Expense"
          subtitle="Automatically deducted from Net Profit in P&L reports"
          maxWidthClass="max-w-lg"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!expTitle.trim() || Number(expAmount) <= 0) {
                toast.error("Please enter a valid title and positive amount");
                return;
              }
              createMutation.mutate();
            }}
            className="space-y-3.5 text-xs"
          >
            <div className="grid sm:grid-cols-2 gap-3">
              <FieldWrapper label="Expense Date" htmlFor="exp-date" required>
                <DatePicker value={expDate} onChange={setExpDate} />
              </FieldWrapper>
              <FieldWrapper label="Category" htmlFor="exp-cat" required>
                <Select
                  id="exp-cat"
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </FieldWrapper>
            </div>

            <FieldWrapper label="Title / Description" htmlFor="exp-title" required>
              <Input
                id="exp-title"
                required
                autoFocus
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="e.g. December Shop Rent or Electricity Bill"
              />
            </FieldWrapper>

            <div className="grid sm:grid-cols-2 gap-3">
              <FieldWrapper label="Amount (৳)" htmlFor="exp-amount" required>
                <Input
                  id="exp-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="0.00"
                />
              </FieldWrapper>
              <FieldWrapper label="Payment Method" htmlFor="exp-method" required>
                <Select
                  id="exp-method"
                  value={expMethod}
                  onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                >
                  <option value="CASH">Cash</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="BKASH">bKash</option>
                  <option value="NAGAD">Nagad</option>
                  <option value="CARD">Card</option>
                  <option value="OTHER">Other</option>
                </Select>
              </FieldWrapper>
            </div>

            <FieldWrapper label="Reference # (Optional)" htmlFor="exp-ref">
              <Input
                id="exp-ref"
                value={expRef}
                onChange={(e) => setExpRef(e.target.value)}
                placeholder="Voucher / bKash TrxID / Cheque #"
              />
            </FieldWrapper>

            <FieldWrapper label="Notes (Optional)" htmlFor="exp-notes">
              <Textarea
                id="exp-notes"
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                placeholder="Additional details..."
              />
            </FieldWrapper>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={createMutation.isPending}>
                <Receipt className="size-3.5" />
                Save Expense
              </Button>
            </div>
          </form>
        </NativeModal>
      )}

      {voidTarget && (
        <NativeModal
          open={Boolean(voidTarget)}
          onClose={() => setVoidTarget(null)}
          title={`Void Expense ${voidTarget.expenseNo}`}
          subtitle={`${voidTarget.title} · ${formatCurrency(voidTarget.amount)}`}
          maxWidthClass="max-w-md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (voidReason.trim().length < 3) {
                toast.error("Please enter at least 3 characters for void reason");
                return;
              }
              voidMutation.mutate();
            }}
            className="space-y-3.5 text-xs"
          >
            <FieldWrapper label="Reason for Voiding" htmlFor="exp-void-reason" required>
              <Textarea
                id="exp-void-reason"
                required
                autoFocus
                minLength={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Duplicate entry or wrong amount"
              />
            </FieldWrapper>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setVoidTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" size="sm" loading={voidMutation.isPending}>
                Confirm Void
              </Button>
            </div>
          </form>
        </NativeModal>
      )}
    </div>
  );
}
