"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, PackagePlus } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { FieldWrapper, Input, Textarea } from "@/components/ui/FormField";
import { DatePicker } from "@/components/shared/DatePicker";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import {
  ProductFormModal,
  QuickBrandModal,
  QuickCategoryModal,
} from "@/features/products/ProductModals";
import {
  PurchaseAttachmentsCard,
  PurchaseItemsEditor,
  PurchasePaymentSummaryCard,
  type DraftPurchaseLine,
} from "@/features/purchases/StockInFormParts";
import { SupplierFormModal, type SaveSupplierPayload } from "@/features/suppliers/SupplierModals";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency, generateUUID } from "@/lib/utils";
import {
  brandsService,
  categoriesService,
  productsService,
  purchasesService,
  suppliersService,
  type SaveProductPayload,
} from "@/services";
import { ApiClientError } from "@/services/apiClient";
import type { PaymentMethod, ProductRecord } from "@/types/api";

function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function NewPurchasePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const canCreate = hasPermission("purchases:create");
  const canQuickAddSupplier = hasPermission("suppliers:write");
  const canQuickAddProduct = hasPermission("products:create");
  const canViewCost = hasPermission("inventory:view_cost");

  const [supplierId, setSupplierId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(todayLocalIso);
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState("");
  const [challanNo, setChallanNo] = useState("");
  const [challanDate, setChallanDate] = useState("");
  const [gatepassNo, setGatepassNo] = useState("");
  const [gatepassDate, setGatepassDate] = useState("");
  const [otherCostAmount, setOtherCostAmount] = useState("0");
  const [otherCostNote, setOtherCostNote] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftPurchaseLine[]>([
    {
      rowKey: "row-1",
      productId: "",
      qty: "1",
      unitCost: "",
      suggestedSinglePrice: "",
      suggestedBulkPrice: "",
    },
  ]);
  const [files, setFiles] = useState<File[]>([]);
  const [paidAmount, setPaidAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paymentReferenceNo, setPaymentReferenceNo] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateUUID());

  const [quickSupplierOpen, setQuickSupplierOpen] = useState(false);
  const [quickProductTargetRowKey, setQuickProductTargetRowKey] = useState<string | null>(null);
  const [quickCatState, setQuickCatState] = useState<{
    open: boolean;
    defaultParentId: string | null;
  }>({ open: false, defaultParentId: null });
  const [quickBrandOpen, setQuickBrandOpen] = useState(false);

  const suppliersQuery = useQuery({
    queryKey: ["suppliers", "stock-in-select"],
    queryFn: () => suppliersService.list({ limit: 100, activeOnly: true }),
    enabled: canCreate,
  });

  const productsQuery = useQuery({
    queryKey: ["products", "stock-in-select"],
    queryFn: () => productsService.list({ limit: 100, activeOnly: true }),
    enabled: canCreate,
  });

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesService.list({ limit: 100, activeOnly: true }),
    enabled: canCreate && canQuickAddProduct,
  });

  const brandsQuery = useQuery({
    queryKey: ["brands"],
    queryFn: () => brandsService.list({ limit: 100, activeOnly: true }),
    enabled: canCreate && canQuickAddProduct,
  });

  const productsList = useMemo(() => productsQuery.data?.data ?? [], [productsQuery.data]);
  const productsById = useMemo(
    () => new Map<string, ProductRecord>(productsList.map((p) => [p.id, p])),
    [productsList],
  );

  const supplierOptions = useMemo(
    () =>
      (suppliersQuery.data?.data ?? []).map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.companyName ?? s.phone ?? undefined,
        badge: Number(s.currentPayable) > 0 ? `Due ${formatCurrency(s.currentPayable)}` : undefined,
      })),
    [suppliersQuery.data],
  );

  const productOptions = useMemo(
    () =>
      productsList.map((p) => ({
        value: p.id,
        label: p.nameBn ? `${p.name} (${p.nameBn})` : p.name,
        sublabel: `${p.sku}${p.barcode ? ` · ${p.barcode}` : ""}${p.brandName ? ` · ${p.brandName}` : ""}${p.categoryName ? ` · ${p.categoryName}` : ""}${p.subcategoryName ? ` > ${p.subcategoryName}` : ""}`,
        badge: `${Number(p.currentStock)} ${p.unitLabel}`,
      })),
    [productsList],
  );

  const grandTotal = useMemo(
    () =>
      lines.reduce((sum, l) => {
        const q = Number(l.qty);
        const c = Number(l.unitCost);
        if (!Number.isFinite(q) || !Number.isFinite(c) || q <= 0 || c < 0) return sum;
        return sum + q * c;
      }, 0),
    [lines],
  );

  const quickSupplierMutation = useMutation({
    mutationFn: (payload: SaveSupplierPayload) => suppliersService.create(payload),
    onSuccess: (created) => {
      toast.success(`Supplier "${created.name}" added`);
      setSupplierId(created.id);
      setQuickSupplierOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to create supplier");
    },
  });

  const quickCategoryMutation = useMutation({
    mutationFn: (payload: { name: string; parentId: string | null }) =>
      categoriesService.create(payload),
    onSuccess: () => {
      toast.success("Saved cleanly");
      setQuickCatState({ open: false, defaultParentId: null });
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save category");
    },
  });

  const quickBrandMutation = useMutation({
    mutationFn: (name: string) => brandsService.create({ name }),
    onSuccess: () => {
      toast.success("Brand saved cleanly");
      setQuickBrandOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["brands"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save brand");
    },
  });

  const quickProductMutation = useMutation({
    mutationFn: (payload: SaveProductPayload) => productsService.create(payload),
    onSuccess: (created) => {
      toast.success(`Product "${created.name}" added`);
      if (quickProductTargetRowKey) {
        setLines((prev) =>
          prev.map((row) =>
            row.rowKey === quickProductTargetRowKey
              ? {
                  ...row,
                  productId: created.id,
                  suggestedSinglePrice: Number(created.suggestedSinglePrice).toFixed(2),
                  suggestedBulkPrice: Number(created.suggestedBulkPrice).toFixed(2),
                }
              : row,
          ),
        );
      }
      setQuickProductTargetRowKey(null);
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to create product");
    },
  });

  const createPurchaseMutation = useMutation({
    mutationFn: () => {
      const parsedItems = lines.map((l) => ({
        productId: l.productId,
        qty: Number(l.qty),
        unitCost: Number(l.unitCost),
        suggestedSinglePrice: Number(l.suggestedSinglePrice),
        suggestedBulkPrice: Number(l.suggestedBulkPrice),
      }));
      const paidNum = Math.max(0, Math.min(grandTotal, Number(paidAmount) || 0));

      return purchasesService.create(
        {
          supplierId,
          purchaseDate,
          supplierInvoiceNo: supplierInvoiceNo.trim() || null,
          challanNo: challanNo.trim() || null,
          challanDate: challanDate || null,
          gatepassNo: gatepassNo.trim() || null,
          gatepassDate: gatepassDate || null,
          otherCostAmount: Math.max(0, Number(otherCostAmount) || 0),
          otherCostNote: otherCostNote.trim() || null,
          paidAmount: Number(paidNum.toFixed(2)),
          paymentMethod,
          paymentReferenceNo: paidNum > 0 ? paymentReferenceNo.trim() || null : null,
          notes: notes.trim() || null,
          items: parsedItems,
        },
        files,
        idempotencyKey,
      );
    },
    onSuccess: (created) => {
      toast.success(`Stock-in ${created.purchaseNo} saved & product prices updated`);
      void queryClient.invalidateQueries({ queryKey: ["purchases"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-payments"] });
      router.push("/purchases");
    },
    onError: (err) => {
      setIdempotencyKey(generateUUID());
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save stock-in");
    },
  });

  const handleRowChange = (rowKey: string, patch: Partial<DraftPurchaseLine>) => {
    setIdempotencyKey(generateUUID());
    setLines((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const next = { ...row, ...patch };
        if (patch.productId !== undefined && patch.productId !== row.productId) {
          const prod = patch.productId ? productsById.get(patch.productId) : undefined;
          const suggestedCost = canViewCost
            ? prod?.latestPurchaseCost || prod?.weightedAvgCost
            : undefined;
          next.unitCost =
            suggestedCost && Number(suggestedCost) > 0
              ? Number(suggestedCost).toFixed(2)
              : "";
          next.suggestedSinglePrice = prod
            ? Number(prod.suggestedSinglePrice).toFixed(2)
            : "";
          next.suggestedBulkPrice = prod
            ? Number(prod.suggestedBulkPrice).toFixed(2)
            : "";
        }
        return next;
      }),
    );
  };

  const handleHeaderQuickAddProduct = () => {
    const emptyRow = lines.find((l) => !l.productId);
    if (emptyRow) {
      setQuickProductTargetRowKey(emptyRow.rowKey);
      return;
    }
    const newRowKey = `row-${generateUUID()}`;
    setLines((prev) => [
      ...prev,
      {
        rowKey: newRowKey,
        productId: "",
        qty: "1",
        unitCost: "",
        suggestedSinglePrice: "",
        suggestedBulkPrice: "",
      },
    ]);
    setQuickProductTargetRowKey(newRowKey);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      toast.error("Select a supplier before saving");
      return;
    }
    if (!purchaseDate) {
      toast.error("Select stock-in date");
      return;
    }
    const invalidLine = lines.some((l) => {
      const q = Number(l.qty);
      const c = Number(l.unitCost);
      const s = Number(l.suggestedSinglePrice);
      const b = Number(l.suggestedBulkPrice);
      return (
        !l.productId ||
        !Number.isFinite(q) ||
        q <= 0 ||
        l.unitCost === "" ||
        !Number.isFinite(c) ||
        c < 0 ||
        l.suggestedSinglePrice === "" ||
        !Number.isFinite(s) ||
        s < 0 ||
        l.suggestedBulkPrice === "" ||
        !Number.isFinite(b) ||
        b < 0
      );
    });
    if (invalidLine) {
      toast.error(
        "Each row needs a product, positive qty, purchase price, single price, and wholesale price",
      );
      return;
    }
    createPurchaseMutation.mutate();
  };

  if (!canCreate) {
    return (
      <Card>
        <CardContent className="py-10 text-center space-y-3 text-xs">
          <p className="font-bold text-foreground">You do not have permission to create stock-ins.</p>
          <Link href="/purchases" className="text-primary underline font-semibold">
            Back to Stock-In list
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <PageHeader
        icon={PackagePlus}
        title="New Stock-In Receive"
        subtitle="Bring multiple products into inventory with supplier challan attachments"
        actions={
          <Link
            href="/purchases"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3.5 h-9 text-xs font-bold text-foreground hover:bg-secondary/60 transition-colors"
          >
            <ArrowLeft className="size-4" />
            Back to List
          </Link>
        }
      />

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Supplier, Challan &amp; Gatepass Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {/* Row 1: Supplier, Date & Bill No */}
              <div className="grid sm:grid-cols-3 gap-3.5">
                <FieldWrapper label="Supplier" required>
                  <SearchableSelect
                    options={supplierOptions}
                    value={supplierId}
                    onChange={(val) => {
                      setSupplierId(val);
                      setIdempotencyKey(generateUUID());
                    }}
                    placeholder="Select supplier..."
                    searchPlaceholder="Search supplier..."
                    quickAddLabel={canQuickAddSupplier ? "+ Add New Supplier" : undefined}
                    onQuickAdd={canQuickAddSupplier ? () => setQuickSupplierOpen(true) : undefined}
                  />
                </FieldWrapper>

                <FieldWrapper label="Stock-In Date" required>
                  <DatePicker
                    value={purchaseDate}
                    onChange={(val) => {
                      setPurchaseDate(val);
                      setIdempotencyKey(generateUUID());
                    }}
                  />
                </FieldWrapper>

                <FieldWrapper label="Supplier Bill / Invoice No" htmlFor="stk-inv-no">
                  <Input
                    id="stk-inv-no"
                    value={supplierInvoiceNo}
                    onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                    placeholder="Optional bill / invoice no"
                  />
                </FieldWrapper>
              </div>

              {/* Row 2: Challan & Gatepass Details */}
              <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Challan &amp; Gatepass Details (Optional)
                </p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <FieldWrapper label="Challan No" htmlFor="stk-challan-no">
                    <Input
                      id="stk-challan-no"
                      value={challanNo}
                      onChange={(e) => {
                        setChallanNo(e.target.value);
                        setIdempotencyKey(generateUUID());
                      }}
                      placeholder="Challan #"
                    />
                  </FieldWrapper>

                  <FieldWrapper label="Challan Date">
                    <DatePicker
                      value={challanDate}
                      onChange={(val) => {
                        setChallanDate(val);
                        setIdempotencyKey(generateUUID());
                      }}
                      placeholder="Challan date"
                    />
                  </FieldWrapper>

                  <FieldWrapper label="Gatepass No" htmlFor="stk-gatepass-no">
                    <Input
                      id="stk-gatepass-no"
                      value={gatepassNo}
                      onChange={(e) => {
                        setGatepassNo(e.target.value);
                        setIdempotencyKey(generateUUID());
                      }}
                      placeholder="Gatepass #"
                    />
                  </FieldWrapper>

                  <FieldWrapper label="Gatepass Date">
                    <DatePicker
                      value={gatepassDate}
                      onChange={(val) => {
                        setGatepassDate(val);
                        setIdempotencyKey(generateUUID());
                      }}
                      placeholder="Gatepass date"
                    />
                  </FieldWrapper>
                </div>
              </div>

              {/* Row 3: Other Costing & Note */}
              <div className="grid sm:grid-cols-3 gap-3.5">
                <FieldWrapper
                  label="Other Costing (৳)"
                  htmlFor="stk-other-cost"
                  hint="Transport, labor, van fare, packaging"
                >
                  <Input
                    id="stk-other-cost"
                    type="number"
                    min={0}
                    step="0.01"
                    value={otherCostAmount}
                    onChange={(e) => {
                      setOtherCostAmount(e.target.value);
                      setIdempotencyKey(generateUUID());
                    }}
                    placeholder="0.00"
                  />
                </FieldWrapper>

                <FieldWrapper label="Other Cost Note" htmlFor="stk-other-note" className="sm:col-span-2">
                  <Input
                    id="stk-other-note"
                    value={otherCostNote}
                    onChange={(e) => setOtherCostNote(e.target.value)}
                    placeholder="e.g. Van fare, loading labor, packaging..."
                  />
                </FieldWrapper>
              </div>

              {/* Row 4: Receive Notes */}
              <FieldWrapper label="Receive Notes" htmlFor="stk-notes">
                <Textarea
                  id="stk-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes (transport, damage check, carton count...)"
                  className="min-h-14"
                />
              </FieldWrapper>
            </CardContent>
          </Card>

          <PurchaseItemsEditor
            lines={lines}
            productOptions={productOptions}
            productsById={productsById}
            canQuickAddProduct={canQuickAddProduct}
            onAddRow={() =>
              setLines((prev) => [
                ...prev,
                {
                  rowKey: `row-${generateUUID()}`,
                  productId: "",
                  qty: "1",
                  unitCost: "",
                  suggestedSinglePrice: "",
                  suggestedBulkPrice: "",
                },
              ])
            }
            onRemoveRow={(rowKey) =>
              setLines((prev) => (prev.length > 1 ? prev.filter((r) => r.rowKey !== rowKey) : prev))
            }
            onChangeRow={handleRowChange}
            onQuickAddProduct={(rowKey) => setQuickProductTargetRowKey(rowKey)}
            onHeaderQuickAddProduct={handleHeaderQuickAddProduct}
          />
        </div>

        <div className="space-y-5 lg:sticky lg:top-20">
          <PurchaseAttachmentsCard
            files={files}
            onAddFiles={(incoming) => {
              setIdempotencyKey(generateUUID());
              setFiles((prev) => [...prev, ...incoming]);
            }}
            onRemoveFile={(index) => {
              setIdempotencyKey(generateUUID());
              setFiles((prev) => prev.filter((_, idx) => idx !== index));
            }}
          />

          <PurchasePaymentSummaryCard
            grandTotal={grandTotal}
            paidAmount={paidAmount}
            paymentMethod={paymentMethod}
            paymentReferenceNo={paymentReferenceNo}
            isSubmitting={createPurchaseMutation.isPending}
            canSubmit={Boolean(supplierId) && lines.some((l) => Boolean(l.productId))}
            onPaidAmountChange={(val) => {
              setIdempotencyKey(generateUUID());
              setPaidAmount(val);
            }}
            onMethodChange={setPaymentMethod}
            onRefChange={setPaymentReferenceNo}
          />
        </div>
      </div>

      {quickSupplierOpen && (
        <SupplierFormModal
          key="quick-supplier-modal"
          open={quickSupplierOpen}
          editingSupplier={null}
          loading={quickSupplierMutation.isPending}
          onClose={() => setQuickSupplierOpen(false)}
          onSubmit={(payload) => quickSupplierMutation.mutate(payload)}
        />
      )}

      {quickProductTargetRowKey && (
        <ProductFormModal
          key="quick-product-modal"
          open={Boolean(quickProductTargetRowKey)}
          editingProduct={null}
          categories={categoriesQuery.data?.data ?? []}
          brands={brandsQuery.data?.data ?? []}
          loading={quickProductMutation.isPending}
          onClose={() => setQuickProductTargetRowKey(null)}
          onQuickAddCategory={(parentId) =>
            setQuickCatState({ open: true, defaultParentId: parentId ?? null })
          }
          onQuickAddBrand={() => setQuickBrandOpen(true)}
          onSubmit={(payload) => quickProductMutation.mutate(payload)}
        />
      )}

      {quickCatState.open && (
        <QuickCategoryModal
          key={`quick-category-modal-${quickCatState.defaultParentId ?? "root"}`}
          open={quickCatState.open}
          parentCategories={categoriesQuery.data?.data ?? []}
          defaultParentId={quickCatState.defaultParentId}
          loading={quickCategoryMutation.isPending}
          onClose={() => setQuickCatState({ open: false, defaultParentId: null })}
          onSubmit={(payload) => quickCategoryMutation.mutate(payload)}
        />
      )}

      {quickBrandOpen && (
        <QuickBrandModal
          key="quick-brand-modal"
          open={quickBrandOpen}
          loading={quickBrandMutation.isPending}
          onClose={() => setQuickBrandOpen(false)}
          onSubmit={(name) => quickBrandMutation.mutate(name)}
        />
      )}
    </form>
  );
}
