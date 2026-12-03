import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requirePermission, handleApiError, validateCsrf } from '@/lib/apiAuth';
import { assertPlanFeature } from '@/lib/plans';
import { updateSettingsSchema } from '@/lib/validations';
import { serializePrismaData } from '@/lib/number';
import { logAudit } from '@/services/auditService';

export async function GET() {
  try {
    const user = await requirePermission('settings', 'view');

    const existing = await prisma.settings.findUnique({
      where: { storeId: user.storeId },
    });

    const settings =
      existing ??
      (await prisma.settings.upsert({
        where: { storeId: user.storeId },
        update: {},
        create: {
          storeId: user.storeId,
          businessName: user.store.name || 'ShwePOS',
          businessNameMm: user.store.name || 'ရွှေPOS',
          taxRate: 0,
          currencySymbol: 'K',
        },
      }));

    return NextResponse.json(serializePrismaData(settings));
  } catch (error) {
    return handleApiError(error, 'Failed to fetch settings');
  }
}

export async function PUT(request: NextRequest) {
  try {
    await validateCsrf(request);
    const user = await requirePermission('settings', 'edit');

    const body = await request.json();
    const parsed = updateSettingsSchema.parse(body);
    const {
      businessName,
      businessNameMm,
      address,
      phone,
      email,
      taxRate,
      currencySymbol,
      logo,
      receiptFooter,
      loyaltyEnabled,
      loyaltyEarnRate,
      loyaltyRedeemRate,
      mobileBankingQrUrl,
      mobileBankingName,
    } = parsed;

    if (
      loyaltyEnabled !== undefined ||
      loyaltyEarnRate !== undefined ||
      loyaltyRedeemRate !== undefined
    ) {
      assertPlanFeature(user.store.planFeatures, 'loyaltyPoints');
    }

    const settings = await prisma.$transaction(async (tx) => {
      const saved = await tx.settings.upsert({
        where: { storeId: user.storeId },
        update: {
          ...(businessName !== undefined && { businessName }),
          ...(businessNameMm !== undefined && { businessNameMm: businessNameMm || null }),
          ...(address !== undefined && { address: address || null }),
          ...(phone !== undefined && { phone: phone || null }),
          ...(email !== undefined && { email: email || null }),
          ...(taxRate !== undefined && { taxRate: Number(taxRate) }),
          ...(currencySymbol !== undefined && { currencySymbol }),
          ...(logo !== undefined && { logo: logo || null }),
          ...(receiptFooter !== undefined && { receiptFooter: receiptFooter || null }),
          ...(loyaltyEnabled !== undefined && { loyaltyEnabled }),
          ...(loyaltyEarnRate !== undefined && { loyaltyEarnRate }),
          ...(loyaltyRedeemRate !== undefined && { loyaltyRedeemRate }),
          ...(mobileBankingQrUrl !== undefined && { mobileBankingQrUrl: mobileBankingQrUrl || null }),
          ...(mobileBankingName !== undefined && { mobileBankingName: mobileBankingName || null }),
        },
        create: {
          storeId: user.storeId,
          businessName: businessName || user.store.name || 'ShwePOS',
          businessNameMm: businessNameMm || 'ရွှေPOS',
          address: address || null,
          phone: phone || null,
          email: email || null,
          taxRate: taxRate !== undefined ? Number(taxRate) : 0,
          currencySymbol: currencySymbol || 'K',
          logo: logo || null,
          receiptFooter: receiptFooter || null,
          loyaltyEnabled: loyaltyEnabled ?? true,
          loyaltyEarnRate: loyaltyEarnRate ?? 1000,
          loyaltyRedeemRate: loyaltyRedeemRate ?? 10,
          mobileBankingQrUrl: mobileBankingQrUrl || null,
          mobileBankingName: mobileBankingName || 'KBZPay / WavePay',
        },
      });

      const storeSyncData: { name?: string; phone?: string | null; address?: string | null } = {};
      if (businessName !== undefined && businessName.trim()) {
        storeSyncData.name = businessName.trim();
      }
      if (phone !== undefined) {
        storeSyncData.phone = phone || null;
      }
      if (address !== undefined) {
        storeSyncData.address = address || null;
      }
      if (Object.keys(storeSyncData).length > 0) {
        await tx.store.update({
          where: { id: user.storeId },
          data: storeSyncData,
        });
      }

      await logAudit(
        {
          storeId: user.storeId,
          userId: user.id,
          action: 'SETTINGS_UPDATED',
          entityType: 'SETTINGS',
          entityId: saved.id,
          summary: `Updated store settings (${Object.keys(parsed).join(', ')})`,
          metadata: { updatedFields: Object.keys(parsed) },
        },
        tx
      );

      return saved;
    });

    return NextResponse.json(serializePrismaData(settings));
  } catch (error) {
    return handleApiError(error, 'Failed to update settings');
  }
}
