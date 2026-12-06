import type { MetadataRoute } from 'next';

function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://shwepos.vercel.app';
  return raw.replace(/\/+$/, '');
}

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/pricing', '/terms', '/privacy', '/login', '/register'],
        disallow: [
          '/api/',
          '/admin',
          '/pos',
          '/products',
          '/categories',
          '/inventory',
          '/sales',
          '/customers',
          '/shifts',
          '/expenses',
          '/suppliers',
          '/purchases',
          '/stocktake',
          '/promotions',
          '/quotations',
          '/reports',
          '/users',
          '/billing',
          '/feedback',
          '/settings',
          '/audit-logs',
          '/verify-email',
          '/forgot-password',
          '/reset-password',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
