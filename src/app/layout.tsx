import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import '@/app/globals.css';
import { ToastProvider } from '@/contexts/ToastContext';
import { ThemeProvider } from '@/components/ThemeProvider';
import { GlobalLoadingBar } from '@/components/ui/GlobalLoadingBar';

export const metadata: Metadata = {
  title: 'ShwePOS - Enterprise POS System',
  description:
    'ShwePOS is a modern enterprise Point of Sale system built for Myanmar businesses. Manage sales, inventory, customers, and analytics with bilingual support.',
  keywords: ['POS', 'Point of Sale', 'Myanmar', 'ShwePOS', 'Retail', 'Inventory'],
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
};

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem('shwepos-app-store');var parsed=raw?JSON.parse(raw):null;var st=parsed&&parsed.state?parsed.state:null;var t=st&&st.theme==='dark'?'dark':'light';document.documentElement.setAttribute('data-theme',t);if(st&&st.language==='mm'){document.documentElement.lang='my';}}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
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
