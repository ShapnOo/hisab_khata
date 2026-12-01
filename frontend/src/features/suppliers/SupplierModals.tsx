"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, Building2, FileText, Phone, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { FieldWrapper, Input, Select, Textarea } from "@/components/ui/FormField";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { NativeModal } from "@/components/shared/NativeModal";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { suppliersService } from "@/services";
import type {
  PurchaseListItem,
  SupplierPaymentListItem,
  SupplierRecord,
  UnpaidPurchaseSummary,
} from "@/types/api";

export interface SaveSupplierPayload {
  name: string;
  phone?: string | null;
  companyName?: string | null;
  address?: string | null;
  notes?: string | null;
  openingPayable?: number;
  isActive?: boolean;
}

export interface SupplierFormModalProps {
  open: boolean;
  editingSupplier: SupplierRecord | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (payload: SaveSupplierPayload) => void;
}

export function SupplierFormModal({
  open,
  editingSupplier,
  loading,
  onClose,
  onSubmit,
}: SupplierFormModalProps) {
  const [name, setName] = useState(editingSupplier?.name ?? "");
  const [phone, setPhone] = useState(editingSupplier?.phone ?? "");
  const [companyName, setCompanyName] = useState(editingSupplier?.companyName ?? "");
  const [address, setAddress] = useState(editingSupplier?.address ?? "");
  const [notes, setNotes] = useState(editingSupplier?.notes ?? "");
  const [openingPayable, setOpeningPayable] = useState(
    editingSupplier?.openingPayable ?? "0",
  );
  const [isActive, setIsActive] = useState(editingSupplier?.isActive ?? true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const base: SaveSupplierPayload = {
      name: name.trim(),
      phone: phone.trim() || null,
      companyName: companyName.trim() || null,
      address: address.trim() || null,
      notes: notes.trim() || null,
    };

    if (editingSupplier) {
      base.isActive = isActive;
    } else {
      const parsed = Number(openingPayable || "0");
      base.openingPayable = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }

    onSubmit(base);
  };

  return (
    <NativeModal
      open={open}
      onClose={onClose}
      title={editingSupplier ? `Edit Supplier: ${editingSupplier.name}` : "Add New Supplier"}
      subtitle="Track wholesale vendors, phone numbers, and payable due balances"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid sm:grid-cols-2 gap-3.5">
          <FieldWrapper label="Supplier Name" htmlFor="sup-name" required>
            <Input
              id="sup-name"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rahim Traders"
            />
          </FieldWrapper>

          <FieldWrapper label="Phone Number" htmlFor="sup-phone">
            <Input
              id="sup-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 017XXXXXXXX"
            />
          </FieldWrapper>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <FieldWrapper label="Company / Market Name" htmlFor="sup-company">
            <Input
              id="sup-company"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Gulistan Wholesale"
            />
          </FieldWrapper>

          {editingSupplier ? (
            <FieldWrapper label="Status" htmlFor="sup-active">
              <Select
                id="sup-active"
                value={isActive ? "true" : "false"}
                onChange={(e) => setIsActive(e.target.value === "true")}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
            </FieldWrapper>
          ) : (
            <FieldWrapper
              label="Opening Payable (৳)"
              htmlFor="sup-opening"
              hint="Prior balance owed before using Hisab Khata"
            >
              <Input
                id="sup-opening"
                type="number"
                step="0.01"
                min="0"
                value={openingPayable}
                onChange={(e) => setOpeningPayable(e.target.value)}
                placeholder="0.00"
              />
            </FieldWrapper>
          )}
        </div>

        <FieldWrapper label="Address" htmlFor="sup-address">
          <Input
            id="sup-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Shop address, road, or district"
          />
        </FieldWrapper>

        <FieldWrapper label="Notes" htmlFor="sup-notes">
          <Textarea
            id="sup-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Bank details, bKash merchant number, delivery days..."
          />
        </FieldWrapper>

        <div className="pt-2 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={loading}>
            {editingSupplier ? "Save Supplier" : "Add Supplier"}
          </Button>
        </div>
      </form>
    </NativeModal>
  );
}

export interface SupplierLedgerModalProps {
  supplierId: string | null;
  canPay: boolean;
  onClose: () => void;
  onPayReceives: (supplierId: string, purchaseIds: string[]) => void;
  onOpenPurchase: (purchaseId: string) => void;
  onOpenPayment: (paymentId: string) => void;
}

export function SupplierLedgerModal({
  supplierId,
  canPay,
  onClose,
  onPayReceives,
  onOpenPurchase,
  onOpenPayment,
}: SupplierLedgerModalProps) {
  const [tab, setTab] = useState<"unpaid" | "purchases" | "payments">("unpaid");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const ledgerQuery = useQuery({
    queryKey: ["supplier-ledger", supplierId, fromDate, toDate],
    queryFn: () =>
      suppliersService.getLedger(supplierId!, {
        from: fromDate || undefined,
        to: toDate || undefined,
      }),
    enabled: Boolean(supplierId),
  });

  const ledger = ledgerQuery.data;
  const supplier = ledger?.supplier;
  const unpaidReceives = ledger?.unpaidReceives ?? [];
  const recentPurchases = ledger?.recentPurchases ?? [];
  const recentPayments = ledger?.recentPayments ?? [];

  const totalUnpaidReceiveDue = unpaidReceives.reduce(
    (sum, item) => sum + Number(item.dueAmount || 0),
    0,
  );

  const unpaidColumns: DataTableColumn<UnpaidPurchaseSummary>[] = [
    {
      key: "no",
      header: "Receive No",
      render: (r) => (
        <div className="whitespace-nowrap">
          <span className="font-mono font-bold text-primary">{r.purchaseNo}</span>
          {r.supplierInvoiceNo && (
            <p className="text-[10px] text-muted-foreground">Inv: {r.supplierInvoiceNo}</p>
          )}
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      render: (r) => <span className="text-muted-foreground whitespace-nowrap">{r.purchaseDate}</span>,
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (r) => <span className="tabular-nums whitespace-nowrap">{formatCurrency(r.totalAmount)}</span>,
    },
    {
      key: "paid",
      header: "Paid",
      align: "right",
      render: (r) => (
        <span className="tabular-nums whitespace-nowrap text-muted-foreground">
          {formatCurrency(r.paidAmount)}
        </span>
      ),
    },
    {
      key: "due",
      header: "Due",
      align: "right",
      render: (r) => (
        <span className="tabular-nums whitespace-nowrap font-bold text-amber-600 dark:text-amber-400">
          {formatCurrency(r.dueAmount)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Action",
      align: "right",
      render: (r) => (
        <div
          className="inline-flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button variant="ghost" size="xs" onClick={() => onOpenPurchase(r.id)}>
            Details
          </Button>
          {canPay && supplier && (
            <Button
              variant="soft"
              size="xs"
              onClick={() => onPayReceives(supplier.id, [r.id])}
            >
              Pay
            </Button>
          )}
        </div>
      ),
    },
  ];

  const purchaseColumns: DataTableColumn<PurchaseListItem>[] = [
    {
      key: "no",
      header: "Receive No",
      render: (p) => <span className="font-mono font-bold text-primary">{p.purchaseNo}</span>,
    },
    {
      key: "date",
      header: "Date",
      render: (p) => <span className="text-muted-foreground">{p.purchaseDate}</span>,
    },
    {
      key: "items",
      header: "Items",
      align: "center",
      render: (p) => <Badge variant="neutral">{p.itemCount} items</Badge>,
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (p) => <span className="tabular-nums font-semibold">{formatCurrency(p.totalAmount)}</span>,
    },
    {
      key: "status",
      header: "Payment",
      render: (p) =>
        p.status === "VOIDED" ? (
          <Badge variant="destructive">VOIDED</Badge>
        ) : (
          <Badge
            variant={
              p.paymentStatus === "PAID"
                ? "success"
                : p.paymentStatus === "PARTIAL"
                  ? "amber"
                  : "warning"
            }
          >
            {p.paymentStatus}
          </Badge>
        ),
    },
  ];

  const paymentColumns: DataTableColumn<SupplierPaymentListItem>[] = [
    {
      key: "voucher",
      header: "Voucher",
      render: (pm) => <span className="font-mono font-bold text-primary">{pm.voucherNo}</span>,
    },
    {
      key: "paidAt",
      header: "Paid At",
      render: (pm) => <span className="text-muted-foreground">{formatDateTime(pm.paidAt)}</span>,
    },
    {
      key: "method",
      header: "Method",
      render: (pm) => (
        <Badge variant="info">
          {pm.paymentMethod} · {pm.receiveCount} recv
        </Badge>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (pm) => <span className="tabular-nums font-bold">{formatCurrency(pm.amount)}</span>,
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
      open={Boolean(supplierId)}
      onClose={onClose}
      title={supplier ? `${supplier.name} — Ledger & Payables` : "Supplier Ledger"}
      subtitle={supplier?.companyName ?? "Unpaid receives, recent stock-ins, and payment vouchers"}
      maxWidthClass="max-w-6xl"
    >
      {ledgerQuery.isLoading ? (
        <p className="text-xs text-muted-foreground py-8 text-center">Loading supplier ledger...</p>
      ) : supplier ? (
        <div className="space-y-4 text-xs">
          <div className="grid sm:grid-cols-3 gap-3">
            <Card>
              <CardContent className="pt-4 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Supplier Contact
                </p>
                <p className="font-bold text-sm text-foreground">{supplier.name}</p>
                <div className="flex flex-wrap items-center gap-3 text-muted-foreground text-[11px]">
                  {supplier.companyName && (
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="size-3" />
                      {supplier.companyName}
                    </span>
                  )}
                  {supplier.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3" />
                      {supplier.phone}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total Current Payable
                </p>
                <p
                  className={`text-xl font-extrabold tabular-nums ${
                    Number(supplier.currentPayable) > 0
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {formatCurrency(supplier.currentPayable)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Opening due: {formatCurrency(supplier.openingPayable)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4 flex flex-col justify-between h-full gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Open Receives Due
                  </p>
                  <p className="text-xl font-extrabold tabular-nums text-foreground">
                    {formatCurrency(totalUnpaidReceiveDue)}
                  </p>
                </div>
                {canPay && unpaidReceives.length > 0 && (
                  <Button
                    size="xs"
                    onClick={() =>
                      onPayReceives(
                        supplier.id,
                        unpaidReceives.map((r) => r.id),
                      )
                    }
                  >
                    <Banknote className="size-3.5" />
                    Pay {unpaidReceives.length} Unpaid Receive{unpaidReceives.length > 1 ? "s" : ""}
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="xs"
                variant={tab === "unpaid" ? "primary" : "ghost"}
                onClick={() => setTab("unpaid")}
              >
                <Banknote className="size-3.5" />
                Unpaid Receives ({unpaidReceives.length})
              </Button>
              <Button
                size="xs"
                variant={tab === "purchases" ? "primary" : "ghost"}
                onClick={() => setTab("purchases")}
              >
                <FileText className="size-3.5" />
                Recent Stock-Ins ({recentPurchases.length})
              </Button>
              <Button
                size="xs"
                variant={tab === "payments" ? "primary" : "ghost"}
                onClick={() => setTab("payments")}
              >
                <Receipt className="size-3.5" />
                Payment Vouchers ({recentPayments.length})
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

          {tab === "unpaid" && (
            <DataTable
              ariaLabel="Unpaid supplier receives"
              columns={unpaidColumns}
              rows={unpaidReceives}
              rowKey={(r) => r.id}
              onRowClick={(r) => onOpenPurchase(r.id)}
              emptyMessage="No unpaid stock-in receives for this supplier."
            />
          )}

          {tab === "purchases" && (
            <DataTable
              ariaLabel="Recent supplier stock-ins"
              columns={purchaseColumns}
              rows={recentPurchases}
              rowKey={(p) => p.id}
              onRowClick={(p) => onOpenPurchase(p.id)}
              emptyMessage="No stock-in receives recorded yet."
            />
          )}

          {tab === "payments" && (
            <DataTable
              ariaLabel="Recent supplier payment vouchers"
              columns={paymentColumns}
              rows={recentPayments}
              rowKey={(pm) => pm.id}
              onRowClick={(pm) => onOpenPayment(pm.id)}
              emptyMessage="No payment vouchers recorded yet."
            />
          )}
        </div>
      ) : (
        <p className="text-xs text-destructive py-4">Unable to load supplier ledger.</p>
      )}
    </NativeModal>
  );
}
