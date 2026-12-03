'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal';
import {
  UserManagementSection,
  UserRecord,
} from '@/components/settings/UserManagementSection';
import { DataMigrationSection } from '@/components/settings/DataMigrationSection';
import { BusinessProfileSection } from '@/components/settings/BusinessProfileSection';
import { TaxAndLoyaltySection } from '@/components/settings/TaxAndLoyaltySection';
import { MobileBankingQrSection } from '@/components/settings/MobileBankingQrSection';
import { ReceiptSettingsSection } from '@/components/settings/ReceiptSettingsSection';
import {
  AppearanceSettingsSection,
  AboutSettingsSection,
} from '@/components/settings/AppearanceAndAboutSections';

interface SettingsData {
  id: string;
  businessName: string;
  businessNameMm: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxRate: number;
  currencySymbol: string;
  logo: string | null;
  receiptFooter: string | null;
  loyaltyEnabled?: boolean;
  loyaltyEarnRate?: number;
  loyaltyRedeemRate?: number;
  mobileBankingQrUrl?: string | null;
  mobileBankingName?: string | null;
}

interface SettingsClientProps {
  initialSettings: SettingsData;
  initialUsers: UserRecord[];
  canViewUsers?: boolean;
  canEditSettings?: boolean;
  canExportData?: boolean;
  canUseLoyalty?: boolean;
  canUseDataMigration?: boolean;
  canManageBilling?: boolean;
  currentPlanCode?: string;
}

export function SettingsClient({
  initialSettings,
  initialUsers,
  canViewUsers = true,
  canEditSettings = true,
  canExportData = true,
  canUseLoyalty = true,
  canUseDataMigration = true,
  canManageBilling = true,
  currentPlanCode = 'PRO',
}: SettingsClientProps) {
  const { t } = useI18n();

  const [businessName, setBusinessName] = useState(initialSettings.businessName);
  const [businessNameMm, setBusinessNameMm] = useState(initialSettings.businessNameMm || '');
  const [address, setAddress] = useState(initialSettings.address || '');
  const [phone, setPhone] = useState(initialSettings.phone || '');
  const [currencySymbol, setCurrencySymbol] = useState(initialSettings.currencySymbol);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);
  const [users, setUsers] = useState<UserRecord[]>(initialUsers);

  return (
    <>
      <div className="page-header">
        <div className="page-title-group">
          <h1 className="page-title">{t('Settings', 'ဆက်တင်များ')}</h1>
          <p className="page-subtitle mm-text">
            {t('Manage your business settings', 'လုပ်ငန်းဆက်တင်များစီမံပါ')}
          </p>
        </div>
      </div>

      <div className="page-body">
        <fieldset
          disabled={!canEditSettings}
          style={{ border: 'none', padding: 0, margin: 0, minInlineSize: 0 }}
        >
          <BusinessProfileSection
            businessName={businessName}
            businessNameMm={businessNameMm}
            address={address}
            phone={phone}
            initialEmail={initialSettings.email || ''}
            initialLogo={initialSettings.logo || ''}
            canEditSettings={canEditSettings}
            onBusinessNameChange={setBusinessName}
            onBusinessNameMmChange={setBusinessNameMm}
            onAddressChange={setAddress}
            onPhoneChange={setPhone}
            onPreviewImage={setPreviewImage}
          />

          <TaxAndLoyaltySection
            initialTaxRate={initialSettings.taxRate}
            currencySymbol={currencySymbol}
            onCurrencySymbolChange={setCurrencySymbol}
            initialLoyaltyEnabled={initialSettings.loyaltyEnabled ?? true}
            initialLoyaltyEarnRate={initialSettings.loyaltyEarnRate ?? 1000}
            initialLoyaltyRedeemRate={initialSettings.loyaltyRedeemRate ?? 10}
            canUseLoyalty={canUseLoyalty}
            canEditSettings={canEditSettings}
          />

          <MobileBankingQrSection
            initialMobileBankingName={initialSettings.mobileBankingName || 'KBZPay / WavePay'}
            initialMobileBankingQrUrl={initialSettings.mobileBankingQrUrl || ''}
            canEditSettings={canEditSettings}
            onPreviewImage={setPreviewImage}
          />

          <ReceiptSettingsSection
            initialReceiptFooter={initialSettings.receiptFooter || ''}
            businessName={businessName}
            businessNameMm={businessNameMm}
            address={address}
            phone={phone}
            currencySymbol={currencySymbol}
            canEditSettings={canEditSettings}
          />
        </fieldset>

        <AppearanceSettingsSection />

        {canViewUsers && <UserManagementSection users={users} setUsers={setUsers} />}

        <DataMigrationSection
          canUseDataMigration={canUseDataMigration}
          canExportData={canExportData}
          canEditSettings={canEditSettings}
          canManageBilling={canManageBilling}
          currentPlanCode={currentPlanCode}
        />

        <AboutSettingsSection
          totalUsers={users.length}
          activeUsers={users.filter((u) => u.isActive).length}
        />
      </div>

      <ImageLightboxModal
        isOpen={Boolean(previewImage)}
        src={previewImage?.src || ''}
        alt={previewImage?.title || 'Image Preview'}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />
    </>
  );
}
