import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import '@/app/globals.css';
import { ToastProvider } from '@/contexts/ToastContext';
import { ThemeProvider } from '@/components/ThemeProvider';
import { GlobalLoadingBar } from '@/components/ui/GlobalLoadingBar';

function resolveMetadataBase(): URL {
  const raw = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://shwepos.vercel.app';
  try {
    return new URL(raw);
  } catch {
    return new URL('https://shwepos.vercel.app');
  }
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: 'ShwePOS — Enterprise Retail POS for Myanmar (ရွှေPOS)',
    template: '%s | ShwePOS',
  },
  description:
    'ShwePOS (ရွှေPOS) is a modern bilingual Point of Sale, inventory, credit ledger, shift cash drawer, and profit analytics platform built for Myanmar retail shops, mini-marts, and pharmacies.',
  keywords: [
    'POS',
    'Point of Sale',
    'Myanmar POS',
    'ShwePOS',
    'ရွှေPOS',
    'Retail',
    'Inventory',
    'Mini-Mart POS',
    'Pharmacy POS',
  ],
  authors: [{ name: 'ShwePOS Team' }],
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ShwePOS',
  },
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
  },
  openGraph: {
    type: 'website',
    siteName: 'ShwePOS',
    title: 'ShwePOS — Enterprise Retail POS for Myanmar (ရွှေPOS)',
    description:
      'Bilingual EN/MM cloud POS for Myanmar retail stores: barcode checkout, 58mm/80mm thermal receipts, stock & expiry tracking, credit ledger, shifts, and P&L reports.',
    url: '/',
    images: [
      {
        url: '/logo.png',
        width: 512,
        height: 512,
        alt: 'ShwePOS — Enterprise Retail POS',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'ShwePOS — Enterprise Retail POS for Myanmar (ရွှေPOS)',
    description:
      'Bilingual EN/MM cloud POS for Myanmar retail shops: thermal printing, barcode scanning, inventory, credit ledger, and net profit reports.',
    images: ['/logo.png'],
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem('shwepos-app-store');var parsed=raw?JSON.parse(raw):null;var st=parsed&&parsed.state?parsed.state:null;var t=st&&st.theme==='dark'?'dark':'light';var lightMap={amber:'#D97706',emerald:'#059669',blue:'#2563EB',indigo:'#4F46E5',rose:'#E11D48',slate:'#334155'};var darkMap={amber:'#92400E',emerald:'#065F46',blue:'#1E40AF',indigo:'#3730A3',rose:'#9F1239',slate:'#1E293B'};var a=st&&lightMap[st.accent]?st.accent:'amber';document.documentElement.setAttribute('data-theme',t);document.documentElement.setAttribute('data-accent',a);var tc=t==='dark'?darkMap[a]:lightMap[a];var m=document.querySelector('meta[name="theme-color"]');if(m){m.setAttribute('content',tc);}if(st&&st.language==='mm'){document.documentElement.lang='my';}}catch(e){document.documentElement.setAttribute('data-theme','light');document.documentElement.setAttribute('data-accent','amber');}})();`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html lang="en" data-theme="light" data-accent="amber" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#D97706" />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ToastProvider>
          <ThemeProvider>
            <Suspense fallback={null}>
              <GlobalLoadingBar />
            </Suspense>
            {children}
          </ThemeProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
