export type RoleCode = string;

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  roleCode: RoleCode;
  roleName?: string;
  mustChangePassword?: boolean;
  permissions: string[];
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  roleId: string;
  roleCode: RoleCode;
  roleName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface RoleRecord {
  id: string;
  code: RoleCode;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
}

export interface PermissionCatalogItem {
  id: string;
  key: string;
  module: string;
  description: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  severity: "INFO" | "WARN" | "CRITICAL";
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface BrandRecord {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  productCount?: number;
  createdAt: string;
}

export interface CategoryRecord {
  id: string;
  parentId: string | null;
  parentName: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
  subcategoryCount?: number;
  productCount?: number;
  createdAt: string;
}

export interface ProductRecord {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  brandId: string | null;
  brandName: string | null;
  sku: string;
  barcode: string | null;
  name: string;
  nameBn: string | null;
  description: string | null;
  unitLabel: string;
  suggestedSinglePrice: string;
  suggestedBulkPrice: string;
  minSinglePrice: string | null;
  minBulkPrice: string | null;
  currentStock: string;
  reorderLevel: string;
  isLowStock: boolean;
  isActive: boolean;
  weightedAvgCost?: string;
  latestPurchaseCost?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementRecord {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  unitLabel: string;
  movementType: string;
  qtyDelta: string;
  balanceAfter: string;
  unitCost?: string;
  referenceType: string;
  referenceId: string | null;
  notes: string | null;
  actorName: string | null;
  createdAt: string;
}

export type PaymentMethod = "CASH" | "BKASH" | "NAGAD" | "BANK" | "CARD";

export interface SupplierRecord {
  id: string;
  name: string;
  phone: string | null;
  companyName: string | null;
  address: string | null;
  notes: string | null;
  openingPayable: string;
  currentPayable: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UnpaidPurchaseSummary {
  id: string;
  purchaseNo: string;
  supplierInvoiceNo: string | null;
  challanNo: string | null;
  challanDate: string | null;
  gatepassNo: string | null;
  gatepassDate: string | null;
  purchaseDate: string;
  totalAmount: string;
  otherCostAmount?: string;
  otherCostNote?: string | null;
  paidAmount: string;
  dueAmount: string;
  paymentStatus: "PAID" | "PARTIAL" | "DUE";
}

export interface SupplierLedgerResponse {
  supplier: SupplierRecord;
  unpaidReceives: UnpaidPurchaseSummary[];
  recentPurchases: PurchaseListItem[];
  recentPayments: SupplierPaymentListItem[];
}

export interface PurchaseListItem {
  id: string;
  purchaseNo: string;
  supplierId: string;
  supplierName: string;
  supplierCompany: string | null;
  supplierInvoiceNo: string | null;
  challanNo: string | null;
  challanDate: string | null;
  gatepassNo: string | null;
  gatepassDate: string | null;
  purchaseDate: string;
  totalAmount: string;
  otherCostAmount?: string;
  otherCostNote?: string | null;
  paidAmount: string;
  dueAmount: string;
  paymentStatus: "PAID" | "PARTIAL" | "DUE";
  status: "COMPLETED" | "VOIDED";
  createdByName: string;
  createdAt: string;
  itemCount: number;
  attachmentCount: number;
}

export interface PurchaseAttachmentMeta {
  id: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
}

export interface PurchaseDetail {
  id: string;
  purchaseNo: string;
  supplierId: string;
  supplierName: string;
  supplierPhone: string | null;
  supplierCompany: string | null;
  supplierInvoiceNo: string | null;
  challanNo: string | null;
  challanDate: string | null;
  gatepassNo: string | null;
  gatepassDate: string | null;
  purchaseDate: string;
  totalAmount: string;
  otherCostAmount?: string;
  otherCostNote?: string | null;
  paidAmount: string;
  dueAmount: string;
  paymentStatus: "PAID" | "PARTIAL" | "DUE";
  status: "COMPLETED" | "VOIDED";
  notes: string | null;
  createdByName: string;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    productId: string;
    productName: string;
    productSku: string;
    unitLabel: string;
    currentStock?: string;
    qty: string;
    unitCost: string;
    lineTotal: string;
    suggestedSinglePrice?: string | null;
    suggestedBulkPrice?: string | null;
  }>;
  attachments: PurchaseAttachmentMeta[];
  payments: Array<{
    allocationId: string;
    paymentId: string;
    voucherNo: string;
    allocatedAmount: string;
    paymentMethod: PaymentMethod;
    status: "COMPLETED" | "VOIDED";
    paidAt: string;
  }>;
  returns?: Array<{
    id: string;
    returnNo: string;
    totalReturnAmount: string;
    dueReducedAmount: string;
    cashRefundAmount: string;
    reason: string;
    createdAt: string;
  }>;
}

export interface SupplierPaymentListItem {
  id: string;
  voucherNo: string;
  supplierId: string;
  supplierName: string;
  supplierCompany: string | null;
  amount: string;
  paymentMethod: PaymentMethod;
  referenceNo: string | null;
  status: "COMPLETED" | "VOIDED";
  paidByName: string;
  paidAt: string;
  receiveCount: number;
}

export interface SupplierPaymentDetail extends SupplierPaymentListItem {
  notes: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  allocations: Array<{
    id: string;
    purchaseId: string;
    purchaseNo: string;
    purchaseDate: string;
    supplierInvoiceNo: string | null;
    purchaseTotal: string;
    purchaseDueAfter: string;
    allocatedAmount: string;
  }>;
  attachments?: PurchaseAttachmentMeta[];
}

export type CustomerType = "RETAIL" | "WHOLESALE" | "BOTH";

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string | null;
  customerType: CustomerType;
  address: string | null;
  creditLimit: string | null;
  openingDue: string;
  currentDue: string;
  isWalkIn: boolean;
  isActive: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UnpaidSaleSummary {
  id: string;
  invoiceNo: string;
  defaultSaleMode: "SINGLE" | "BULK";
  totalAmount: string;
  paidAmount: string;
  dueAmount: string;
  paymentStatus: "PAID" | "PARTIAL" | "DUE";
  createdAt: string;
}

export interface CustomerSaleListItem extends UnpaidSaleSummary {
  status: "COMPLETED" | "VOIDED";
}

export interface CustomerPaymentListItem {
  id: string;
  receiptNo: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  customerType: CustomerType;
  amount: string;
  paymentMethod: PaymentMethod;
  referenceNo: string | null;
  status: "COMPLETED" | "VOIDED";
  receivedByName: string;
  paidAt: string;
  invoiceCount: number;
}

export interface CustomerLedgerResponse {
  customer: CustomerRecord;
  openInvoiceDueTotal: string;
  unallocatedDue: string;
  unpaidSales: UnpaidSaleSummary[];
  recentSales: CustomerSaleListItem[];
  recentPayments: CustomerPaymentListItem[];
}

export interface CustomerPaymentDetail extends CustomerPaymentListItem {
  notes: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  allocatedInvoiceTotal: string;
  generalCollectedAmount: string;
  allocations: Array<{
    id: string;
    saleId: string;
    invoiceNo: string;
    defaultSaleMode: "SINGLE" | "BULK";
    saleDate: string;
    saleTotal: string;
    saleDueAfter: string;
    allocatedAmount: string;
  }>;
}

export type SaleMode = "SINGLE" | "BULK";
export type SalePaymentStatus = "PAID" | "PARTIAL" | "DUE";
export type SaleStatus = "COMPLETED" | "VOIDED";

export interface SaleListItem {
  id: string;
  invoiceNo: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  defaultSaleMode: SaleMode;
  subtotalAmount: string;
  discountAmount: string;
  totalAmount: string;
  paidAmount: string;
  dueAmount: string;
  paymentStatus: SalePaymentStatus;
  status: SaleStatus;
  creditLimitOverridden: boolean;
  createdByName: string | null;
  createdAt: string;
  itemCount: number;
  totalCost?: string;
}

export interface SaleLineItem {
  id: string;
  productId: string;
  productName: string;
  productNameBn: string | null;
  productSku: string;
  unitLabel: string;
  saleMode: SaleMode;
  qty: string;
  suggestedPriceSnapshot: string;
  unitPrice: string;
  lineTotal: string;
  isBelowSuggested: boolean;
  unitCostSnapshot?: string;
  isBelowCost?: boolean;
}

export interface SalePaymentAllocation {
  allocationId: string;
  paymentId: string;
  receiptNo: string;
  allocatedAmount: string;
  paymentMethod: PaymentMethod;
  status: "COMPLETED" | "VOIDED";
  paidAt: string;
}

export interface SaleDetail {
  id: string;
  invoiceNo: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  customerAddress: string | null;
  customerType: CustomerType;
  defaultSaleMode: SaleMode;
  subtotalAmount: string;
  discountAmount: string;
  totalAmount: string;
  paidAmount: string;
  dueAmount: string;
  paymentStatus: SalePaymentStatus;
  status: SaleStatus;
  creditLimitOverridden: boolean;
  notes: string | null;
  createdByName: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  items: SaleLineItem[];
  payments: SalePaymentAllocation[];
}

export interface CreateSalePayload {
  customerId: string;
  defaultSaleMode: SaleMode;
  discountAmount?: number;
  paidAmount?: number;
  paymentMethod?: PaymentMethod;
  referenceNo?: string | null;
  overrideCreditLimit?: boolean;
  notes?: string | null;
  items: Array<{
    productId: string;
    saleMode: SaleMode;
    qty: number;
    unitPrice: number;
  }>;
}

export interface DashboardSummaryResponse {
  asOfDate: string;
  todaySingleSales: string;
  todaySingleCount: number;
  todayBulkSales: string;
  todayBulkCount: number;
  todayGrossProfit: string | null;
  totalStockValue: string | null;
  totalProducts: number;
  lowStockCount: number;
  customerBakiTotal: string;
  supplierPayableTotal: string;
  todayBakiCollected: string;
  todaySupplierPaid: string;
  lowStockProducts: Array<{
    id: string;
    name: string;
    sku: string;
    unitLabel: string;
    currentStock: string;
    reorderLevel: string;
  }>;
  recentSales: Array<{
    id: string;
    invoiceNo: string;
    customerName: string;
    defaultSaleMode: SaleMode;
    totalAmount: string;
    dueAmount: string;
    paymentStatus: SalePaymentStatus;
    createdByName: string | null;
    createdAt: string;
  }>;
  recentPurchases: Array<{
    id: string;
    purchaseNo: string;
    supplierName: string;
    purchaseDate: string;
    totalAmount: string;
    dueAmount: string;
    paymentStatus: "PAID" | "PARTIAL" | "DUE";
  }>;
  topCustomerDues: Array<{
    id: string;
    name: string;
    phone: string | null;
    customerType: CustomerType;
    currentDue: string;
  }>;
  topSupplierPayables: Array<{
    id: string;
    name: string;
    companyName: string | null;
    currentPayable: string;
  }>;
  topProducts: Array<{
    id: string;
    name: string;
    sku: string;
    unitLabel: string;
    qtySold: string;
    revenue: string;
  }>;
  salesTrend7d: Array<{
    date: string;
    singleSales: number;
    bulkSales: number;
  }>;
}

export interface ProfitVarianceReportResponse {
  summary: {
    totalRevenue: string;
    totalCostOfGoods: string;
    grossProfit: string;
    grossMarginPct: number | string;
    totalDiscount: string;
    singleRevenue: string;
    singleCount: number;
    bulkRevenue: string;
    bulkCount: number;
    belowSuggestedCount: number;
    belowCostCount: number;
  };
  variances: Array<{
    id: string;
    saleId: string;
    invoiceNo: string;
    soldAt: string;
    cashierName: string | null;
    productName: string;
    productSku: string;
    unitLabel: string;
    saleMode: SaleMode;
    qty: string;
    suggestedPrice: string;
    soldPrice: string;
    unitCost: string;
    isBelowSuggested: boolean;
    isBelowCost: boolean;
    variancePerUnit: string;
  }>;
  staffCollections: Array<{
    userId: string;
    staffName: string;
    salesCount: number;
    totalBilled: string;
    posCollected: string;
    bakiGiven: string;
    receiptCount: number;
    totalReceiptsCollected: string;
  }>;
}

export interface BusinessReportsResponse {
  totalPurchaseOtherCost: string;
  totalOperatingExpenses: string;
  productProfitRows: Array<{
    productId: string;
    productName: string;
    productSku: string;
    unitLabel: string;
    qtySold: string;
    revenue: string;
    costOfGoods: string;
    profit: string;
    marginPct: string;
  }>;
  billWiseProfitRows: Array<{
    saleId: string;
    invoiceNo: string;
    soldAt: string;
    customerName: string;
    defaultSaleMode: SaleMode;
    itemCount: number;
    discountAmount: string;
    totalAmount: string;
    costOfGoods: string;
    profit: string;
    marginPct: string;
    paidAmount: string;
    dueAmount: string;
    paymentStatus: SalePaymentStatus;
  }>;
  purchaseRows: Array<{
    purchaseId: string;
    purchaseNo: string;
    purchaseDate: string;
    supplierName: string;
    supplierInvoiceNo: string | null;
    totalAmount: string;
    otherCostAmount: string;
    otherCostNote: string | null;
    landedTotal: string;
    paidAmount: string;
    dueAmount: string;
    paymentStatus: "PAID" | "PARTIAL" | "DUE";
  }>;
  customerDueRows: Array<{
    customerId: string;
    name: string;
    phone: string | null;
    customerType: CustomerType;
    creditLimit: string | null;
    currentDue: string;
  }>;
  supplierPayableRows: Array<{
    supplierId: string;
    name: string;
    phone: string | null;
    companyName: string | null;
    currentPayable: string;
  }>;
  stockValuationRows: Array<{
    productId: string;
    name: string;
    sku: string;
    unitLabel: string;
    currentStock: string;
    reorderLevel: string;
    weightedAvgCost: string;
    stockValue: string;
    retailValue: string;
    isLowStock: boolean;
  }>;
}

export type CustomerStatementReportResponse =
  | {
      mode: "summary";
      customerSummaries: Array<{
        customerId: string;
        name: string;
        phone: string | null;
        customerType: CustomerType;
        creditLimit: string | null;
        currentDue: string;
        periodBilled: string;
        periodPaid: string;
        invoiceCount: number;
        paymentCount: number;
      }>;
    }
  | {
      mode: "detail";
      customer: {
        id: string;
        name: string;
        phone: string | null;
        address: string | null;
        customerType: CustomerType;
        creditLimit: string | null;
        currentDue: string;
      };
      summary: {
        openingDue: string;
        totalBilled: string;
        totalPaid: string;
        closingDue: string;
        currentDue: string;
        invoiceCount: number;
        paymentCount: number;
      };
      dailyRows: Array<{
        date: string;
        invoiceCount: number;
        paymentCount: number;
        billedAmount: string;
        paidAmount: string;
        netChange: string;
        closingDue: string;
        invoiceNos: string[];
        receiptNos: string[];
      }>;
      transactions: Array<{
        id: string;
        type: "SALE" | "PAYMENT";
        date: string;
        referenceNo: string;
        modeOrMethod: string;
        billedAmount: string;
        paidAmount: string;
        status: string;
        balanceAfter: string;
      }>;
    };

export type SupplierStatementReportResponse =
  | {
      mode: "summary";
      supplierSummaries: Array<{
        supplierId: string;
        name: string;
        phone: string | null;
        companyName: string | null;
        currentPayable: string;
        periodBilled: string;
        periodPaid: string;
        receiveCount: number;
        paymentCount: number;
      }>;
    }
  | {
      mode: "detail";
      supplier: {
        id: string;
        name: string;
        phone: string | null;
        companyName: string | null;
        address: string | null;
        currentPayable: string;
      };
      summary: {
        openingPayable: string;
        totalBilled: string;
        totalPaid: string;
        closingPayable: string;
        currentPayable: string;
        receiveCount: number;
        paymentCount: number;
      };
      dailyRows: Array<{
        date: string;
        receiveCount: number;
        paymentCount: number;
        billedAmount: string;
        paidAmount: string;
        netChange: string;
        closingPayable: string;
      }>;
      transactions: Array<{
        id: string;
        type: "PURCHASE" | "PAYMENT";
        date: string;
        referenceNo: string;
        modeOrMethod: string;
        billedAmount: string;
        paidAmount: string;
        status: string;
        balanceAfter: string;
      }>;
    };

export interface ExpenseRecord {
  id: string;
  expenseNo: string;
  expenseDate: string;
  category: string;
  title: string;
  amount: string;
  paymentMethod: PaymentMethod;
  referenceNo: string | null;
  notes: string | null;
  status: "COMPLETED" | "VOIDED";
  voidReason: string | null;
  voidedAt: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface GlobalSearchItem {
  id: string;
  category:
    | "Product"
    | "Customer"
    | "Supplier"
    | "Sale Invoice"
    | "Purchase"
    | "Receipt"
    | "Voucher"
    | "Expense"
    | "User";
  title: string;
  subtitle: string;
  badge?: string;
  href: string;
}

export type BillSubmissionStatus = "SUBMITTED" | "APPROVED" | "PAID" | "VOIDED";

export interface BillSubmissionListItem {
  id: string;
  submissionNo: string;
  submissionDate: string;
  title: string;
  supplierId: string | null;
  supplierName: string | null;
  totalPurchaseCost: string;
  totalOtherCost: string;
  totalLandedCost: string;
  expectedSingleSaleValue: string;
  expectedBulkSaleValue: string;
  estimatedProfit: string;
  status: BillSubmissionStatus;
  createdByName: string;
  createdAt: string;
  receiveCount: number;
  attachmentCount: number;
}

export interface BillSubmissionLinkedPurchase {
  id: string;
  purchaseNo: string;
  purchaseDate: string;
  supplierId: string;
  supplierName: string;
  supplierInvoiceNo: string | null;
  challanNo: string | null;
  challanDate: string | null;
  gatepassNo: string | null;
  gatepassDate: string | null;
  totalAmount: string;
  otherCostAmount: string;
  paidAmount: string;
  dueAmount: string;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
}

export interface BillSubmissionItem {
  id: string;
  purchaseId: string;
  purchaseNo: string;
  purchaseDate: string;
  supplierName: string;
  supplierInvoiceNo: string | null;
  challanNo: string | null;
  challanDate: string | null;
  gatepassNo: string | null;
  gatepassDate: string | null;
  productId: string;
  productName: string;
  productSku: string;
  unitLabel: string;
  qty: string;
  unitCost: string;
  lineTotal: string;
  singleSalePrice: string;
  bulkSalePrice: string;
  expectedSingleTotal: string;
  expectedBulkTotal: string;
  estimatedProfit: string;
}

export interface BillSubmissionAttachment {
  id: string;
  purchaseId: string;
  purchaseNo: string;
  purchaseDate: string;
  supplierName: string;
  supplierInvoiceNo: string | null;
  challanNo: string | null;
  challanDate: string | null;
  gatepassNo: string | null;
  gatepassDate: string | null;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
}

export interface BillSubmissionDetail {
  id: string;
  submissionNo: string;
  submissionDate: string;
  title: string;
  supplierId: string | null;
  supplierName: string | null;
  supplierCompany: string | null;
  supplierPhone: string | null;
  totalPurchaseCost: string;
  totalOtherCost: string;
  totalLandedCost: string;
  expectedSingleSaleValue: string;
  expectedBulkSaleValue: string;
  estimatedProfit: string;
  notes: string | null;
  status: BillSubmissionStatus;
  voidReason: string | null;
  voidedAt: string | null;
  createdByName: string;
  createdAt: string;
  purchases: BillSubmissionLinkedPurchase[];
  items: BillSubmissionItem[];
  attachments: BillSubmissionAttachment[];
}

export interface PayableProfitReceive {
  id: string;
  purchaseNo: string;
  purchaseDate: string;
  supplierId: string;
  supplierName: string;
  supplierCompany: string | null;
  supplierInvoiceNo: string | null;
  challanNo: string | null;
  challanDate: string | null;
  gatepassNo: string | null;
  gatepassDate: string | null;
  totalAmount: string;
  otherCostAmount: string;
  itemCount: number;
  landedCost: string;
  expectedSaleValue: string;
  totalProfit: string;
  paidProfit: string;
  remainingProfit: string;
}

export interface ProfitPaymentListItem {
  id: string;
  voucherNo: string;
  paymentDate: string;
  supplierId: string | null;
  supplierName: string | null;
  amount: string;
  paymentMethod: PaymentMethod;
  referenceNo: string | null;
  status: "COMPLETED" | "VOIDED";
  paidByName: string;
  createdAt: string;
  allocationCount: number;
  attachmentCount: number;
}

export interface ProfitPaymentDetail {
  id: string;
  voucherNo: string;
  paymentDate: string;
  supplierId: string | null;
  supplierName: string | null;
  supplierCompany: string | null;
  amount: string;
  paymentMethod: PaymentMethod;
  referenceNo: string | null;
  notes: string | null;
  status: "COMPLETED" | "VOIDED";
  voidReason: string | null;
  voidedAt: string | null;
  paidByName: string;
  createdAt: string;
  allocations: Array<{
    id: string;
    purchaseId: string;
    purchaseNo: string;
    purchaseDate: string;
    challanNo: string | null;
    challanDate: string | null;
    supplierName: string;
    allocatedAmount: string;
  }>;
  attachments: PurchaseAttachmentMeta[];
}

export interface LandedCostPaymentReportResponse {
  summary: {
    receiveCount: number;
    totalPurchaseCost: string;
    totalOtherCost: string;
    totalLandedCost: string;
    totalPaid: string;
    totalDue: string;
  };
  rows: Array<{
    id: string;
    purchaseNo: string;
    purchaseDate: string;
    supplierId: string;
    supplierName: string;
    challanNo: string | null;
    challanDate: string | null;
    supplierInvoiceNo: string | null;
    purchaseAmount: string;
    otherCostAmount: string;
    landedCost: string;
    paidAmount: string;
    dueAmount: string;
    paymentStatus: "PAID" | "PARTIAL" | "UNPAID";
  }>;
}

export interface ProfitPaymentsReportResponse {
  summary: {
    voucherCount: number;
    totalProfitPaid: string;
    cashTotal: string;
    bkashTotal: string;
    nagadTotal: string;
    bankTotal: string;
    cardTotal: string;
  };
  rows: Array<{
    id: string;
    voucherNo: string;
    paymentDate: string;
    supplierId: string | null;
    supplierName: string | null;
    paymentMethod: PaymentMethod;
    referenceNo: string | null;
    amount: string;
    notes: string | null;
    paidByName: string;
    challanCount: number;
    attachmentCount: number;
  }>;
}
