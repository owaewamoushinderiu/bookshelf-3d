import type { Book } from '../types/book';

/**
 * Russian plural helper for counts (e.g., "1 книга", "2 книги", "5 книг").
 */
export function pluralizeRu(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

export function formatBookCount(count: number): string {
  return `${count} ${pluralizeRu(count, 'книга', 'книги', 'книг')}`;
}

export function formatPageCount(pages: number): string {
  return `${pages} ${pluralizeRu(pages, 'страница', 'страницы', 'страниц')}`;
}

/**
 * Deterministic 32-bit hash from string for stable book heights/styles.
 */
export function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

/**
 * Compute visual shelf dimensions (px) for a book based on pageCount and mode.
 */
export function getBookDimensions(book: Book): { width: number; height: number } {
  const h = hashString(`${book.id}:${book.title}`);
  if (book.displayMode === 'cover') {
    const height = 138 + (h % 14); // 138..151px
    const width = Math.round(height * 0.67); // ~92..101px
    return { width, height };
  }

  const pages = book.pageCount ?? 320;
  const clampedPages = Math.max(120, Math.min(1100, pages));
  const thicknessRatio = (clampedPages - 120) / (1100 - 120);
  const width = Math.round(27 + thicknessRatio * 17); // 27..44px
  const height = 128 + (h % 26); // 128..153px
  return { width, height };
}

/**
 * Pick high-contrast ink color (cream or deep espresso) for a given hex background.
 */
export function getContrastInk(hex: string): {
  primary: string;
  secondary: string;
  accent: string;
  isLight: boolean;
} {
  const normalized = hex.replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((c) => c + c)
          .join('')
      : normalized.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  if (luminance > 0.62) {
    return {
      primary: '#231614',
      secondary: 'rgba(35, 22, 20, 0.72)',
      accent: '#8a5d29',
      isLight: true,
    };
  }
  return {
    primary: '#f6ead7',
    secondary: 'rgba(246, 234, 215, 0.74)',
    accent: '#e2bd78',
    isLight: false,
  };
}

/**
 * Shift hex color lightness by a delta (-1..1).
 */
export function shadeHex(hex: string, delta: number): string {
  const normalized = hex.replace('#', '');
  const full =
    normalized.length === 3
      ? normalized
          .split('')
          .map((c) => c + c)
          .join('')
      : normalized.padEnd(6, '0').slice(0, 6);

  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);

  const adjust = (c: number) =>
    delta >= 0 ? clamp(c + (255 - c) * delta) : clamp(c * (1 + delta));

  return `rgb(${adjust(r)}, ${adjust(g)}, ${adjust(b)})`;
}
