'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/contexts/ToastContext';
import type { StocktakeSessionDTO } from '@/types';
import type { StocktakeCategoryOption } from '@/components/stocktake/StocktakeItemsTable';
import { StocktakeWorkspace } from '@/components/stocktake/StocktakeWorkspace';
import { StocktakeSessionsTable } from '@/components/stocktake/StocktakeSessionsTable';
import {
  StocktakeCreateModal,
  StocktakeCancelModal,
} from '@/components/stocktake/StocktakeModals';

interface StocktakeClientProps {
  initialSessions: StocktakeSessionDTO[];
  categories: StocktakeCategoryOption[];
  canEdit?: boolean;
  canDelete?: boolean;
  canViewCost?: boolean;
}

export function StocktakeClient({
  initialSessions,
  categories,
  canEdit = true,
  canDelete = true,
  canViewCost = true,
}: StocktakeClientProps) {
  const router = useRouter();
  const { t } = useI18n();
  const { addToast } = useToast();

  const [sessions, setSessions] = useState<StocktakeSessionDTO[]>(initialSessions);
  useEffect(() => {
    setSessions(initialSessions);
  }, [initialSessions]);

  const [activeSession, setActiveSession] = useState<StocktakeSessionDTO | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [creating, setCreating] = useState(false);
  const [cancelConfirmTarget, setCancelConfirmTarget] = useState<StocktakeSessionDTO | null>(null);

  async function openSession(id: string) {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/stocktake/${id}`);
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to load stocktake', 'စာရင်းဖွင့်မရပါ'), 'error');
        return;
      }
      setActiveSession(data);
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleCreateSession() {
    setCreating(true);
    try {
      const res = await fetch('/api/stocktake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: newCategoryId || null,
          notes: newNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to start stocktake', 'စတင်မရပါ'), 'error');
        return;
      }
      setSessions((prev) => [data, ...prev]);
      setActiveSession(data);
      setShowCreateModal(false);
      setNewCategoryId('');
      setNewNotes('');
      router.refresh();
      addToast(t('Stocktake session started', 'ကုန်လက်ကျန်စစ်ဆေးမှု စတင်ပြီးပါပြီ'), 'success');
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleCancelSession(id: string) {
    try {
      const res = await fetch(`/api/stocktake/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        addToast(data.error || t('Failed to cancel stocktake', 'ပယ်ဖျက်မရပါ'), 'error');
        return;
      }
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'CANCELLED' } : s)));
      if (activeSession?.id === id) setActiveSession(data);
      setCancelConfirmTarget(null);
      router.refresh();
      addToast(t('Stocktake cancelled', 'ပယ်ဖျက်ပြီးပါပြီ'), 'info');
    } catch {
      addToast(t('Network error', 'ကွန်ရက်ချို့ယွင်းချက်'), 'error');
    }
  }

  function handleSessionUpdated(updated: StocktakeSessionDTO) {
    setActiveSession(updated);
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
  }

  if (activeSession) {
    return (
      <StocktakeWorkspace
        key={activeSession.id}
        session={activeSession}
        canEdit={canEdit}
        canViewCost={canViewCost}
        onBack={() => setActiveSession(null)}
        onSessionUpdated={handleSessionUpdated}
      />
    );
  }

  return (
    <>
      <StocktakeSessionsTable
        sessions={sessions}
        canEdit={canEdit}
        canDelete={canDelete}
        canViewCost={canViewCost}
        loadingDetail={loadingDetail}
        onOpenCreateModal={() => setShowCreateModal(true)}
        onOpenSession={openSession}
        onRequestCancel={setCancelConfirmTarget}
      />

      <StocktakeCreateModal
        isOpen={showCreateModal}
        categories={categories}
        categoryId={newCategoryId}
        notes={newNotes}
        creating={creating}
        onCategoryChange={setNewCategoryId}
        onNotesChange={setNewNotes}
        onClose={() => setShowCreateModal(false)}
        onCreate={handleCreateSession}
      />

      <StocktakeCancelModal
        target={cancelConfirmTarget}
        onClose={() => setCancelConfirmTarget(null)}
        onConfirm={handleCancelSession}
      />
    </>
  );
}
