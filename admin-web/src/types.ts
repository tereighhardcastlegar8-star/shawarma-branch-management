export interface Branch {
  id: string;
  name: string;
  username: string;
  isActive: boolean;
  createdAt: string;
}

export interface BranchMenuItem {
  id: string;
  branchId: string;
  nameRu: string;
  nameAr: string;
  nameEn: string;
  price: number;
  category?: 'LAVASH' | 'PITA' | 'PLATE' | 'DRINKS' | 'ADDONS' | 'OTHER';
  isActive: boolean;
  sortOrder: number;
}

export interface ShiftSaleItem {
  id: string;
  menuItemId: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  menuItem: BranchMenuItem;
}

export interface Product {
  id: string;
  categoryId: string;
  nameAr: string;
  nameRu: string;
  nameEn: string;
  defaultQty: number;
  unitAr: string;
  unitRu: string;
  unitEn: string;
  icon: string;
  isActive: boolean;
}

export interface Category {
  id: string;
  slug: string;
  nameAr: string;
  nameRu: string;
  nameEn: string;
  icon: string;
  products: Product[];
}

export interface SupplyOrderItem {
  id: string;
  productId: string;
  quantity: number;
  note?: string | null;
  product: Product;
}

export interface SupplyOrder {
  id: string;
  branchId: string;
  status: 'NEW' | 'PREPARING' | 'DELIVERED';
  note?: string | null;
  createdAt: string;
  branch: { id: string; name: string; username: string };
  items: SupplyOrderItem[];
}

export interface DailyCashflow {
  id: string;
  branchId: string;
  businessDate: string;
  shiftNumber: number;
  cardAmount: number;
  cashAmount: number;
  cashBeforeShift: number;
  cashAfterShift: number;
  cashDelta: number;
  yandexGross: number;
  yandexNet: number;
  salesTotal: number;
  refundAmount: number;
  expensesAmount: number;
  expenseReason?: string | null;
  totalRevenue: number;
  netAmount: number;
  reopenApproved: boolean;
  branch: { id: string; name: string; username?: string };
  saleItems?: ShiftSaleItem[];
}
