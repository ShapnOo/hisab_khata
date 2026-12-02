"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  Download,
  FileDown,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Printer,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { NativeModal } from "@/components/shared/NativeModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Textarea } from "@/components/ui/FormField";
import { formatCurrency, formatDateTime, printDocument } from "@/lib/utils";
import { billSubmissionsService, purchasesService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { BillSubmissionStatus } from "@/types/api";
import { PdfAttachmentPages } from "./PdfAttachmentPages";

export interface BillSubmissionDetailModalProps {
  submissionId: string | null;
  canApprove: boolean;
  canVoid: boolean;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getStatusVariant(
  status: BillSubmissionStatus,
): "info" | "warning" | "success" | "destructive" {
  switch (status) {
    case "SUBMITTED":
      return "info";
    case "APPROVED":
      return "warning";
    case "PAID":
      return "success";
    case "VOIDED":
      return "destructive";
  }
}

function buildAttachmentTitle(att: {
  challanNo: string | null;
  challanDate: string | null;
  gatepassNo: string | null;
  gatepassDate: string | null;
  supplierInvoiceNo: string | null;
  originalFilename: string;
}): string {
  const parts: string[] = [];
  if (att.challanNo) {
    parts.push(`Challan #${att.challanNo}${att.challanDate ? ` (${att.challanDate})` : ""}`);
  }
  if (att.gatepassNo) {
    parts.push(`Gatepass #${att.gatepassNo}${att.gatepassDate ? ` (${att.gatepassDate})` : ""}`);
  }
  if (att.supplierInvoiceNo) {
    parts.push(`Inv #${att.supplierInvoiceNo}`);
  }
  if (parts.length === 0) {
    return att.originalFilename;
  }
  return `${parts.join(" · ")} — ${att.originalFilename}`;
}

export function BillSubmissionDetailModal({
  submissionId,
  canApprove,
  canVoid,
  onClose,
}: BillSubmissionDetailModalProps) {
  const queryClient = useQueryClient();
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  const detailQuery = useQuery({
    queryKey: ["bill-submission-detail", submissionId],
    queryFn: () => billSubmissionsService.getById(submissionId!),
    enabled: Boolean(submissionId),
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: "APPROVED" | "PAID") =>
      billSubmissionsService.updateStatus(submissionId!, nextStatus),
    onSuccess: (updated) => {
      toast.success(`Bill ${updated.submissionNo} marked as ${updated.status}`);
      void queryClient.invalidateQueries({ queryKey: ["bill-submission-detail", submissionId] });
      void queryClient.invalidateQueries({ queryKey: ["bill-submissions"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiClientError ? error.message : "Failed to update bill status",
      );
    },
  });

  const voidMutation = useMutation({
    mutationFn: () => billSubmissionsService.void(submissionId!, voidReason.trim()),
    onSuccess: (updated) => {
      toast.success(`Bill ${updated.submissionNo} voided`);
      setVoidDialogOpen(false);
      setVoidReason("");
      void queryClient.invalidateQueries({ queryKey: ["bill-submission-detail", submissionId] });
      void queryClient.invalidateQueries({ queryKey: ["bill-submissions"] });
    },
    onError: (error) => {
      toast.error(error instanceof ApiClientError ? error.message : "Failed to void bill");
    },
  });

  const detail = detailQuery.data;
  const estProfitNum = detail ? Number(detail.estimatedProfit) : 0;

  const tableTotals = detail
    ? detail.items.reduce(
        (acc, it) => ({
          qty: acc.qty + Number(it.qty),
          purchaseTotal: acc.purchaseTotal + Number(it.lineTotal),
          saleTotal: acc.saleTotal + Number(it.expectedSingleTotal),
          grossProfit: acc.grossProfit + Number(it.estimatedProfit),
        }),
        { qty: 0, purchaseTotal: 0, saleTotal: 0, grossProfit: 0 },
      )
    : { qty: 0, purchaseTotal: 0, saleTotal: 0, grossProfit: 0 };

  return (
    <>
      <NativeModal
        open={Boolean(submissionId)}
        onClose={onClose}
        title={detail ? `Bill Submission · ${detail.submissionNo}` : "Bill Submission Details"}
        subtitle={detail ? detail.title : "Loading bill submission..."}
        maxWidthClass="max-w-6xl"
      >
        {detailQuery.isLoading ? (
          <div className="space-y-3 py-6">
            <div className="h-16 rounded-lg bg-muted animate-pulse" />
            <div className="h-44 rounded-lg bg-muted animate-pulse" />
          </div>
        ) : detail ? (
          <div className="space-y-5">
            <div className="printable-invoice space-y-5">
              {/* Page 1: Accounts Bill Submission Report */}
              <div className="rounded-lg border border-border bg-card p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                        Hisab Khata · Accounts Bill Submission Report
                      </span>
                      <Badge variant={getStatusVariant(detail.status)}>{detail.status}</Badge>
                    </div>
                    <h2 className="text-lg font-bold text-foreground">{detail.submissionNo}</h2>
                    <p className="text-sm font-medium text-foreground">{detail.title}</p>
                    <p className="text-xs text-muted-foreground">
                      Supplier:{" "}
                      <span className="font-medium text-foreground">
                        {detail.supplierName ?? "Multiple Suppliers (Combined Bill)"}
                      </span>
                      {detail.supplierCompany ? ` · ${detail.supplierCompany}` : ""}
                      {detail.supplierPhone ? ` · ${detail.supplierPhone}` : ""}
                    </p>
                  </div>

                  <div className="text-right text-xs text-muted-foreground space-y-1">
                    <p>
                      Submission Date:{" "}
                      <span className="font-semibold text-foreground">{detail.submissionDate}</span>
                    </p>
                    <p>
                      Submitted By:{" "}
                      <span className="font-medium text-foreground">{detail.createdByName}</span>
                    </p>
                    <p>Created: {formatDateTime(detail.createdAt)}</p>
                    <p>
                      Receives:{" "}
                      <span className="font-semibold text-foreground">{detail.purchases.length}</span>{" "}
                      · Documents:{" "}
                      <span className="font-semibold text-foreground">{detail.attachments.length}</span>
                    </p>
                  </div>
                </div>

                {detail.status === "VOIDED" && detail.voidReason && (
                  <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                    <span className="font-semibold">Voided:</span> {detail.voidReason}
                  </div>
                )}

                {/* Financial Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-[11px] text-muted-foreground">Purchase Cost</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-foreground">
                      {formatCurrency(detail.totalPurchaseCost)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-[11px] text-muted-foreground">Other Costing</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-foreground">
                      {formatCurrency(detail.totalOtherCost)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-primary/25 bg-primary/5 p-3">
                    <p className="text-[11px] font-medium text-primary">Total Landed Cost</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-primary">
                      {formatCurrency(detail.totalLandedCost)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-[11px] text-muted-foreground">Total Sale Value</p>
                    <p className="mt-1 text-sm font-bold tabular-nums text-foreground">
                      {formatCurrency(detail.expectedSingleSaleValue)}
                    </p>
                    <p className="text-[10px] text-muted-foreground tabular-nums">
                      Bulk: {formatCurrency(detail.expectedBulkSaleValue)}
                    </p>
                  </div>
                  <div
                    className={`rounded-lg border p-3 ${
                      estProfitNum >= 0
                        ? "border-emerald-200 bg-emerald-50/60"
                        : "border-destructive/30 bg-destructive/5"
                    }`}
                  >
                    <p className="text-[11px] text-muted-foreground">
                      Net {estProfitNum >= 0 ? "Profit" : "Loss"}
                    </p>
                    <p
                      className={`mt-1 text-sm font-bold tabular-nums ${
                        estProfitNum >= 0 ? "text-emerald-700" : "text-destructive"
                      }`}
                    >
                      {formatCurrency(detail.estimatedProfit)}
                    </p>
                  </div>
                </div>

                {detail.notes && (
                  <div className="rounded-md bg-muted/30 px-3 py-2 text-xs">
                    <span className="font-semibold text-foreground">Accounts Note: </span>
                    <span className="text-muted-foreground">{detail.notes}</span>
                  </div>
                )}

                {/* Section 1: Clean Receive & Challan Summary Table */}
                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    1. Receive, Challan &amp; Gatepass Summary ({detail.purchases.length})
                  </h3>
                  <div className="overflow-x-auto rounded-md border border-slate-300">
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr className="border-b border-slate-300">
                          <th className="border-r border-slate-200 px-2.5 py-2 text-center font-semibold w-9">
                            SL
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                            Receive No &amp; Date
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-left font-semibold">
                            Supplier &amp; Inv
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                            Challan
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                            Gatepass
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Purchase
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Other Cost
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Landed Cost
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Sale Value
                          </th>
                          <th className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Profit / Loss
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {detail.purchases.map((p, rIdx) => {
                          const receiveItems = detail.items.filter((it) => it.purchaseId === p.id);
                          const receiveSale = receiveItems.reduce(
                            (s, it) => s + Number(it.expectedSingleTotal),
                            0,
                          );
                          const receivePurchase = Number(p.totalAmount);
                          const receiveOther = Number(p.otherCostAmount ?? 0);
                          const receiveLanded = receivePurchase + receiveOther;
                          const receiveProfit = receiveSale - receiveLanded;

                          return (
                            <tr key={p.id} className="hover:bg-slate-50/60">
                              <td className="border-r border-slate-200 px-2.5 py-2 text-center text-slate-500 tabular-nums">
                                {rIdx + 1}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 whitespace-nowrap">
                                <p className="font-semibold text-slate-900">{p.purchaseNo}</p>
                                <p className="text-[10px] text-slate-500">{p.purchaseDate}</p>
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2">
                                <p className="font-medium text-slate-900">{p.supplierName}</p>
                                <p className="text-[10px] text-slate-500">
                                  {p.supplierInvoiceNo ? `Inv #${p.supplierInvoiceNo}` : "—"}
                                </p>
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 whitespace-nowrap">
                                <p className="font-medium text-slate-900">{p.challanNo || "—"}</p>
                                <p className="text-[10px] text-slate-500">{p.challanDate || "—"}</p>
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 whitespace-nowrap">
                                <p className="font-medium text-slate-900">{p.gatepassNo || "—"}</p>
                                <p className="text-[10px] text-slate-500">{p.gatepassDate || "—"}</p>
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap text-slate-800">
                                {formatCurrency(receivePurchase)}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap text-slate-600">
                                {formatCurrency(receiveOther)}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap text-slate-900">
                                {formatCurrency(receiveLanded)}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right font-medium tabular-nums whitespace-nowrap text-slate-800">
                                {formatCurrency(receiveSale)}
                              </td>
                              <td
                                className={`px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap ${
                                  receiveProfit >= 0 ? "text-emerald-700" : "text-destructive"
                                }`}
                              >
                                {receiveProfit >= 0 ? "+" : ""}
                                {formatCurrency(receiveProfit)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                        <tr>
                          <td colSpan={5} className="border-r border-slate-200 px-2.5 py-2 text-right">
                            Total ({detail.purchases.length} Receives)
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                            {formatCurrency(detail.totalPurchaseCost)}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                            {formatCurrency(detail.totalOtherCost)}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap text-primary">
                            {formatCurrency(detail.totalLandedCost)}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap">
                            {formatCurrency(detail.expectedSingleSaleValue)}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-right tabular-nums whitespace-nowrap ${
                              estProfitNum >= 0 ? "text-emerald-700" : "text-destructive"
                            }`}
                          >
                            {estProfitNum >= 0 ? "+" : ""}
                            {formatCurrency(detail.estimatedProfit)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Section 2: Clean Individual Product Breakdown Table */}
                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    2. Individual Product Cost, Sale &amp; Profit Details ({detail.items.length} Products)
                  </h3>
                  <div className="overflow-x-auto rounded-md border border-slate-300">
                    <table className="w-full border-collapse text-[11px]">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr className="border-b border-slate-300">
                          <th className="border-r border-slate-200 px-2.5 py-2 text-center font-semibold w-9">
                            SL
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                            Receive Ref
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-left font-semibold">
                            Product &amp; SKU
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Qty
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Unit Cost
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Purchase Total
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Sale Rate
                          </th>
                          <th className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Sale Total
                          </th>
                          <th className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">
                            Profit / Loss
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {detail.items.map((it, idx) => {
                          const itemProfit = Number(it.estimatedProfit);
                          return (
                            <tr key={it.id} className="hover:bg-slate-50/60">
                              <td className="border-r border-slate-200 px-2.5 py-2 text-center text-slate-500 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 whitespace-nowrap">
                                <p className="font-medium text-slate-800">{it.purchaseNo}</p>
                                {it.challanNo && (
                                  <p className="text-[10px] text-slate-500">Ch: {it.challanNo}</p>
                                )}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2">
                                <p className="font-medium text-slate-900">{it.productName}</p>
                                <p className="text-[10px] text-slate-500">{it.productSku}</p>
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap text-slate-800">
                                {Number(it.qty)} {it.unitLabel}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap text-slate-600">
                                {formatCurrency(it.unitCost)}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap text-slate-900">
                                {formatCurrency(it.lineTotal)}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums whitespace-nowrap text-slate-600">
                                {formatCurrency(it.singleSalePrice)}
                              </td>
                              <td className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap text-slate-900">
                                {formatCurrency(it.expectedSingleTotal)}
                              </td>
                              <td
                                className={`px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap ${
                                  itemProfit >= 0 ? "text-emerald-700" : "text-destructive"
                                }`}
                              >
                                {itemProfit >= 0 ? "+" : ""}
                                {formatCurrency(it.estimatedProfit)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t-2 border-slate-300 bg-slate-50">
                        <tr>
                          <td colSpan={3} className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold text-slate-800">
                            Products Sub-Total ({detail.items.length} items)
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                            {tableTotals.qty}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right text-slate-400">
                            —
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                            {formatCurrency(detail.totalPurchaseCost)}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right text-slate-400">
                            —
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                            {formatCurrency(detail.expectedSingleSaleValue)}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap ${
                              tableTotals.grossProfit >= 0 ? "text-emerald-700" : "text-destructive"
                            }`}
                          >
                            {tableTotals.grossProfit >= 0 ? "+" : ""}
                            {formatCurrency(tableTotals.grossProfit)}
                          </td>
                        </tr>
                        {Number(detail.totalOtherCost) > 0 && (
                          <tr className="border-t border-slate-200">
                            <td colSpan={5} className="border-r border-slate-200 px-2.5 py-1.5 text-right text-slate-600">
                              + Other Costing (Transport / Labor / Packaging)
                            </td>
                            <td className="border-r border-slate-200 px-2.5 py-1.5 text-right font-medium tabular-nums whitespace-nowrap text-slate-800">
                              + {formatCurrency(detail.totalOtherCost)}
                            </td>
                            <td className="border-r border-slate-200 px-2.5 py-1.5 text-right text-slate-400">
                              —
                            </td>
                            <td className="border-r border-slate-200 px-2.5 py-1.5 text-right text-slate-400">
                              —
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-medium tabular-nums whitespace-nowrap text-destructive">
                              - {formatCurrency(detail.totalOtherCost)}
                            </td>
                          </tr>
                        )}
                        <tr className="border-t-2 border-primary/40 bg-primary/5 font-bold">
                          <td colSpan={3} className="border-r border-slate-200 px-2.5 py-2.5 text-right uppercase tracking-wide text-slate-900">
                            Grand Total Sum (Accounts Submission)
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap text-slate-900">
                            {tableTotals.qty}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right text-slate-400">
                            —
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap text-primary">
                            {formatCurrency(detail.totalLandedCost)}
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right text-slate-400">
                            —
                          </td>
                          <td className="border-r border-slate-200 px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap text-slate-900">
                            {formatCurrency(detail.expectedSingleSaleValue)}
                          </td>
                          <td
                            className={`px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap ${
                              estProfitNum >= 0 ? "text-emerald-700" : "text-destructive"
                            }`}
                          >
                            {estProfitNum >= 0 ? "+" : ""}
                            {formatCurrency(detail.estimatedProfit)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                {/* Signature Footer for Accounts Submission */}
                <div className="grid grid-cols-3 gap-6 pt-8 text-center text-[11px] text-muted-foreground">
                  <div className="border-t border-border pt-1.5">
                    Prepared By ({detail.createdByName})
                  </div>
                  <div className="border-t border-border pt-1.5">Checked By</div>
                  <div className="border-t border-border pt-1.5">Accounts Approved By</div>
                </div>
              </div>

              {/* Subsequent Pages: Uploaded Challan & Bill Documents with Title */}
              {detail.attachments.length > 0 ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between print:hidden">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Paperclip className="size-3.5" />
                      Supporting Documents ({detail.attachments.length}) — Each document prints on
                      its own subsequent page with Attachment Title
                    </h3>
                  </div>

                  {detail.attachments.map((att, idx) => {
                    const url = purchasesService.getAttachmentUrl(att.purchaseId, att.id);
                    const isImage = att.mimeType.startsWith("image/");
                    const isPdf = att.mimeType === "application/pdf";
                    const attachmentTitle = buildAttachmentTitle(att);

                    if (isPdf) {
                      return (
                        <PdfAttachmentPages
                          key={att.id}
                          url={url}
                          attachmentIndex={idx}
                          totalAttachments={detail.attachments.length}
                          submissionNo={detail.submissionNo}
                          attachmentTitle={attachmentTitle}
                          supplierName={att.supplierName}
                          purchaseNo={att.purchaseNo}
                          purchaseDate={att.purchaseDate}
                          fileSizeText={formatBytes(att.fileSizeBytes)}
                          originalFilename={att.originalFilename}
                        />
                      );
                    }

                    return (
                      <div
                        key={att.id}
                        className="print-page-break rounded-lg border border-border bg-card p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                          <div className="flex items-start gap-2.5 text-xs">
                            {isImage ? (
                              <ImageIcon className="mt-0.5 size-4 shrink-0 text-primary" />
                            ) : (
                              <FileText className="mt-0.5 size-4 shrink-0 text-primary" />
                            )}
                            <div className="space-y-0.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                                Attachment {idx + 1} of {detail.attachments.length} ·{" "}
                                {detail.submissionNo}
                              </p>
                              <h4 className="text-sm font-bold text-foreground">
                                {attachmentTitle}
                              </h4>
                              <p className="text-[11px] text-muted-foreground">
                                Supplier: <span className="font-medium text-foreground">{att.supplierName}</span>{" "}
                                · Receive: {att.purchaseNo} ({att.purchaseDate}) ·{" "}
                                {formatBytes(att.fileSizeBytes)}
                              </p>
                            </div>
                          </div>

                          <a
                            href={`${url}?download=1`}
                            target="_blank"
                            rel="noreferrer"
                            className="print:hidden inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                          >
                            <Download className="size-3.5" />
                            Download
                          </a>
                        </div>

                        {isImage ? (
                          <div className="flex justify-center rounded-md bg-muted/20 p-2 print:bg-white print:p-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={attachmentTitle}
                              className="max-h-[840px] w-auto max-w-full rounded object-contain print:max-h-[245mm]"
                            />
                          </div>
                        ) : (
                          <div className="rounded-md border border-border bg-muted/20 p-4 text-xs text-muted-foreground">
                            Attachment ready:{" "}
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-primary underline"
                            >
                              {att.originalFilename}
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground print:hidden">
                  No challan or bill documents are attached to the selected stock-in receives.
                </div>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 print:hidden">
              <div className="flex flex-wrap items-center gap-2">
                {canApprove && detail.status === "SUBMITTED" && (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={statusMutation.isPending}
                    onClick={() => statusMutation.mutate("APPROVED")}
                  >
                    <CheckCircle2 className="size-3.5" />
                    Approve Bill
                  </Button>
                )}
                {canApprove &&
                  (detail.status === "SUBMITTED" || detail.status === "APPROVED") && (
                    <Button
                      variant="outline"
                      size="sm"
                      loading={statusMutation.isPending}
                      onClick={() => statusMutation.mutate("PAID")}
                    >
                      <Wallet className="size-3.5" />
                      Mark Paid
                    </Button>
                  )}
                {canVoid && detail.status !== "VOIDED" && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setVoidDialogOpen(true)}
                  >
                    <Ban className="size-3.5" />
                    Void Submission
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => printDocument(`Bill-Submission-${detail.submissionNo}`)}
                >
                  <FileDown className="size-3.5" />
                  Save PDF
                </Button>
                <Button
                  size="sm"
                  onClick={() => printDocument(`Bill-Submission-${detail.submissionNo}`)}
                >
                  <Printer className="size-3.5" />
                  Print Bill &amp; Docs
                </Button>
                <Button variant="outline" size="sm" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <p className="py-4 text-xs text-destructive">Unable to load bill submission details.</p>
        )}
      </NativeModal>

      {voidDialogOpen && detail && (
        <NativeModal
          open={voidDialogOpen}
          onClose={() => setVoidDialogOpen(false)}
          title={`Void Bill Submission ${detail.submissionNo}`}
          subtitle="Marks this Accounts bill submission as VOIDED (stock-in receives remain untouched)"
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
            <FieldWrapper label="Reason for Voiding" htmlFor="void-bill-submission-reason" required>
              <Textarea
                id="void-bill-submission-reason"
                required
                autoFocus
                minLength={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Wrong receives selected or revised bill needed"
              />
            </FieldWrapper>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setVoidDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" size="sm" loading={voidMutation.isPending}>
                Confirm Void
              </Button>
            </div>
          </form>
        </NativeModal>
      )}
    </>
  );
}
