import { redirect } from 'next/navigation';
import { requirePageAuth } from '@/lib/pageAuth';
import prisma from '@/lib/prisma';
import { listStoreFeedbacks } from '@/services/feedbackService';
import { FeedbackClient } from '@/components/feedback/FeedbackClient';

export const dynamic = 'force-dynamic';

export default async function FeedbackPage() {
  const session = await requirePageAuth();
  if (!session.user.store.isOwner && !session.user.isPlatformAdmin) {
    redirect('/');
  }
  if (!session.user.storeId) {
    redirect('/admin');
  }

  const [initialItems, userRecord] = await Promise.all([
    listStoreFeedbacks(session.user),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { phone: true },
    }),
  ]);

  return (
    <FeedbackClient
      initialItems={initialItems}
      storeName={session.user.store.name}
      defaultPhone={userRecord?.phone ?? null}
    />
  );
}
