'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: '#F8FAFC',
          color: '#0F172A',
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: '100%',
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: 12,
            padding: 32,
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: '#D97706', marginBottom: 8 }}>
            ShwePOS
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>
            Application Error / စနစ်အမှားအယွင်း
          </h1>
          <p style={{ fontSize: 14, color: '#475569', lineHeight: 1.6, margin: '0 0 20px' }}>
            A critical rendering error occurred. Please reload to continue.
            <br />
            စာမျက်နှာ ဖွင့်ရာတွင် အမှားတစ်ခု ဖြစ်ပွားခဲ့ပါသည်။ ပြန်လည်ဖွင့်ပေးပါ။
          </p>
          {error.digest && (
            <p style={{ fontSize: 12, color: '#64748B', fontFamily: 'monospace', marginBottom: 20 }}>
              Ref: {error.digest}
            </p>
          )}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                background: '#D97706',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: 8,
                padding: '10px 18px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload / ပြန်ဖွင့်ရန်
            </button>
            <a
              href="/"
              style={{
                background: '#F1F5F9',
                color: '#0F172A',
                border: '1px solid #E2E8F0',
                borderRadius: 8,
                padding: '10px 18px',
                fontSize: 14,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Home / ပင်မစာမျက်နှာ
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
