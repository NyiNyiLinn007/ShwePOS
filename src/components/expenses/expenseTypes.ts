import { getMyanmarDateKey } from '@/lib/utils';
import { EXPENSE_CATEGORIES as SHARED_EXPENSE_CATEGORIES } from '@/lib/constants';

export interface UserRef {
  id: string;
  name: string;
}

export interface Expense {
  id: string;
  category: string;
  amount: number;
  description: string | null;
  userId: string;
  date: string | Date;
  createdAt: string | Date;
  user: UserRef;
}

export interface CategoryTotal {
  category: string;
  amount: number;
}

export interface ExpenseSummary {
  totalAmount: number;
  categoryTotals: CategoryTotal[];
  count: number;
}

export interface ExpenseFormData {
  category: string;
  amount: string;
  description: string;
  date: string;
  useCashDrawer: boolean;
}

export interface MonthlyExpensePoint {
  month: string;
  amount: number;
}

export const ITEMS_PER_PAGE = 10;

export const EXPENSE_CATEGORIES = SHARED_EXPENSE_CATEGORIES.map((cat) => ({
  value: cat.value,
}));

export const expenseCategoryTranslationKeys: Record<string, string> = {
  Rent: 'expenseRent',
  Utilities: 'expenseUtilities',
  Salary: 'expenseSalary',
  Supplies: 'expenseSupplies',
  Maintenance: 'expenseMaintenance',
  Transport: 'expenseTransport',
  Marketing: 'expenseMarketing',
  Food: 'expenseFood',
  Insurance: 'expenseInsurance',
  Tax: 'expenseTax',
  Other: 'expenseOther',
};

export const CATEGORY_COLORS: Record<string, string> = {
  Rent: '#D4A843',
  Utilities: '#3B82F6',
  Supplies: '#22C55E',
  Transport: '#F97316',
  Salary: '#A855F7',
  Marketing: '#EC4899',
  Maintenance: '#06B6D4',
  Food: '#F59E0B',
  Insurance: '#6366F1',
  Tax: '#DC2626',
  Other: '#64748B',
};

export const createEmptyForm = (): ExpenseFormData => ({
  category: 'Supplies',
  amount: '',
  description: '',
  date: getMyanmarDateKey(),
  useCashDrawer: false,
});

export function computeExpenseSummary(expenseList: Expense[]): ExpenseSummary {
  const categoryTotals: Record<string, number> = {};
  let totalAmount = 0;
  for (const exp of expenseList) {
    const amt = Number(exp.amount) || 0;
    categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + amt;
    totalAmount += amt;
  }
  const round2 = (v: number) => Math.round(v * 100) / 100;
  return {
    totalAmount: round2(totalAmount),
    categoryTotals: Object.entries(categoryTotals).map(([category, amount]) => ({
      category,
      amount: round2(amount),
    })),
    count: expenseList.length,
  };
}
