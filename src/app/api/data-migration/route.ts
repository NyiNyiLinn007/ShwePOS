import { NextRequest, NextResponse } from 'next/server';
import { DataMigrationError } from '@/lib/dataMigration';
import {
  handleApiError,
  requireCapability,
  requirePermission,
  validateCsrf,
} from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { consumeRateLimit } from '@/lib/rateLimit';
import {
  generateMigrationExport,
  MAX_MIGRATION_FILE_SIZE,
  processMigrationImport,
} from '@/services/dataMigrationService';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    await requirePermission('settings', 'view');
    const operator = await requireCapability('exportData');
    assertPlanFeature(operator.store.planFeatures, 'dataMigration');

    const limit = await consumeRateLimit(`data-migration:download:${operator.id}`, {
      limit: 20,
      windowMs: 60 * 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many migration downloads. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const mode = request.nextUrl.searchParams.get('mode') || 'template';
    if (mode !== 'template' && mode !== 'export') {
      return NextResponse.json({ error: 'Invalid download mode' }, { status: 400 });
    }

    const { buffer, filename } = await generateMigrationExport(mode, operator);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return handleApiError(error, 'Failed to create Excel workbook');
  }
}

export async function POST(request: NextRequest) {
  try {
    await validateCsrf(request);
    await requirePermission('settings', 'edit');
    const operator = await requireCapability('exportData');
    await requireCapability('viewCostAndProfit');
    assertPlanFeature(operator.store.planFeatures, 'dataMigration');

    const limit = await consumeRateLimit(`data-migration:import:${operator.id}`, {
      limit: 3,
      windowMs: 60 * 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many migration imports. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || typeof file !== 'object' || !('arrayBuffer' in file)) {
      return NextResponse.json({ error: 'Please choose an Excel file to import' }, { status: 400 });
    }

    const upload = file as { arrayBuffer: () => Promise<ArrayBuffer>; size?: number; name?: string };
    if ((upload.size ?? 0) > MAX_MIGRATION_FILE_SIZE) {
      return NextResponse.json({ error: 'Excel file must be 15 MB or smaller' }, { status: 400 });
    }
    if (!(upload.name || '').toLowerCase().endsWith('.xlsx')) {
      return NextResponse.json({ error: 'Only .xlsx files are supported' }, { status: 400 });
    }

    const buffer = Buffer.from(await upload.arrayBuffer());
    const result = await processMigrationImport(buffer, upload.name || 'upload.xlsx', operator);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error instanceof DataMigrationError) {
      return NextResponse.json({ error: error.message, details: error.details }, { status: error.status });
    }
    return handleApiError(error, 'Failed to import Excel data');
  }
}
