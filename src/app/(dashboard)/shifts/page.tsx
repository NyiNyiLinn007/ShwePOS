import { requirePagePermission } from '@/lib/pageAuth';
import {
  canOverrideOtherShifts,
  canViewAllStoreShifts,
  hasModulePermission,
} from '@/lib/permissions';
import ShiftClient from '@/components/shifts/ShiftClient';

export const metadata = {
  title: 'Cashier Shifts - ShwePOS',
};

export default async function ShiftsPage() {
  const session = await requirePagePermission('shifts', 'view');
  const canEditShifts = hasModulePermission(
    session.user.store.permissions,
    'shifts',
    'edit',
    session.user.store.isOwner
  );
  const canOverrideShifts =
    canEditShifts &&
    canOverrideOtherShifts(
      session.user.store.permissions,
      session.user.store.isOwner,
      session.user.store.roleSystemKey
    );
  const canViewAllShifts = canViewAllStoreShifts(
    session.user.store.permissions,
    session.user.store.isOwner,
    session.user.store.roleSystemKey
  );

  return (
    <ShiftClient
      userRole={session.user.role}
      userName={session.user.name ?? 'User'}
      currentUserId={session.user.id}
      canEditShifts={canEditShifts}
      canOverrideShifts={canOverrideShifts}
      canViewAllShifts={canViewAllShifts}
    />
  );
}
