"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  PauseCircle,
  PlayCircle,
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
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency } from "@/lib/utils";
import { ApiClientError } from "@/services/apiClient";
import {
  categoriesService,
  customersService,
  productsService,
  salesService,
  type SaveCustomerPayload,
} from "@/services";
import type { PaymentMethod, ProductRecord, SaleMode } from "@/types/api";

interface HeldCart {
  id: string;
  label: string;
  mode: SaleMode;
  customerId: string;
  items: PosCartRow[];
  heldAt: string;
}

export default function PosPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canCreateSale = hasPermission("sales:create");
  const canQuickAddCustomer = hasPermission("customers:write");
  const canOverrideCreditLimit = hasPermission("sales:override_credit_limit");

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [defaultMode, setDefaultMode] = useState<SaleMode>("SINGLE");
  const [productSearch, setProductSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [cart, setCart] = useState<PosCartRow[]>([]);
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [paidAmountInput, setPaidAmountInput] = useState("");
  const [paidTouched, setPaidTouched] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [overrideCreditLimit, setOverrideCreditLimit] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [createdSaleId, setCreatedSaleId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const { data: productsRes, isLoading: productsLoading } = useQuery({
    queryKey: ["pos-products", productSearch, selectedCategoryId],
    queryFn: () =>
      productsService.list({
        limit: 80,
        search: productSearch.trim() || undefined,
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
        limit: 50,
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

  const handleScanSubmit = () => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find(
      (p) => p.barcode?.toLowerCase() === q || p.sku.toLowerCase() === q
    );
    const target = exactMatch || (products.length === 1 ? products[0] : undefined);
    if (target) {
      addProductToCart(target);
      setProductSearch("");
    }
  };

  const handleHoldCart = () => {
    if (cart.length === 0) return;
    const label = selectedCustomer?.name || `Cart #${heldCarts.length + 1}`;
    setHeldCarts((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        label,
        mode: defaultMode,
        customerId: activeCustomerId,
        items: cart,
        heldAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    setCart([]);
    setDiscountAmount("0");
    setPaidTouched(false);
    toast.success(`Held cart for ${label}`);
  };

  const handleRecallLatest = () => {
    const latest = heldCarts[heldCarts.length - 1];
    if (!latest) return;
    setHeldCarts((prev) => prev.slice(0, -1));
    setCart(latest.items);
    setDefaultMode(latest.mode);
    if (latest.customerId) setSelectedCustomerId(latest.customerId);
    setPaidTouched(false);
    toast.success(`Recalled held cart (${latest.label})`);
  };

  const handleClearCart = () => {
    setCart([]);
    setDiscountAmount("0");
    setPaidAmountInput("");
    setPaidTouched(false);
    setSubmitError(null);
  };

  // Global keyboard shortcuts (F2 Search, F3 Hold, F4 Recall, F9 Pay, Alt+M Mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F3") {
        e.preventDefault();
        if (cart.length > 0) handleHoldCart();
      } else if (e.key === "F4") {
        e.preventDefault();
        if (heldCarts.length > 0) handleRecallLatest();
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
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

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
      setIdempotencyKey(crypto.randomUUID());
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
    <div className="space-y-3">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* LEFT PANE: Current Sale & Checkout */}
        <Card className="xl:col-span-6 flex flex-col">
          <CardContent className="flex flex-1 flex-col gap-3 pt-4 pb-4">
            {/* Top Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <ShoppingCart className="size-4 text-primary" />
                  <h1 className="text-sm font-extrabold text-foreground">Current Sale</h1>
                  <Badge variant={defaultMode === "BULK" ? "warning" : "primary"}>
                    {defaultMode === "BULK" ? "Wholesale" : "Single"}
                  </Badge>
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  {totalQty} qty · {cart.length} {cart.length === 1 ? "line" : "lines"}
                  {selectedCustomer && (
                    <>
                      {" "}
                      · <UserCheck className="inline size-3" /> {selectedCustomer.name}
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
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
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
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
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
                  disabled={cart.length === 0}
                  onClick={handleHoldCart}
                  title="Hold cart (F3)"
                >
                  <PauseCircle className="size-3.5" />
                  Hold
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={heldCarts.length === 0}
                  onClick={handleRecallLatest}
                  title="Recall held cart (F4)"
                >
                  <PlayCircle className="size-3.5" />
                  Recall{heldCarts.length > 0 ? ` (${heldCarts.length})` : ""}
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
            <div className="mt-auto space-y-3 border-t border-border/70 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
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
                <span className="text-sm font-extrabold text-foreground">Grand Total</span>
                <span className="font-mono text-2xl font-black text-foreground">
                  {formatCurrency(netTotal)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  size="lg"
                  disabled={cart.length === 0 || hasStockIssues}
                  onClick={() => {
                    setSubmitError(null);
                    setPayModalOpen(true);
                  }}
                >
                  <Banknote className="size-4" />
                  Pay &amp; Checkout (F9)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={cart.length === 0}
                  onClick={handleClearCart}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/25"
                >
                  <Trash2 className="size-4" />
                  Clear Sale
                </Button>
              </div>

              {/* Compact Keyboard Shortcuts Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 rounded-xl bg-muted/35 px-3 py-2 text-[10px] text-muted-foreground">
                <div><strong className="font-mono text-foreground">F2</strong> Scan / search focus</div>
                <div><strong className="font-mono text-foreground">F3</strong> Hold current cart</div>
                <div><strong className="font-mono text-foreground">F4</strong> Recall held cart</div>
                <div><strong className="font-mono text-foreground">F9</strong> Pay &amp; print</div>
                <div><strong className="font-mono text-foreground">Alt+M</strong> Single / Wholesale</div>
                <div><strong className="font-mono text-foreground">Enter</strong> Quick add scan</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* RIGHT PANE: Product Catalog & Category Pills */}
        <Card className="xl:col-span-6 flex flex-col">
          <CardContent className="flex flex-1 flex-col pt-4 pb-4">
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
    </div>
  );
}
