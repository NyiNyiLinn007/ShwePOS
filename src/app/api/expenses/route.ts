import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { createExpenseSchema } from '@/lib/validations';
import { createExpense, listExpenses } from '@/services/expenseService';

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission('expenses', 'view');
    const { searchParams } = new URL(request.url);
    const result = await listExpenses(user, {
      category: searchParams.get('category'),
      startDate: searchParams.get('startDate'),
      endDate: searchParams.get('endDate'),
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch expenses');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('expenses', 'edit');
    const parsed = createExpenseSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const expense = await createExpense(parsed.data, user);
    return NextResponse.json(expense, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'Failed to create expense');
  }
}
