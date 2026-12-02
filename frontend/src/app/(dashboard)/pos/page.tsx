"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  RotateCcw,
  ShoppingCart,
  Trash2,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { CustomerFormModal } from "@/features/customers/CustomerModals";
import {
  PosCartPane,
  PosCatalogPane,
  PosPaymentModal,
  type PosCartRow,
} from "@/features/sales/PosParts";
import { SaleInvoiceModal } from "@/features/sales/SaleInvoiceModal";
import { SaleReturnModal } from "@/features/sales/SaleReturnModal";
import { useAuth } from "@/hooks/useAuth";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { formatCurrency, generateUUID } from "@/lib/utils";
import { ApiClientError } from "@/services/apiClient";
import {
  categoriesService,
  customersService,
  productsService,
  salesService,
  type SaveCustomerPayload,
} from "@/services";
import type { PaymentMethod, ProductRecord, SaleMode } from "@/types/api";

export default function PosPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canCreateSale = hasPermission("sales:create");
  const canQuickAddCustomer = hasPermission("customers:write");
  const canOverrideCreditLimit = hasPermission("sales:override_credit_limit");

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [defaultMode, setDefaultMode] = useState<SaleMode>("SINGLE");
  const [productSearch, setProductSearch] = useState("");
  const debouncedProductSearch = useDebouncedValue(productSearch, 250);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [cart, setCart] = useState<PosCartRow[]>([]);
  const [returnModalOpen, setReturnModalOpen] = useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [paidAmountInput, setPaidAmountInput] = useState("");
  const [paidTouched, setPaidTouched] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [overrideCreditLimit, setOverrideCreditLimit] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateUUID());

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [createdSaleId, setCreatedSaleId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const { data: productsRes, isLoading: productsLoading } = useQuery({
    queryKey: ["pos-products", debouncedProductSearch, selectedCategoryId],
    queryFn: () =>
      productsService.list({
        limit: 100,
        search: debouncedProductSearch.trim() || undefined,
        categoryId: selectedCategoryId || undefined,
        isActive: "true",
      }),
  });

  const { data: categoriesRes } = useQuery({
    queryKey: ["pos-categories"],
    queryFn: () =>
      categoriesService.list({
        onlyParents: true,
        activeOnly: true,
        limit: 100,
      }),
  });

  const { data: customersRes } = useQuery({
    queryKey: ["pos-customers"],
    queryFn: () => customersService.list({ limit: 100, isActive: "true" }),
  });

  const products = useMemo(() => productsRes?.data ?? [], [productsRes]);
  const categories = useMemo(() => categoriesRes?.data ?? [], [categoriesRes]);
  const customers = useMemo(() => customersRes?.data ?? [], [customersRes]);

  const walkInCustomer = useMemo(
    () => customers.find((c) => c.isWalkIn) ?? customers[0] ?? null,
    [customers]
  );

  const activeCustomerId = selectedCustomerId || walkInCustomer?.id || "";
  const selectedCustomer = customers.find((c) => c.id === activeCustomerId) ?? null;

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of cart) {
      map.set(row.productId, row.qty);
    }
    return map;
  }, [cart]);

  const totalQty = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);
  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
    [cart]
  );
  const discountNum = Math.max(0, Number(discountAmount) || 0);
  const netTotal = Math.max(0, subtotal - discountNum);
  const effectivePaidAmount = paidTouched ? paidAmountInput : netTotal.toFixed(2);
  const paidNum = Math.max(0, Math.min(netTotal, Number(effectivePaidAmount) || 0));
  const dueNum = Math.max(0, netTotal - paidNum);

  const hasStockIssues = cart.some((row) => row.qty <= 0 || row.qty > row.currentStock);
  const walkInDueBlocked = Boolean(selectedCustomer?.isWalkIn && dueNum > 0.005);

  const canSubmit =
    canCreateSale &&
    cart.length > 0 &&
    Boolean(activeCustomerId) &&
    !hasStockIssues &&
    !walkInDueBlocked;

  const addProductToCart = (product: ProductRecord, mode: SaleMode = defaultMode) => {
    const stock = Number(product.currentStock);
    if (stock <= 0) {
      toast.error(`${product.name} is out of stock`);
      return;
    }
    const singlePrice = Number(product.suggestedSinglePrice);
    const bulkPrice = Number(product.suggestedBulkPrice);
    const suggested = mode === "BULK" ? bulkPrice : singlePrice;

    setCart((prev) => {
      const existing = prev.find((row) => row.productId === product.id);
      if (existing) {
        return prev.map((row) =>
          row.productId === product.id ? { ...row, qty: row.qty + 1 } : row
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          nameBn: product.nameBn,
          sku: product.sku,
          unitLabel: product.unitLabel,
          currentStock: stock,
          singleSalePrice: singlePrice,
          bulkSalePrice: bulkPrice,
          costPrice:
            product.weightedAvgCost !== undefined ? Number(product.weightedAvgCost) : null,
          saleMode: mode,
          qty: 1,
          unitPrice: suggested,
        },
      ];
    });
  };

  const handleGlobalModeSwitch = (mode: SaleMode) => {
    setDefaultMode(mode);
    setCart((prev) =>
      prev.map((row) => ({
        ...row,
        saleMode: mode,
        unitPrice: mode === "BULK" ? row.bulkSalePrice : row.singleSalePrice,
      }))
    );
  };

  const handleScanSubmit = async () => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find(
      (p) => p.barcode?.toLowerCase() === q || p.sku.toLowerCase() === q
    );
    let target = exactMatch || (products.length === 1 ? products[0] : undefined);
    if (!target) {
      try {
        const res = await productsService.list({
          search: productSearch.trim(),
          isActive: "true",
          limit: 10,
        });
        const remote = res.data ?? [];
        target =
          remote.find((p) => p.barcode?.toLowerCase() === q || p.sku.toLowerCase() === q) ??
          (remote.length === 1 ? remote[0] : undefined);
      } catch {
        // Ignore transient lookup errors; user still sees catalog list
      }
    }
    if (target) {
      addProductToCart(target);
      setProductSearch("");
    }
  };

  const handleClearCart = () => {
    setCart([]);
    setDiscountAmount("0");
    setPaidAmountInput("");
    setPaidTouched(false);
    setSubmitError(null);
  };

  const keydownHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keydownHandlerRef.current = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F9") {
        e.preventDefault();
        if (cart.length > 0 && !payModalOpen) {
          setSubmitError(null);
          setPayModalOpen(true);
        }
      } else if (e.altKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        handleGlobalModeSwitch(defaultMode === "SINGLE" ? "BULK" : "SINGLE");
      }
    };
  });

  // Global keyboard shortcuts (F2 Search, F9 Pay, Alt+M Mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keydownHandlerRef.current(e);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const quickAddCustomerMutation = useMutation({
    mutationFn: (payload: SaveCustomerPayload) => customersService.create(payload),
    onSuccess: async (customer) => {
      setQuickAddOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["pos-customers"] });
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      setSelectedCustomerId(customer.id);
    },
  });

  const createSaleMutation = useMutation({
    mutationFn: async () => {
      if (!activeCustomerId) throw new Error("Please select a customer");
      return salesService.create(
        {
          customerId: activeCustomerId,
          defaultSaleMode: defaultMode,
          discountAmount: discountNum,
          paidAmount: paidNum,
          paymentMethod,
          referenceNo: referenceNo.trim() || null,
          overrideCreditLimit,
          notes: notes.trim() || null,
          items: cart.map((item) => ({
            productId: item.productId,
            saleMode: item.saleMode,
            qty: item.qty,
            unitPrice: item.unitPrice,
          })),
        },
        idempotencyKey
      );
    },
    onSuccess: async (sale) => {
      setPayModalOpen(false);
      setSubmitError(null);
      setCart([]);
      setDiscountAmount("0");
      setPaidAmountInput("");
      setPaidTouched(false);
      setReferenceNo("");
      setNotes("");
      setOverrideCreditLimit(false);
      setIdempotencyKey(generateUUID());
      setCreatedSaleId(sale.id);
      toast.success(`Invoice ${sale.invoiceNo} completed`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pos-products"] }),
        queryClient.invalidateQueries({ queryKey: ["pos-customers"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["customers"] }),
        queryClient.invalidateQueries({ queryKey: ["sales"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
      ]);
    },
    onError: (err) => {
      setSubmitError(err instanceof ApiClientError ? err.message : "Failed to create invoice");
    },
  });

  if (!canCreateSale) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          You do not have permission (`sales:create`) to access POS billing.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="lg:h-[calc(100dvh-5.75rem)] flex flex-col">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 flex-1 min-h-0">
        {/* LEFT PANE: Current Sale & Checkout */}
        <Card className="lg:col-span-7 flex flex-col min-h-0">
          <CardContent className="flex flex-1 flex-col min-h-0 gap-2.5 pt-3.5 pb-3.5">
            {/* Top Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5 shrink-0">
              <div>
                <div className="flex items-center gap-1.5">
                  <ShoppingCart className="size-3.5 text-primary" />
                  <h1 className="text-xs font-extrabold text-foreground">Current Sale</h1>
                  <Badge variant={defaultMode === "BULK" ? "warning" : "primary"}>
                    {defaultMode === "BULK" ? "Wholesale" : "Single"}
                  </Badge>
                </div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">
                  {totalQty} qty · {cart.length} {cart.length === 1 ? "line" : "lines"}
                  {selectedCustomer && (
                    <>
                      {" "}
                      · <UserCheck className="inline size-2.5" /> {selectedCustomer.name}
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Single vs Wholesale Mode Switch */}
                <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleGlobalModeSwitch("SINGLE")}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                      defaultMode === "SINGLE"
                        ? "bg-primary text-primary-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Single
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGlobalModeSwitch("BULK")}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                      defaultMode === "BULK"
                        ? "bg-amber-500 text-white shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Wholesale
                  </button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setReturnModalOpen(true)}
                >
                  <RotateCcw className="size-3" />
                  Return by Invoice
                </Button>
              </div>
            </div>

            {/* Cart Table */}
            <PosCartPane
              items={cart}
              onChangeMode={(productId, mode) =>
                setCart((prev) =>
                  prev.map((row) =>
                    row.productId === productId
                      ? {
                          ...row,
                          saleMode: mode,
                          unitPrice:
                            mode === "BULK" ? row.bulkSalePrice : row.singleSalePrice,
                        }
                      : row
                  )
                )
              }
              onChangeQty={(productId, qty) =>
                setCart((prev) =>
                  prev.map((row) => (row.productId === productId ? { ...row, qty } : row))
                )
              }
              onChangeUnitPrice={(productId, unitPrice) =>
                setCart((prev) =>
                  prev.map((row) =>
                    row.productId === productId ? { ...row, unitPrice } : row
                  )
                )
              }
              onResetSuggestedPrice={(productId) =>
                setCart((prev) =>
                  prev.map((row) =>
                    row.productId === productId
                      ? {
                          ...row,
                          unitPrice:
                            row.saleMode === "BULK"
                              ? row.bulkSalePrice
                              : row.singleSalePrice,
                        }
                      : row
                  )
                )
              }
              onRemoveItem={(productId) =>
                setCart((prev) => prev.filter((row) => row.productId !== productId))
              }
            />

            {/* Totals & Actions Footer */}
            <div className="mt-auto shrink-0 space-y-2 border-t border-border/70 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>
                  Sub: <strong className="font-mono text-foreground">{formatCurrency(subtotal)}</strong>
                  {" · "}
                  Disc: <strong className="font-mono text-foreground">{formatCurrency(discountNum)}</strong>
                </span>
                <span className="text-[11px]">
                  Buyer:{" "}
                  <button
                    type="button"
                    onClick={() => setPayModalOpen(true)}
                    className="font-semibold text-primary hover:underline"
                  >
                    {selectedCustomer?.name || "Walk-in Customer"}
                  </button>
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-xs font-extrabold text-foreground">Grand Total</span>
                <span className="font-mono text-xl font-black text-foreground">
                  {formatCurrency(netTotal)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="md"
                  disabled={cart.length === 0 || hasStockIssues}
                  onClick={() => {
                    setSubmitError(null);
                    setPayModalOpen(true);
                  }}
                >
                  <Banknote className="size-3.5" />
                  Pay &amp; Checkout (F9)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={cart.length === 0}
                  onClick={handleClearCart}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/25"
                >
                  <Trash2 className="size-3.5" />
                  Clear Sale
                </Button>
              </div>

              {/* Compact Keyboard Shortcuts Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-2 gap-y-1 rounded-lg bg-muted/35 px-2.5 py-1.5 text-[10px] text-muted-foreground">
                <div><strong className="font-mono text-foreground">F2</strong> Scan focus</div>
                <div><strong className="font-mono text-foreground">F9</strong> Pay &amp; print</div>
                <div><strong className="font-mono text-foreground">Alt+M</strong> Single / Bulk</div>
                <div><strong className="font-mono text-foreground">Enter</strong> Quick add</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* RIGHT PANE: Product Catalog & Category Pills */}
        <Card className="lg:col-span-5 flex flex-col min-h-0">
          <CardContent className="flex flex-1 flex-col min-h-0 pt-3.5 pb-3.5">
            <PosCatalogPane
              products={products}
              categories={categories}
              isLoading={productsLoading}
              search={productSearch}
              onSearchChange={setProductSearch}
              selectedCategoryId={selectedCategoryId}
              onCategoryChange={setSelectedCategoryId}
              activeMode={defaultMode}
              cartQtyMap={cartQtyMap}
              searchInputRef={searchInputRef}
              onAddProduct={(p) => addProductToCart(p)}
              onScanSubmit={handleScanSubmit}
            />
          </CardContent>
        </Card>
      </div>

      {/* Checkout & Baki Settlement Modal */}
      <PosPaymentModal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        customers={customers}
        customerId={activeCustomerId}
        onCustomerChange={(id) => {
          setSelectedCustomerId(id);
          setOverrideCreditLimit(false);
        }}
        onOpenQuickAddCustomer={() => setQuickAddOpen(true)}
        canQuickAddCustomer={canQuickAddCustomer}
        subtotal={subtotal}
        discountAmount={discountAmount}
        onDiscountChange={setDiscountAmount}
        paidAmount={effectivePaidAmount}
        onPaidAmountChange={(val) => {
          setPaidTouched(true);
          setPaidAmountInput(val);
        }}
        paymentMethod={paymentMethod}
        onPaymentMethodChange={setPaymentMethod}
        referenceNo={referenceNo}
        onReferenceNoChange={setReferenceNo}
        notes={notes}
        onNotesChange={setNotes}
        overrideCreditLimit={overrideCreditLimit}
        onOverrideCreditLimitChange={setOverrideCreditLimit}
        canOverrideCreditLimit={canOverrideCreditLimit}
        isSubmitting={createSaleMutation.isPending}
        canSubmit={canSubmit}
        errorMsg={submitError}
        onSubmit={() => {
          setSubmitError(null);
          createSaleMutation.mutate();
        }}
      />

      {quickAddOpen && (
        <CustomerFormModal
          key="pos-quick-add-customer"
          open={quickAddOpen}
          editingCustomer={null}
          loading={quickAddCustomerMutation.isPending}
          onClose={() => setQuickAddOpen(false)}
          onSubmit={(payload) => quickAddCustomerMutation.mutate(payload)}
        />
      )}

      <SaleInvoiceModal
        saleId={createdSaleId}
        onClose={() => setCreatedSaleId(null)}
      />

      <SaleReturnModal
        open={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
      />
    </div>
  );
}
