"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckSquare,
  Eye,
  FileCheck2,
  Paperclip,
  Plus,
  Receipt,
  Search,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { DatePicker } from "@/components/shared/DatePicker";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FieldWrapper, Input } from "@/components/ui/FormField";
import { BillSubmissionDetailModal } from "@/features/purchases/BillSubmissionDetailModal";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency } from "@/lib/utils";
import { billSubmissionsService, purchasesService, suppliersService } from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type {
  BillSubmissionListItem,
  BillSubmissionStatus,
  PurchaseListItem,
} from "@/types/api";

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

function getTodayDateString(): string {
  const now = new Date(Date.now() + 6 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

export default function BillSubmissionsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const canCreate = hasPermission("purchases:create");
  const canApprove = hasPermission("purchases:create");
  const canVoid = hasPermission("purchases:void");

  const [activeTab, setActiveTab] = useState<"list" | "create">("list");

  // --- Submitted Bills List State ---
  const [listPage, setListPage] = useState(1);
  const [listSearch, setListSearch] = useState("");
  const debouncedListSearch = useDebouncedValue(listSearch, 250);
  const [listSupplierId, setListSupplierId] = useState("");
  const [listStatus, setListStatus] = useState<"" | BillSubmissionStatus>("");
  const [listFromDate, setListFromDate] = useState("");
  const [listToDate, setListToDate] = useState("");
  const [detailSubmissionId, setDetailSubmissionId] = useState<string | null>(null);

  // --- Create Bill Submission State ---
  const [receivePage, setReceivePage] = useState(1);
  const [receiveSearch, setReceiveSearch] = useState("");
  const debouncedReceiveSearch = useDebouncedValue(receiveSearch, 250);
  const [receiveSupplierId, setReceiveSupplierId] = useState("");
  const [receiveFromDate, setReceiveFromDate] = useState("");
  const [receiveToDate, setReceiveToDate] = useState("");
  const [supplierSearch, setSupplierSearch] = useState("");

  const [selectedMap, setSelectedMap] = useState<Record<string, PurchaseListItem>>({});
  const [submissionDate, setSubmissionDate] = useState(getTodayDateString);
  const [billTitle, setBillTitle] = useState("");
  const [billNotes, setBillNotes] = useState("");

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", "bill-submission-filter", supplierSearch],
    queryFn: () =>
      suppliersService.list({
        limit: 50,
        activeOnly: true,
        search: supplierSearch.trim() || undefined,
      }),
  });

  const supplierOptions = useMemo(
    () => [
      { value: "", label: "All Suppliers" },
      ...(suppliersQuery.data?.data ?? []).map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.companyName || s.phone || undefined,
      })),
    ],
    [suppliersQuery.data],
  );

  const submissionsQuery = useQuery({
    queryKey: [
      "bill-submissions",
      listPage,
      debouncedListSearch,
      listSupplierId,
      listStatus,
      listFromDate,
      listToDate,
    ],
    queryFn: () =>
      billSubmissionsService.list({
        page: listPage,
        limit: 25,
        search: debouncedListSearch.trim() || undefined,
        supplierId: listSupplierId || undefined,
        status: listStatus || undefined,
        from: listFromDate || undefined,
        to: listToDate || undefined,
      }),
    enabled: activeTab === "list",
  });

  const receivesQuery = useQuery({
    queryKey: [
      "purchases-for-bill-submission",
      receivePage,
      debouncedReceiveSearch,
      receiveSupplierId,
      receiveFromDate,
      receiveToDate,
    ],
    queryFn: () =>
      purchasesService.list({
        page: receivePage,
        limit: 25,
        status: "COMPLETED",
        search: debouncedReceiveSearch.trim() || undefined,
        supplierId: receiveSupplierId || undefined,
        from: receiveFromDate || undefined,
        to: receiveToDate || undefined,
      }),
    enabled: activeTab === "create",
  });

  const createMutation = useMutation({
    mutationFn: () =>
      billSubmissionsService.create({
        purchaseIds: Object.keys(selectedMap),
        submissionDate,
        title: billTitle.trim() || null,
        notes: billNotes.trim() || null,
      }),
    onSuccess: (created) => {
      toast.success(`Bill Submission ${created.submissionNo} created`);
      setSelectedMap({});
      setBillTitle("");
      setBillNotes("");
      setActiveTab("list");
      setDetailSubmissionId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["bill-submissions"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiClientError ? error.message : "Failed to create bill submission",
      );
    },
  });

  const selectedReceives = useMemo(() => Object.values(selectedMap), [selectedMap]);
  const selectedTotals = useMemo(() => {
    let purchaseCost = 0;
    let otherCost = 0;
    let attachments = 0;
    for (const p of selectedReceives) {
      purchaseCost += Number(p.totalAmount);
      otherCost += Number(p.otherCostAmount ?? 0);
      attachments += p.attachmentCount ?? 0;
    }
    return {
      count: selectedReceives.length,
      purchaseCost,
      otherCost,
      landedCost: purchaseCost + otherCost,
      attachments,
    };
  }, [selectedReceives]);

  const currentPageReceives = receivesQuery.data?.data ?? [];
  const allCurrentPageSelected =
    currentPageReceives.length > 0 &&
    currentPageReceives.every((p) => Boolean(selectedMap[p.id]));

  const toggleSelectOne = (p: PurchaseListItem) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[p.id]) {
        delete next[p.id];
      } else {
        next[p.id] = p;
      }
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (allCurrentPageSelected) {
        for (const p of currentPageReceives) {
          delete next[p.id];
        }
      } else {
        for (const p of currentPageReceives) {
          next[p.id] = p;
        }
      }
      return next;
    });
  };

  const submissionColumns: DataTableColumn<BillSubmissionListItem>[] = [
    {
      key: "submissionNo",
      header: "Submission #",
      render: (b) => (
        <div>
          <p className="font-semibold text-foreground">{b.submissionNo}</p>
          <p className="text-[11px] text-muted-foreground">{b.submissionDate}</p>
        </div>
      ),
    },
    {
      key: "title",
      header: "Title & Supplier",
      render: (b) => (
        <div>
          <p className="font-medium text-foreground">{b.title}</p>
          <p className="text-[11px] text-muted-foreground">
            {b.supplierName ?? "Multiple Suppliers"} · By {b.createdByName}
          </p>
        </div>
      ),
    },
    {
      key: "counts",
      header: "Receives & Docs",
      render: (b) => (
        <div className="flex items-center gap-1.5">
          <Badge variant="neutral">{b.receiveCount} receives</Badge>
          {b.attachmentCount > 0 && (
            <Badge variant="info" className="gap-1">
              <Paperclip className="size-2.5" />
              {b.attachmentCount} docs
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "landedCost",
      header: "Landed Cost",
      align: "right",
      render: (b) => (
        <div className="tabular-nums">
          <p className="font-bold text-foreground">{formatCurrency(b.totalLandedCost)}</p>
          <p className="text-[10px] text-muted-foreground">
            Pur {formatCurrency(b.totalPurchaseCost)}
            {Number(b.totalOtherCost) > 0 ? ` + ${formatCurrency(b.totalOtherCost)}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "profit",
      header: "Sale Value & Est. P&L",
      align: "right",
      render: (b) => {
        const profit = Number(b.estimatedProfit);
        return (
          <div className="tabular-nums">
            <p className="font-medium text-foreground">
              {formatCurrency(b.expectedSingleSaleValue)}
            </p>
            <p
              className={`text-[11px] font-semibold ${
                profit >= 0 ? "text-emerald-700" : "text-destructive"
              }`}
            >
              {profit >= 0 ? "+" : ""}
              {formatCurrency(b.estimatedProfit)}
            </p>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (b) => <Badge variant={getStatusVariant(b.status)}>{b.status}</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (b) => (
        <div onClick={(e) => e.stopPropagation()}>
          <Button variant="outline" size="xs" onClick={() => setDetailSubmissionId(b.id)}>
            <Eye className="size-3.5" />
            View &amp; Print
          </Button>
        </div>
      ),
    },
  ];

  const receiveColumns: DataTableColumn<PurchaseListItem>[] = [
    {
      key: "select",
      header: "Pick",
      render: (p) => {
        const checked = Boolean(selectedMap[p.id]);
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleSelectOne(p);
            }}
            className="inline-flex items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label={`Select ${p.purchaseNo}`}
          >
            {checked ? (
              <CheckSquare className="size-4 text-primary" />
            ) : (
              <Square className="size-4" />
            )}
          </button>
        );
      },
    },
    {
      key: "purchaseNo",
      header: "Receive # & Date",
      render: (p) => (
        <div>
          <p className="font-semibold text-foreground">{p.purchaseNo}</p>
          <p className="text-[11px] text-muted-foreground">{p.purchaseDate}</p>
        </div>
      ),
    },
    {
      key: "supplier",
      header: "Supplier",
      render: (p) => (
        <div>
          <p className="font-medium text-foreground">{p.supplierName}</p>
          {p.supplierCompany && (
            <p className="text-[10px] text-muted-foreground">{p.supplierCompany}</p>
          )}
        </div>
      ),
    },
    {
      key: "refs",
      header: "Challan / Inv #",
      render: (p) => (
        <span className="text-xs text-muted-foreground">
          {p.challanNo || p.supplierInvoiceNo || "—"}
        </span>
      ),
    },
    {
      key: "docs",
      header: "Items & Docs",
      render: (p) => (
        <div className="flex items-center gap-1.5">
          <Badge variant="neutral">{p.itemCount} items</Badge>
          {p.attachmentCount > 0 && (
            <Badge variant="info" className="gap-1">
              <Paperclip className="size-2.5" />
              {p.attachmentCount}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "cost",
      header: "Purchase & Other Cost",
      align: "right",
      render: (p) => (
        <div className="tabular-nums">
          <p className="font-bold text-foreground">{formatCurrency(p.totalAmount)}</p>
          {Number(p.otherCostAmount ?? 0) > 0 && (
            <p className="text-[10px] text-muted-foreground">
              + Other {formatCurrency(p.otherCostAmount ?? 0)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Payment",
      render: (p) => (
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bill Submission"
        subtitle="Combine supplier stock-in receives into an Accounts bill with purchase cost, sale value, profit/loss & uploaded documents"
        icon={FileCheck2}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant={activeTab === "list" ? "primary" : "outline"}
              size="sm"
              onClick={() => setActiveTab("list")}
            >
              <Receipt className="size-3.5" />
              Submitted Bills
            </Button>
            {canCreate && (
              <Button
                variant={activeTab === "create" ? "primary" : "outline"}
                size="sm"
                onClick={() => setActiveTab("create")}
              >
                <Plus className="size-3.5" />
                New Bill Submission
              </Button>
            )}
          </div>
        }
      />

      {activeTab === "list" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border border-border bg-card p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={listSearch}
                onChange={(e) => {
                  setListSearch(e.target.value);
                  setListPage(1);
                }}
                placeholder="Search bill #, title, supplier..."
                className="pl-8"
              />
            </div>

            <SearchableSelect
              options={supplierOptions}
              value={listSupplierId}
              onChange={(val) => {
                setListSupplierId(val);
                setListPage(1);
              }}
              onSearchChange={setSupplierSearch}
              placeholder="All Suppliers"
            />

            <select
              value={listStatus}
              onChange={(e) => {
                setListStatus(e.target.value as "" | BillSubmissionStatus);
                setListPage(1);
              }}
              className="h-9 rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All Statuses</option>
              <option value="SUBMITTED">SUBMITTED</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PAID">PAID</option>
              <option value="VOIDED">VOIDED</option>
            </select>

            <DatePicker
              value={listFromDate}
              onChange={(val) => {
                setListFromDate(val);
                setListPage(1);
              }}
              placeholder="From Date"
            />

            <DatePicker
              value={listToDate}
              onChange={(val) => {
                setListToDate(val);
                setListPage(1);
              }}
              placeholder="To Date"
            />
          </div>

          <DataTable
            ariaLabel="Submitted bills list"
            columns={submissionColumns}
            rows={submissionsQuery.data?.data ?? []}
            rowKey={(b) => b.id}
            isLoading={submissionsQuery.isLoading}
            emptyMessage="No bill submissions found. Click 'New Bill Submission' to combine stock-in receives for Accounts."
            pagination={submissionsQuery.data?.meta}
            onPageChange={setListPage}
            onRowClick={(b) => setDetailSubmissionId(b.id)}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Selected Bill Builder Card */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Selected Stock-In Receives ({selectedTotals.count})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Select one or more completed supplier receives below. Sale value &amp; profit/loss
                  are calculated automatically upon submission, and all attached documents will print
                  on subsequent pages.
                </p>
              </div>
              {selectedTotals.count > 0 && (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => setSelectedMap({})}
                >
                  Clear Selection
                </Button>
              )}
              {currentPageReceives.length > 0 && (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={toggleSelectAllOnPage}
                >
                  {allCurrentPageSelected ? "Unselect Page" : "Select All on Page"}
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-border bg-muted/20 p-3">
                <p className="text-[11px] text-muted-foreground">Selected Receives</p>
                <p className="mt-0.5 text-sm font-bold text-foreground">
                  {selectedTotals.count} ({selectedTotals.attachments} docs)
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/20 p-3">
                <p className="text-[11px] text-muted-foreground">Purchase Cost</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
                  {formatCurrency(selectedTotals.purchaseCost)}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/20 p-3">
                <p className="text-[11px] text-muted-foreground">Other Costing</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
                  {formatCurrency(selectedTotals.otherCost)}
                </p>
              </div>
              <div className="rounded-lg border border-primary/25 bg-primary/5 p-3">
                <p className="text-[11px] font-medium text-primary">Total Landed Cost</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-primary">
                  {formatCurrency(selectedTotals.landedCost)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <FieldWrapper label="Submission Date" htmlFor="bill-submission-date" required>
                <DatePicker
                  value={submissionDate}
                  onChange={setSubmissionDate}
                />
              </FieldWrapper>

              <FieldWrapper label="Bill Title (Optional)" htmlFor="bill-submission-title">
                <Input
                  id="bill-submission-title"
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  placeholder="Auto-generated from supplier if blank"
                />
              </FieldWrapper>

              <FieldWrapper label="Accounts Note (Optional)" htmlFor="bill-submission-notes">
                <Input
                  id="bill-submission-notes"
                  value={billNotes}
                  onChange={(e) => setBillNotes(e.target.value)}
                  placeholder="e.g. Monthly supplier bill batch"
                />
              </FieldWrapper>

              <div>
                <Button
                  className="w-full"
                  disabled={selectedTotals.count === 0 || !submissionDate}
                  loading={createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                >
                  <FileCheck2 className="size-4" />
                  Submit Bill ({selectedTotals.count})
                </Button>
              </div>
            </div>
          </div>

          {/* Receive Picker Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-border bg-card p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={receiveSearch}
                onChange={(e) => {
                  setReceiveSearch(e.target.value);
                  setReceivePage(1);
                }}
                placeholder="Search receive #, challan, invoice..."
                className="pl-8"
              />
            </div>

            <SearchableSelect
              options={supplierOptions}
              value={receiveSupplierId}
              onChange={(val) => {
                setReceiveSupplierId(val);
                setReceivePage(1);
              }}
              onSearchChange={setSupplierSearch}
              placeholder="Filter by Supplier"
            />

            <DatePicker
              value={receiveFromDate}
              onChange={(val) => {
                setReceiveFromDate(val);
                setReceivePage(1);
              }}
              placeholder="From Date"
            />

            <DatePicker
              value={receiveToDate}
              onChange={(val) => {
                setReceiveToDate(val);
                setReceivePage(1);
              }}
              placeholder="To Date"
            />
          </div>

          <DataTable
            ariaLabel="Select stock-in receives for bill submission"
            columns={receiveColumns}
            rows={currentPageReceives}
            rowKey={(p) => p.id}
            isLoading={receivesQuery.isLoading}
            emptyMessage="No completed stock-in receives match your filters."
            pagination={receivesQuery.data?.meta}
            onPageChange={setReceivePage}
            onRowClick={toggleSelectOne}
          />
        </div>
      )}

      <BillSubmissionDetailModal
        submissionId={detailSubmissionId}
        canApprove={canApprove}
        canVoid={canVoid}
        onClose={() => setDetailSubmissionId(null)}
      />
    </div>
  );
}
