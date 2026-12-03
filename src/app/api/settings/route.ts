import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { updateSettingsSchema } from '@/lib/validations';
import {
  getStoreSettings,
  updateStoreSettings,
} from '@/services/storeManagementService';

export async function GET() {
  try {
    const user = await requirePermission('settings', 'view');
    const settings = await getStoreSettings(user);
    return NextResponse.json(settings);
  } catch (error) {
    return handleApiError(error, 'Failed to fetch settings');
  }
}

export async function PUT(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('settings', 'edit');
    const parsed = updateSettingsSchema.parse(await request.json());
    const settings = await updateStoreSettings(parsed, user);
    return NextResponse.json(settings);
  } catch (error) {
    return handleApiError(error, 'Failed to update settings');
  }
}
