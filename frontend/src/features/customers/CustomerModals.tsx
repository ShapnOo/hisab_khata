"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, MapPin, Phone, Receipt, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { NativeModal } from "@/components/shared/NativeModal";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { customersService, type SaveCustomerPayload } from "@/services";
import type {
  CustomerPaymentListItem,
  CustomerRecord,
  CustomerSaleListItem,
  CustomerType,
  UnpaidSaleSummary,
} from "@/types/api";

export interface CustomerFormModalProps {
  open: boolean;
  editingCustomer: CustomerRecord | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: SaveCustomerPayload) => void;
}

export function CustomerFormModal({
  open,
  editingCustomer,
  loading,
  onClose,
  onSubmit,
}: CustomerFormModalProps) {
  const [name, setName] = useState(editingCustomer?.name ?? "");
  const [phone, setPhone] = useState(editingCustomer?.phone ?? "");
  const [customerType, setCustomerType] = useState<CustomerType>(
    editingCustomer?.customerType ?? "RETAIL",
  );
  const [creditLimit, setCreditLimit] = useState(editingCustomer?.creditLimit ?? "");
  const [openingDue, setOpeningDue] = useState(editingCustomer?.openingDue ?? "0");
  const [address, setAddress] = useState(editingCustomer?.address ?? "");
  const [notes, setNotes] = useState(editingCustomer?.notes ?? "");
  const [isActive, setIsActive] = useState(editingCustomer?.isActive ?? true);

  const isWalkIn = Boolean(editingCustomer?.isWalkIn);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const base: SaveCustomerPayload = {
      name: name.trim(),
      phone: phone.trim() || null,
      customerType,
      address: address.trim() || null,
      notes: notes.trim() || null,
      creditLimit: isWalkIn
        ? 0
        : creditLimit.trim() !== ""
          ? Math.max(0, Number(creditLimit) || 0)
          : null,
    };

    if (editingCustomer) {
      if (!isWalkIn) {
        base.isActive = isActive;
      }
    } else {
      const parsedOpening = Number(openingDue || "0");
      base.openingDue = Number.isFinite(parsedOpening) && parsedOpening >= 0 ? parsedOpening : 0;
    }

    onSubmit(base);
  };

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title={editingCustomer ? `Edit Customer: ${editingCustomer.name}` : "Add New Customer"}
      subtitle="Manage retail or wholesale buyer profiles, Baki credit limits, and opening Khata balances"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid sm:grid-cols-2 gap-3.5">
          <FieldWrapper label="Customer Name" htmlFor="cust-name" required>
            <Input
              id="cust-name"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Karim Telecom"
            />
          </FieldWrapper>

          <FieldWrapper label="Phone Number" htmlFor="cust-phone">
            <Input
              id="cust-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 017XXXXXXXX"
            />
          </FieldWrapper>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <FieldWrapper label="Buyer Type" htmlFor="cust-type">
            <Select
              id="cust-type"
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value as CustomerType)}
            >
              <option value="RETAIL">Retail (Single)</option>
              <option value="WHOLESALE">Wholesale (Bulk)</option>
              <option value="BOTH">Both Retail &amp; Wholesale</option>
            </Select>
          </FieldWrapper>

          <FieldWrapper
            label="Baki Credit Limit (৳)"
            htmlFor="cust-credit-limit"
            hint={isWalkIn ? "Walk-in stays cash-only (৳0)" : "Leave blank for unlimited credit"}
          >
            <Input
              id="cust-credit-limit"
              type="number"
              step="0.01"
              min="0"
              disabled={isWalkIn}
              value={isWalkIn ? "0" : creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              placeholder="Unlimited if blank"
            />
          </FieldWrapper>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          {editingCustomer ? (
            <FieldWrapper label="Account Status" htmlFor="cust-active">
              <Select
                id="cust-active"
                disabled={isWalkIn}
                value={isActive ? "true" : "false"}
                onChange={(e) => setIsActive(e.target.value === "true")}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
            </FieldWrapper>
          ) : (
            <FieldWrapper
              label="Opening Baki Due (৳)"
              htmlFor="cust-opening-due"
              hint="Prior Khata balance owed to shop"
            >
              <Input
                id="cust-opening-due"
                type="number"
                step="0.01"
                min="0"
                value={openingDue}
                onChange={(e) => setOpeningDue(e.target.value)}
                placeholder="0.00"
              />
            </FieldWrapper>
          )}

          <FieldWrapper label="Address / Market" htmlFor="cust-address">
            <Input
              id="cust-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop no, road, or bazaar"
            />
          </FieldWrapper>
        </div>

        <FieldWrapper label="Notes" htmlFor="cust-notes">
          <Textarea
            id="cust-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery preference, contact person, or Baki notes..."
          />
        </FieldWrapper>

        <div className="pt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            {editingCustomer ? "Save Customer" : "Add Customer"}
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}

export interface CustomerLedgerModalProps {
  customerId: string | null;
  canCollect: boolean;
  onClose: () => void;
  onCollectBaki: (customerId: string, saleIds?: string[]) => void;
  onOpenReceipt: (paymentId: string) => void;
}

export function CustomerLedgerModal({
  customerId,
  canCollect,
  onClose,
  onCollectBaki,
  onOpenReceipt,
}: CustomerLedgerModalProps) {
  const [tab, setTab] = useState<"unpaid" | "sales" | "payments">("payments");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const ledgerQuery = useQuery({
    queryKey: ["customer-ledger", customerId, fromDate, toDate],
    queryFn: () =>
      customersService.getLedger(customerId!, {
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
    enabled: Boolean(customerId),
  });

  const ledger = ledgerQuery.data;
  const customer = ledger?.customer;
  const unpaidSales = ledger?.unpaidSales ?? [];
  const recentSales = ledger?.recentSales ?? [];
  const recentPayments = ledger?.recentPayments ?? [];

  const unpaidColumns: DataTableColumn<UnpaidSaleSummary>[] = [
    {
      key: "inv",
      header: "Invoice",
      render: (s) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-bold text-primary">{s.invoiceNo}</span>
          <Badge variant={s.defaultSaleMode === "BULK" ? "info" : "neutral"}>
            {s.defaultSaleMode}
          </Badge>
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      render: (s) => <span className="text-muted-foreground">{formatDateTime(s.createdAt)}</span>,
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (s) => <span className="tabular-nums">{formatCurrency(s.totalAmount)}</span>,
    },
    {
      key: "due",
      header: "Due",
      align: "right",
      render: (s) => (
        <span className="tabular-nums font-bold text-amber-600 dark:text-amber-400">
          {formatCurrency(s.dueAmount)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Action",
      align: "right",
      render: (s) =>
        canCollect && customer ? (
          <Button
            variant="soft"
            size="xs"
            onClick={() => onCollectBaki(customer.id, [s.id])}
          >
            Collect
          </Button>
        ) : null,
    },
  ];

  const saleColumns: DataTableColumn<CustomerSaleListItem>[] = [
    {
      key: "inv",
      header: "Invoice",
      render: (s) => <span className="font-mono font-bold text-primary">{s.invoiceNo}</span>,
    },
    {
      key: "mode",
      header: "Mode",
      render: (s) => (
        <Badge variant={s.defaultSaleMode === "BULK" ? "info" : "neutral"}>
          {s.defaultSaleMode}
        </Badge>
      ),
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (s) => <span className="tabular-nums font-semibold">{formatCurrency(s.totalAmount)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (s) =>
        s.status === "VOIDED" ? (
          <Badge variant="destructive">VOIDED</Badge>
        ) : (
          <Badge
            variant={
              s.paymentStatus === "PAID"
                ? "success"
                : s.paymentStatus === "PARTIAL"
                  ? "amber"
                  : "warning"
            }
          >
            {s.paymentStatus}
          </Badge>
        ),
    },
  ];

  const receiptColumns: DataTableColumn<CustomerPaymentListItem>[] = [
    {
      key: "receipt",
      header: "Receipt No",
      render: (pm) => <span className="font-mono font-bold text-primary">{pm.receiptNo}</span>,
    },
    {
      key: "paidAt",
      header: "Collected At",
      render: (pm) => <span className="text-muted-foreground">{formatDateTime(pm.paidAt)}</span>,
    },
    {
      key: "method",
      header: "Method",
      render: (pm) => <Badge variant="info">{pm.paymentMethod}</Badge>,
    },
    {
      key: "amount",
      header: "Collected",
      align: "right",
      render: (pm) => (
        <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
          {formatCurrency(pm.amount)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (pm) => (
        <Badge variant={pm.status === "VOIDED" ? "destructive" : "success"}>{pm.status}</Badge>
      ),
    },
  ];

  return (
    <NativeModal
      open={Boolean(customerId)}
      onClose={onClose}
      title={customer ? `${customer.name} — Khata & Baki Ledger` : "Customer Khata Ledger"}
      subtitle={customer?.address ?? "Credit limit, unpaid Baki invoices, and collection receipts"}
      maxWidthClass="max-w-6xl"
    >
      {ledgerQuery.isLoading ? (
        <p className="text-xs text-muted-foreground py-8 text-center">Loading customer Khata...</p>
      ) : customer ? (
        <div className="space-y-4 text-xs">
          <div className="grid sm:grid-cols-3 gap-3">
            <Card>
              <CardContent className="pt-4 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Customer Profile
                </p>
                <div className="flex items-center gap-1.5">
                  <p className="font-bold text-sm text-foreground">{customer.name}</p>
                  <Badge variant="info">{customer.customerType}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-muted-foreground text-[11px]">
                  {customer.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3" />
                      {customer.phone}
                    </span>
                  )}
                  {customer.address && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3" />
                      {customer.address}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Current Baki Due
                </p>
                <p
                  className={`text-xl font-extrabold tabular-nums ${
                    Number(customer.currentDue) > 0
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {formatCurrency(customer.currentDue)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Limit: {customer.creditLimit ? formatCurrency(customer.creditLimit) : "Unlimited"} ·
                  Opening: {formatCurrency(customer.openingDue)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4 flex flex-col justify-between h-full gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Breakdown
                  </p>
                  <p className="text-[11px] text-foreground font-medium">
                    Opening / General: {formatCurrency(ledger.unallocatedDue)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Open Invoices: {formatCurrency(ledger.openInvoiceDueTotal)} ({unpaidSales.length})
                  </p>
                </div>
                {canCollect && !customer.isWalkIn && Number(customer.currentDue) > 0 && (
                  <Button
                    size="xs"
                    onClick={() => onCollectBaki(customer.id)}
                  >
                    <Wallet className="size-3.5" />
                    Collect Baki Payment
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="xs"
                variant={tab === "payments" ? "primary" : "ghost"}
                onClick={() => setTab("payments")}
              >
                <Receipt className="size-3.5" />
                Baki Receipts ({recentPayments.length})
              </Button>
              <Button
                size="xs"
                variant={tab === "unpaid" ? "primary" : "ghost"}
                onClick={() => setTab("unpaid")}
              >
                <Wallet className="size-3.5" />
                Unpaid Invoices ({unpaidSales.length})
              </Button>
              <Button
                size="xs"
                variant={tab === "sales" ? "primary" : "ghost"}
                onClick={() => setTab("sales")}
              >
                <FileText className="size-3.5" />
                Recent Sales ({recentSales.length})
              </Button>
            </div>

            {tab !== "unpaid" && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-36">
                  <DatePicker value={fromDate} onChange={setFromDate} placeholder="From date" clearable />
                </div>
                <div className="w-36">
                  <DatePicker value={toDate} onChange={setToDate} placeholder="To date" clearable />
                </div>
                {(fromDate || toDate) && (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setFromDate("");
                      setToDate("");
                    }}
                  >
                    Clear
                  </Button>
                )}
              </div>
            )}
          </div>

          {tab === "payments" && (
            <DataTable
              ariaLabel="Customer Baki collection receipts"
              columns={receiptColumns}
              rows={recentPayments}
              rowKey={(pm) => pm.id}
              onRowClick={(pm) => onOpenReceipt(pm.id)}
              emptyMessage="No Baki collections recorded for this customer yet."
            />
          )}

          {tab === "unpaid" && (
            <DataTable
              ariaLabel="Customer unpaid invoices"
              columns={unpaidColumns}
              rows={unpaidSales}
              rowKey={(s) => s.id}
              emptyMessage="No unpaid sales invoices yet."
            />
          )}

          {tab === "sales" && (
            <DataTable
              ariaLabel="Customer recent sales"
              columns={saleColumns}
              rows={recentSales}
              rowKey={(s) => s.id}
              emptyMessage="No sales recorded yet — POS billing comes in Slice 5."
            />
          )}
        </div>
      ) : (
        <p className="text-xs text-destructive py-4">Unable to load customer Khata ledger.</p>
      )}
    </NativeModal>
  );
}
