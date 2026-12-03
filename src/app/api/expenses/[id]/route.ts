import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { updateExpenseSchema } from '@/lib/validations';
import {
  deleteExpense,
  getExpenseById,
  updateExpense,
} from '@/services/expenseService';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission('expenses', 'view');
    const { id } = await params;
    const expense = await getExpenseById(id, user);
    return NextResponse.json(expense);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch expense');
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('expenses', 'edit');
    const { id } = await params;

    const parsed = updateExpenseSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const expense = await updateExpense(id, parsed.data, user);
    return NextResponse.json(expense);
  } catch (error) {
    return handleApiError(error, 'Failed to update expense');
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('expenses', 'delete');
    const { id } = await params;
    const result = await deleteExpense(id, user);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, 'Failed to delete expense');
  }
}
