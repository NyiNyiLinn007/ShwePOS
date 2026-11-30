import prisma from '@/lib/prisma';
import { CategoriesClient } from '@/components/categories/CategoriesClient';
import { requirePagePermission } from '@/lib/pageAuth';
import { hasModulePermission } from '@/lib/permissions';

export default async function CategoriesPage() {
  const session = await requirePagePermission('categories', 'view');
  const canEdit = hasModulePermission(
    session.user.store.permissions,
    'categories',
    'edit',
    session.user.store.isOwner
  );
  const canDelete = hasModulePermission(
    session.user.store.permissions,
    'categories',
    'delete',
    session.user.store.isOwner
  );

  const categories = await prisma.category.findMany({
    where: { storeId: session.user.storeId },
    include: {
      _count: {
        select: { products: true },
      },
    },
    orderBy: { name: 'asc' },
  });

  return (
    <CategoriesClient
      initialCategories={categories}
      userRole={session.user.role}
      canEdit={canEdit}
      canDelete={canDelete}
    />
  );
}
