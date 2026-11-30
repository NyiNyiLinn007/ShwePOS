import prisma from '@/lib/prisma';
import { ExpensesClient } from '@/components/expenses/ExpensesClient';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasModulePermission } from '@/lib/permissions';
import { roundMoney, toNumber } from '@/lib/number';

export default async function ExpensesPage() {
  const session = await requirePagePermission('expenses', 'view');
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'expenses',
    'edit',
    session.user.store.isOwner
  );
  const canDelete = hasModulePermission(
    session.user.store.permissions,
    'expenses',
    'delete',
    session.user.store.isOwner
  );

  const expenses = await prisma.expense.findMany({
    where: { storeId: session.user.storeId },
    include: {
      user: { select: { id: true, name: true } },
    },
    orderBy: { date: 'desc' },
  });

  const categoryTotals: Record<string, number> = {};
  let totalAmount = 0;
  const serializedExpenses = expenses.map((expense) => {
    const amount = toNumber(expense.amount);
    categoryTotals[expense.category] = (categoryTotals[expense.category] || 0) + amount;
    totalAmount += amount;
    return {
      ...expense,
      amount,
    };
  });

  return (
    <ExpensesClient
      initialExpenses={serializedExpenses}
      initialSummary={{
        totalAmount: roundMoney(totalAmount),
        categoryTotals: Object.entries(categoryTotals).map(([category, amount]) => ({
          category,
          amount: roundMoney(amount),
        })),
        count: expenses.length,
      }}
      canEdit={canEdit}
      canDelete={canDelete}
    />
  );
}
