import prisma from '@/lib/prisma';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasCapability } from '@/lib/permissions';
import { listAuditLogs } from '@/services/auditService';
import { AuditLogsClient } from '@/components/audit/AuditLogsClient';
import { PlanUpgradeGate } from '@/components/plan/PlanUpgradeGate';

export const metadata = {
  title: 'Security Audit Logs - ShwePOS',
};

export default async function AuditLogsPage() {
  const session = await requirePagePermission('auditLogs', 'view');
  const storeId = session.user.storeId;

  if (!session.user.store.planFeatures.auditLogs) {
    const existingCount = await prisma.auditLog.count({ where: { storeId } });
    return (
      <PlanUpgradeGate
        feature="auditLogs"
        currentPlanCode={session.user.store.effectivePlanCode}
        canManageBilling={session.user.store.isOwner}
        existingRecordCount={existingCount}
        existingRecordLabelEn="audit log entries"
        existingRecordLabelMm="စစ်ဆေးရေးမှတ်တမ်း"
      />
    );
  }

  const [initialData, members] = await Promise.all([
    listAuditLogs({ storeId, page: 1, limit: 50 }),
    prisma.storeMember.findMany({
      where: { storeId },
      select: {
        user: { select: { id: true, name: true, role: true } },
        storeRole: { select: { name: true } },
      },
      orderBy: { user: { name: 'asc' } },
    }),
  ]);

  const users = members.map((m) => ({
    id: m.user.id,
    name: m.user.name,
    role: m.storeRole.name || m.user.role,
  }));

  const canExportData = hasCapability(
    session.user.store.permissions,
    'exportData',
    session.user.store.isOwner
  );

  return (
    <AuditLogsClient
      initialLogs={initialData.logs as Parameters<typeof AuditLogsClient>[0]['initialLogs']}
      initialPagination={initialData.pagination}
      users={users}
      canExportData={canExportData}
    />
  );
}
