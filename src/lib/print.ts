/**
 * Dedicated thermal receipt & barcode label printer using a clean hidden iframe.
 * Avoids main-window CSS/modal/scroll/dark-mode conflicts in browser print preview
 * and emits exact @page dimensions for 58mm, 80mm, A4, and 50x30mm / 40x30mm label rolls.
 */
export type PrintPaperSize = '80mm' | '58mm' | 'A4' | 'label-50x30' | 'label-40x30';
export type ThermalReceiptPaperSize = '80mm' | '58mm';

const THERMAL_PAPER_STORAGE_KEY = 'shwepos-thermal-paper-size';

export function getSavedThermalPaperSize(): ThermalReceiptPaperSize {
  if (typeof window === 'undefined') return '80mm';
  try {
    const saved = window.localStorage.getItem(THERMAL_PAPER_STORAGE_KEY);
    return saved === '58mm' ? '58mm' : '80mm';
  } catch {
    return '80mm';
  }
}

export function saveThermalPaperSize(size: ThermalReceiptPaperSize): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THERMAL_PAPER_STORAGE_KEY, size);
  } catch {
    // Ignore storage errors in private browsing mode
  }
}

/** Escape HTML special characters before writing untrusted titles into print iframe HTML. */
export function escapePrintHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface PaperPageSpec {
  pageRule: string;
  wrapperMaxWidth: string;
  wrapperPadding: string;
  baseFontSize: string;
  labelCss: string;
}

function resolvePaperSpec(paperSize: PrintPaperSize): PaperPageSpec {
  switch (paperSize) {
    case '58mm':
      // Standard 58mm thermal roll has ~48mm printable head width
      return {
        pageRule: 'size: 58mm auto; margin: 0mm 1.5mm;',
        wrapperMaxWidth: '48mm',
        wrapperPadding: '2px 0',
        baseFontSize: '10.5px',
        labelCss: '',
      };
    case '80mm':
      // Standard 80mm thermal roll has ~72mm printable head width
      return {
        pageRule: 'size: 80mm auto; margin: 0mm 2mm;',
        wrapperMaxWidth: '72mm',
        wrapperPadding: '3px 0',
        baseFontSize: '12px',
        labelCss: '',
      };
    case 'label-50x30':
      return {
        pageRule: 'size: 50mm 30mm; margin: 0mm;',
        wrapperMaxWidth: '50mm',
        wrapperPadding: '0',
        baseFontSize: '9px',
        labelCss: `
    .barcode-print-grid {
      display: block !important;
      padding: 0 !important;
      margin: 0 !important;
      border: none !important;
      width: 50mm !important;
    }
    .barcode-sticker {
      width: 50mm !important;
      height: 30mm !important;
      padding: 1.5mm 2mm !important;
      margin: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      display: flex !important;
      flex-direction: column !important;
      justify-content: center !important;
      overflow: hidden !important;
      page-break-after: always;
      break-after: page;
    }
    .barcode-sticker:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .barcode-sticker svg {
      height: 11mm !important;
    }`,
      };
    case 'label-40x30':
      return {
        pageRule: 'size: 40mm 30mm; margin: 0mm;',
        wrapperMaxWidth: '40mm',
        wrapperPadding: '0',
        baseFontSize: '8.5px',
        labelCss: `
    .barcode-print-grid {
      display: block !important;
      padding: 0 !important;
      margin: 0 !important;
      border: none !important;
      width: 40mm !important;
    }
    .barcode-sticker {
      width: 40mm !important;
      height: 30mm !important;
      padding: 1.5mm 1.5mm !important;
      margin: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      display: flex !important;
      flex-direction: column !important;
      justify-content: center !important;
      overflow: hidden !important;
      page-break-after: always;
      break-after: page;
    }
    .barcode-sticker:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .barcode-sticker svg {
      height: 10mm !important;
    }`,
      };
    case 'A4':
    default:
      return {
        pageRule: 'size: A4 portrait; margin: 10mm;',
        wrapperMaxWidth: '100%',
        wrapperPadding: '0',
        baseFontSize: '12px',
        labelCss: '',
      };
  }
}

/**
 * Pure HTML builder for the isolated print iframe. Exported for deterministic unit testing.
 */
export function buildPrintDocumentHtml(
  innerHtml: string,
  options?: { title?: string; paperSize?: PrintPaperSize }
): string {
  const paperSize: PrintPaperSize = options?.paperSize || '80mm';
  const title = options?.title || 'ShwePOS Print';
  const spec = resolvePaperSpec(paperSize);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapePrintHtml(title)}</title>
  <style>
    :root {
      --space-xs: 4px;
      --space-sm: 8px;
      --space-md: 12px;
      --space-lg: 16px;
      --space-xl: 20px;
      --text-xs: ${paperSize === '58mm' ? '9.5px' : '11px'};
      --text-sm: ${paperSize === '58mm' ? '10.5px' : '12px'};
      --text-base: ${paperSize === '58mm' ? '11.5px' : '13px'};
      --text-lg: ${paperSize === '58mm' ? '13px' : '15px'};
      --text-xl: ${paperSize === '58mm' ? '15px' : '18px'};
      --font-mono: 'JetBrains Mono', 'Courier New', Courier, monospace;
      --font-en: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      --font-mm: 'Padauk', 'Noto Sans Myanmar', 'Myanmar Text', sans-serif;
      --text-primary: #000000;
      --text-secondary: #111111;
      --text-muted: #222222;
      --primary: #000000;
      --danger: #000000;
      --success: #000000;
      --border-default: #000000;
      --border-subtle: #333333;
      --border-color: #333333;
      --radius-sm: 4px;
      --radius-md: 6px;
    }

    @page {
      ${spec.pageRule}
    }

    * {
      box-sizing: border-box;
      color: #000000 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      color: #000000 !important;
      font-family: var(--font-mono);
      font-size: ${spec.baseFontSize};
      line-height: 1.42;
      font-variant-numeric: tabular-nums;
    }

    .print-wrapper {
      width: 100%;
      max-width: ${spec.wrapperMaxWidth};
      margin: 0 auto;
      padding: ${spec.wrapperPadding};
      background: #ffffff !important;
      color: #000000 !important;
      word-break: break-word;
      overflow-wrap: anywhere;
    }

    .flex {
      display: flex;
    }

    .justify-between {
      justify-content: space-between;
      gap: 6px;
    }

    .justify-between > :last-child {
      white-space: nowrap;
      flex-shrink: 0;
      text-align: right;
    }

    .items-center {
      align-items: center;
    }

    .mm-text {
      font-family: var(--font-mm), var(--font-mono);
      line-height: 1.65;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border: 1px solid #000000;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 700;
    }

    .barcode-print-grid {
      display: grid !important;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)) !important;
      gap: 10px !important;
      width: 100% !important;
    }

    .barcode-sticker {
      border: 1px dashed #000000 !important;
      border-radius: 4px !important;
      padding: 8px !important;
      text-align: center !important;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    svg {
      shape-rendering: crispEdges;
    }

    img {
      max-width: 100%;
      filter: contrast(1.15);
    }
    ${spec.labelCss}
  </style>
</head>
<body>
  <div class="print-wrapper">
    ${innerHtml}
  </div>
</body>
</html>`;
}

export function printElementById(
  elementId: string,
  options?: {
    title?: string;
    paperSize?: PrintPaperSize;
  }
) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const sourceEl = document.getElementById(elementId);
  if (!sourceEl) {
    window.print();
    return;
  }

  const paperSize = options?.paperSize || '80mm';
  const title = options?.title || document.title || 'ShwePOS Print';

  // Remove any previous print iframe
  const existingIframe = document.getElementById('shwepos-print-frame');
  if (existingIframe && existingIframe.parentNode) {
    existingIframe.parentNode.removeChild(existingIframe);
  }

  // Position off-screen with real layout dimensions so SVG/flex compute accurately across all browsers
  const iframe = document.createElement('iframe');
  iframe.id = 'shwepos-print-frame';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '0';
  iframe.style.width = '800px';
  iframe.style.height = '600px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    window.print();
    return;
  }

  const html = buildPrintDocumentHtml(sourceEl.innerHTML, { title, paperSize });

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  let printed = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    try {
      const win = iframe.contentWindow;
      if (win) {
        win.addEventListener('afterprint', cleanup, { once: true });
        win.focus();
        win.print();
        setTimeout(cleanup, 60_000);
      }
    } catch {
      cleanup();
      window.print();
    }
  };

  // Wait for any images (e.g., business logo) inside the iframe to load before printing,
  // with a 2.5s timeout fallback so a hanging external URL never stalls the print dialog.
  const images = Array.from(doc.images || []);
  if (images.length === 0) {
    setTimeout(triggerPrint, 120);
  } else {
    fallbackTimer = setTimeout(triggerPrint, 2500);
    let loaded = 0;
    const onImgDone = () => {
      loaded += 1;
      if (loaded >= images.length) {
        setTimeout(triggerPrint, 80);
      }
    };
    images.forEach((img) => {
      if (img.complete) {
        onImgDone();
      } else {
        img.addEventListener('load', onImgDone, { once: true });
        img.addEventListener('error', onImgDone, { once: true });
      }
    });
  }
}
