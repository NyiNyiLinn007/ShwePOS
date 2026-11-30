import prisma from '@/lib/prisma';
import { SettingsClient } from '@/components/settings/SettingsClient';
import { requirePagePermission } from '@/lib/pageAuth';
import {
  deriveLegacyRole,
  hasCapability,
  hasModulePermission,
  normalizeRolePermissions,
} from '@/lib/permissions';
import { serializePrismaData } from '@/lib/number';

export default async function SettingsPage() {
  const session = await requirePagePermission('settings', 'view');
  const storeId = session.user.storeId;
  const canViewUsers = hasModulePermission(
    session.user.store.permissions,
    'users',
    'view',
    session.user.store.isOwner
  );
  const canEditSettings = hasModulePermission(
    session.user.store.permissions,
    'settings',
    'edit',
    session.user.store.isOwner
  );
  const canExportData = hasCapability(
    session.user.store.permissions,
    'exportData',
    session.user.store.isOwner
  );
  const canViewCost = hasCapability(
    session.user.store.permissions,
    'viewCostAndProfit',
    session.user.store.isOwner
  );

  let settings = await prisma.settings.findUnique({
    where: { storeId },
  });

  if (!settings) {
    settings = await prisma.settings.create({
      data: {
        storeId,
        businessName: session.user.store.name || 'ShwePOS',
        businessNameMm: session.user.store.name || 'ရွှေPOS',
        taxRate: 0,
        currencySymbol: 'K',
      },
    });
  }

  const members = canViewUsers
    ? await prisma.storeMember.findMany({
        where: { storeId },
        select: {
          isActive: true,
          isOwner: true,
          joinedAt: true,
          updatedAt: true,
          storeRole: {
            select: { id: true, name: true, systemKey: true, permissions: true },
          },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              isActive: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
        orderBy: [{ isOwner: 'desc' }, { joinedAt: 'desc' }],
      })
    : [];

  const users = members.map((m) => ({
    id: m.user.id,
    name: m.user.name,
    email: m.user.email,
    role: deriveLegacyRole(
      m.storeRole.systemKey,
      m.isOwner,
      normalizeRolePermissions(m.storeRole.permissions)
    ),
    storeRoleId: m.storeRole.id,
    storeRoleName: m.storeRole.name,
    phone: m.user.phone,
    isActive: m.isActive && m.user.isActive,
    createdAt: m.joinedAt,
    updatedAt: m.updatedAt,
  }));

  return (
    <SettingsClient
      initialSettings={serializePrismaData(settings)}
      initialUsers={users}
      canViewUsers={canViewUsers}
      canEditSettings={canEditSettings}
      canExportData={canExportData && canViewCost}
      canUseLoyalty={session.user.store.planFeatures.loyaltyPoints}
      canUseDataMigration={session.user.store.planFeatures.dataMigration}
      canManageBilling={session.user.store.isOwner}
      currentPlanCode={session.user.store.effectivePlanCode}
    />
  );
}
