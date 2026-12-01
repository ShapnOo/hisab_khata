"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Barcode, Plus, Search, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input } from "@/components/ui/FormField";
import { PageHeader } from "@/components/shared/PageHeader";
import { CustomerFormModal } from "@/features/customers/CustomerModals";
import { PosCartTable, PosCheckoutCard, type PosCartRow } from "@/features/sales/PosParts";
import { SaleInvoiceModal } from "@/features/sales/SaleInvoiceModal";
import { useAuth } from "@/hooks/useAuth";
import { formatCurrency } from "@/lib/utils";
import { ApiClientError } from "@/services/apiClient";
import {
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

  const [defaultMode, setDefaultMode] = useState<SaleMode>("SINGLE");
  const [productSearch, setProductSearch] = useState("");
  const [cart, setCart] = useState<PosCartRow[]>([]);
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

  const [createdSaleId, setCreatedSaleId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const { data: productsRes, isLoading: productsLoading } = useQuery({
    queryKey: ["pos-products", productSearch],
    queryFn: () =>
      productsService.list({
        limit: 40,
        search: productSearch.trim() || undefined,
        isActive: "true",
      }),
  });

  const { data: customersRes } = useQuery({
    queryKey: ["pos-customers"],
    queryFn: () => customersService.list({ limit: 100, isActive: "true" }),
  });

  const products = useMemo(() => productsRes?.data ?? [], [productsRes]);
  const customers = useMemo(() => customersRes?.data ?? [], [customersRes]);

  const walkInCustomer = useMemo(
    () => customers.find((c) => c.isWalkIn) ?? customers[0] ?? null,
    [customers]
  );

  const activeCustomerId = selectedCustomerId || walkInCustomer?.id || "";

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
    [cart]
  );

  const netTotal = useMemo(() => {
    const disc = Math.max(0, Number(discountAmount) || 0);
    return Math.max(0, subtotal - disc);
  }, [subtotal, discountAmount]);

  const effectivePaidAmount = paidTouched ? paidAmountInput : netTotal.toFixed(2);

  const addProductToCart = (product: ProductRecord, mode: SaleMode = defaultMode) => {
    const stock = Number(product.currentStock);
    if (stock <= 0) return;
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
      if (!activeCustomerId) {
        throw new Error("Please select a customer");
      }
      const paidVal = Math.max(0, Math.min(netTotal, Number(effectivePaidAmount) || 0));
      const discVal = Math.max(0, Number(discountAmount) || 0);
      return salesService.create(
        {
          customerId: activeCustomerId,
          defaultSaleMode: defaultMode,
          discountAmount: discVal,
          paidAmount: paidVal,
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

  const selectedCustomer = customers.find((c) => c.id === activeCustomerId) ?? null;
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quick POS Sale"
        description="Single & Wholesale dual-mode billing with live suggested rates, manual price override, and instant Baki tracking."
        actions={
          <div className="inline-flex rounded-xl border border-border bg-card p-1 shadow-xs">
            <button
              type="button"
              onClick={() => handleGlobalModeSwitch("SINGLE")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                defaultMode === "SINGLE"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Single (Retail)
            </button>
            <button
              type="button"
              onClick={() => handleGlobalModeSwitch("BULK")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                defaultMode === "BULK"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Wholesale (Bulk)
            </button>
          </div>
        }
      />

      {!canCreateSale ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            You do not have permission (`sales:create`) to create POS invoices.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Product Picker & Cart */}
          <div className="space-y-4 xl:col-span-8">
            <Card>
              <CardContent className="space-y-4 pt-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search product by name, Bengali name, SKU, or scan barcode..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && products[0] && products.length === 1) {
                        e.preventDefault();
                        addProductToCart(products[0]);
                        setProductSearch("");
                      }
                    }}
                    className="pl-9"
                  />
                </div>

                {productsLoading ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    Loading products...
                  </div>
                ) : products.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">
                    No active products matched your search.
                  </div>
                ) : (
                  <div className="grid max-h-72 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                    {products.map((product) => {
                      const stock = Number(product.currentStock);
                      const outOfStock = stock <= 0;
                      const suggested =
                        defaultMode === "BULK"
                          ? product.suggestedBulkPrice
                          : product.suggestedSinglePrice;

                      return (
                        <button
                          key={product.id}
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addProductToCart(product)}
                          className="group flex flex-col justify-between rounded-xl border border-border/80 bg-background p-3 text-left transition-all hover:border-primary/50 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="line-clamp-1 text-sm font-semibold text-foreground group-hover:text-primary">
                                {product.name}
                              </span>
                              <Plus className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                              <span className="font-mono">{product.sku}</span>
                              {product.barcode && (
                                <span className="inline-flex items-center gap-0.5 font-mono">
                                  <Barcode className="h-3 w-3" />
                                  {product.barcode}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between border-t border-border/50 pt-2 text-xs">
                            <span className="font-mono font-bold text-primary">
                              {formatCurrency(suggested)}
                            </span>
                            <Badge variant={outOfStock ? "destructive" : "neutral"}>
                              {stock} {product.unitLabel}
                            </Badge>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <ShoppingBag className="h-4 w-4 text-primary" />
                  Invoice Cart ({cart.length} {cart.length === 1 ? "item" : "items"})
                </h2>
                {cart.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCart([]);
                      setPaidTouched(false);
                    }}
                  >
                    Clear Cart
                  </Button>
                )}
              </div>

              <PosCartTable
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
            </div>
          </div>

          {/* Right: Checkout */}
          <div className="xl:col-span-4">
            <PosCheckoutCard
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
          </div>
        </div>
      )}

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
