/**
 * Hardware USB/Bluetooth HID keyboard-wedge barcode scanner utilities & audio feedback.
 * Pure helpers are deterministic and unit-testable without physical hardware.
 */

const AIM_SYMBOLOGY_PREFIX = /^\][A-Za-z][0-9A-Za-z]/;
const CONTROL_CHARS = /[\x00-\x1F\x7F]/g;

/**
 * Strip control characters, whitespace, and optional AIM symbology prefixes
 * (e.g. "]C1", "]E0", "]d2") emitted by some industrial USB/Bluetooth scanners.
 */
export function normalizeScannedBarcode(raw: string): string {
  const withoutControls = raw.replace(CONTROL_CHARS, '').trim();
  if (!withoutControls) return '';
  return withoutControls.replace(AIM_SYMBOLOGY_PREFIX, '').trim();
}

/**
 * Expand a scanned code into ordered lowercase lookup candidates.
 * Handles real-world UPC-A (12 digits) <-> EAN-13 (13 digits with leading '0')
 * scanner configuration mismatches without causing false positives.
 */
export function expandBarcodeLookupCandidates(raw: string): string[] {
  const normalized = normalizeScannedBarcode(raw);
  if (!normalized) return [];

  const lower = normalized.toLowerCase();
  const candidates: string[] = [lower];

  if (/^\d{13}$/.test(lower) && lower.startsWith('0')) {
    candidates.push(lower.slice(1));
  } else if (/^\d{12}$/.test(lower)) {
    candidates.push(`0${lower}`);
  }

  return candidates;
}

export interface HidWedgeOptions {
  /** Maximum milliseconds allowed between consecutive scanner keystrokes (default 80ms). */
  maxInterKeyMs?: number;
  /** Minimum barcode length before Enter/Tab triggers a scan (default 4). */
  minLength?: number;
  /** Maximum buffer length to avoid unbounded memory growth (default 64). */
  maxLength?: number;
}

export type HidWedgeEvent =
  | { action: 'ignore' }
  | { action: 'buffered'; length: number }
  | { action: 'scan'; code: string };

export interface HidWedgeBuffer {
  feed: (key: string, timestampMs: number) => HidWedgeEvent;
  reset: () => void;
}

/**
 * Stateful keyboard-wedge burst detector for USB/Bluetooth HID barcode scanners.
 * Distinguishes rapid scanner bursts (< 80ms/key ending with Enter/Tab) from slow manual typing.
 */
export function createHidWedgeBuffer(options: HidWedgeOptions = {}): HidWedgeBuffer {
  const maxInterKeyMs = options.maxInterKeyMs ?? 80;
  const minLength = options.minLength ?? 4;
  const maxLength = options.maxLength ?? 64;

  let buffer = '';
  let lastKeyAt = 0;

  const reset = () => {
    buffer = '';
    lastKeyAt = 0;
  };

  const feed = (key: string, timestampMs: number): HidWedgeEvent => {
    if (key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta' || key === 'CapsLock') {
      return { action: 'ignore' };
    }

    if (key === 'Enter' || key === 'Tab') {
      const withinWindow = lastKeyAt > 0 && timestampMs - lastKeyAt <= maxInterKeyMs * 2;
      const candidate = withinWindow ? normalizeScannedBarcode(buffer) : '';
      reset();
      if (candidate.length >= minLength) {
        return { action: 'scan', code: candidate };
      }
      return { action: 'ignore' };
    }

    // Printable ASCII character (0x20 - 0x7E)
    if (key.length === 1) {
      const code = key.charCodeAt(0);
      if (code >= 0x20 && code <= 0x7e) {
        if (lastKeyAt === 0 || timestampMs - lastKeyAt > maxInterKeyMs) {
          buffer = key;
        } else if (buffer.length < maxLength) {
          buffer += key;
        }
        lastKeyAt = timestampMs;
        return { action: 'buffered', length: buffer.length };
      }
    }

    reset();
    return { action: 'ignore' };
  };

  return { feed, reset };
}

let cachedAudioCtx: AudioContext | null = null;

/**
 * Lightweight Web Audio API beep feedback for barcode scans (no audio files required).
 * Safely no-ops during SSR or when blocked by browser autoplay policies.
 */
export function playScanFeedbackTone(kind: 'success' | 'error'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!cachedAudioCtx || cachedAudioCtx.state === 'closed') {
      cachedAudioCtx = new AudioCtx();
    }
    if (cachedAudioCtx.state === 'suspended') {
      void cachedAudioCtx.resume();
    }

    const now = cachedAudioCtx.currentTime;
    const osc = cachedAudioCtx.createOscillator();
    const gain = cachedAudioCtx.createGain();

    osc.type = kind === 'success' ? 'sine' : 'square';
    osc.frequency.setValueAtTime(kind === 'success' ? 1046.5 : 240, now);

    const duration = kind === 'success' ? 0.085 : 0.16;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(kind === 'success' ? 0.12 : 0.09, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(cachedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch {
    // Ignore audio errors on restricted devices
  }
}
