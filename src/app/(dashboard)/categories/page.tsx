import prisma from '@/lib/prisma';
import { CategoriesClient } from '@/components/categories/CategoriesClient';
import { requirePagePermission } from '@/lib/pageAuth';

export default async function CategoriesPage() {
  const session = await requirePagePermission('categories', 'view');

  const categories = await prisma.category.findMany({
    where: { storeId: session.user.storeId },
    include: {
      _count: {
        select: { products: true },
      },
    },
    orderBy: { name: 'asc' },
  });

  return <CategoriesClient initialCategories={categories} userRole={session.user.role} />;
}
