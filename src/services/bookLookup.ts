import { hashString } from '../lib/format';
import {
  ACCENT_PALETTE,
  DEFAULT_SHELF_NAME,
  type Book,
} from '../types/book';

export type CatalogSource = 'openlibrary' | 'google';

export interface BookCandidate {
  key: string;
  isbn: string | null;
  title: string;
  author: string;
  pageCount: number | null;
  publisher: string | null;
  publishedYear: number | null;
  coverUrl: string | null;
  source: CatalogSource;
}

export type IsbnLookupResult =
  | { status: 'found'; candidate: BookCandidate }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

export type SearchBooksResult =
  | { status: 'ok'; candidates: BookCandidate[] }
  | { status: 'error'; message: string };

const API_TIMEOUT_MS = 8500;
const COVER_TIMEOUT_MS = 4500;

/**
 * Strips spaces/hyphens and validates an ISBN-13 (978/979 prefix + EAN-13 check digit).
 */
export function isValidIsbn13(raw: string): boolean {
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^(978|979)\d{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 13; i += 1) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return sum % 10 === 0;
}

/**
 * Validates an ISBN-10 (9 digits + digit or X check character).
 */
export function isValidIsbn10(raw: string): boolean {
  const clean = raw.replace(/[\s-]/g, '').toUpperCase();
  if (!/^\d{9}[\dX]$/.test(clean)) return false;

  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    const val = clean[i] === 'X' ? 10 : Number(clean[i]);
    sum += val * (10 - i);
  }
  return sum % 11 === 0;
}

/**
 * Normalizes a string if it looks like an ISBN-10 or ISBN-13, otherwise returns null.
 */
export function normalizeIsbn(raw: string): string | null {
  const clean = raw.replace(/[\s-]/g, '').toUpperCase();
  if (isValidIsbn13(clean) || isValidIsbn10(clean)) {
    return clean;
  }
  return null;
}

function extractYear(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1400 && raw <= 2100) {
    return raw;
  }
  if (typeof raw !== 'string') return null;
  const match = raw.match(/\b(1[4-9]\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

function toHttpsUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://')) {
    return `https://${trimmed.slice('http://'.length)}`;
  }
  return trimmed;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = API_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (response.status === 429) {
      throw new Error('RATE_LIMIT');
    }
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

interface OpenLibraryBookData {
  title?: string;
  subtitle?: string;
  authors?: Array<{ name?: string }>;
  number_of_pages?: number;
  publishers?: Array<{ name?: string }>;
  publish_date?: string;
  cover?: {
    large?: string;
    medium?: string;
    small?: string;
  };
}

interface GoogleBooksResponse {
  items?: Array<{
    id?: string;
    volumeInfo?: {
      title?: string;
      subtitle?: string;
      authors?: string[];
      pageCount?: number;
      publisher?: string;
      publishedDate?: string;
      industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
      imageLinks?: {
        large?: string;
        medium?: string;
        small?: string;
        thumbnail?: string;
        smallThumbnail?: string;
      };
    };
  }>;
}

interface OpenLibrarySearchResponse {
  docs?: Array<{
    key?: string;
    title?: string;
    author_name?: string[];
    first_publish_year?: number;
    publisher?: string[];
    number_of_pages_median?: number;
    isbn?: string[];
    cover_i?: number;
  }>;
}

function parseGoogleVolume(
  item: NonNullable<GoogleBooksResponse['items']>[number],
  fallbackIsbn: string | null = null,
): BookCandidate | null {
  const info = item.volumeInfo;
  const title = info?.title?.trim();
  if (!title) return null;

  const ids = info?.industryIdentifiers ?? [];
  const isbn13 = ids.find((x) => x.type === 'ISBN_13')?.identifier ?? null;
  const isbn10 = ids.find((x) => x.type === 'ISBN_10')?.identifier ?? null;
  const isbn = isbn13 ?? isbn10 ?? fallbackIsbn;

  const rawCover =
    info?.imageLinks?.large ??
    info?.imageLinks?.medium ??
    info?.imageLinks?.thumbnail ??
    info?.imageLinks?.smallThumbnail ??
    null;

  // Request higher resolution thumbnail from Google Books when zoom=1 is present
  const coverUrl = toHttpsUrl(rawCover)?.replace('&edge=curl', '') ?? null;

  return {
    key: `google:${item.id ?? `${title}:${isbn ?? Math.random()}`}`,
    isbn,
    title,
    author: info?.authors?.filter(Boolean).join(', ') || 'Неизвестный автор',
    pageCount:
      typeof info?.pageCount === 'number' && info.pageCount > 0
        ? Math.round(info.pageCount)
        : null,
    publisher: info?.publisher?.trim() || null,
    publishedYear: extractYear(info?.publishedDate),
    coverUrl,
    source: 'google',
  };
}

async function queryOpenLibraryByIsbn(isbn: string): Promise<BookCandidate | null> {
  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`;
  const data = await fetchJsonWithTimeout<Record<string, OpenLibraryBookData>>(url);
  const entry = data[`ISBN:${isbn}`];
  if (!entry || !entry.title?.trim()) return null;

  const author =
    entry.authors
      ?.map((a) => a.name?.trim())
      .filter((name): name is string => Boolean(name))
      .join(', ') || 'Неизвестный автор';

  const coverUrl = toHttpsUrl(
    entry.cover?.large ?? entry.cover?.medium ?? entry.cover?.small ?? null,
  );

  return {
    key: `ol:isbn:${isbn}`,
    isbn,
    title: entry.title.trim(),
    author,
    pageCount:
      typeof entry.number_of_pages === 'number' && entry.number_of_pages > 0
        ? Math.round(entry.number_of_pages)
        : null,
    publisher: entry.publishers?.[0]?.name?.trim() || null,
    publishedYear: extractYear(entry.publish_date),
    coverUrl,
    source: 'openlibrary',
  };
}

async function queryGoogleBooksByIsbn(isbn: string): Promise<BookCandidate | null> {
  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}&maxResults=3`;
  const data = await fetchJsonWithTimeout<GoogleBooksResponse>(url);
  const items = data.items ?? [];
  for (const item of items) {
    const parsed = parseGoogleVolume(item, isbn);
    if (parsed) return parsed;
  }
  return null;
}

async function queryOpenLibraryByIsbnSearch(isbn: string): Promise<BookCandidate | null> {
  const url = `https://openlibrary.org/search.json?isbn=${encodeURIComponent(isbn)}&fields=key,title,author_name,first_publish_year,publisher,number_of_pages_median,isbn,cover_i&limit=3`;
  const data = await fetchJsonWithTimeout<OpenLibrarySearchResponse>(url);
  const doc = data.docs?.find((d) => Boolean(d.title?.trim()));
  if (!doc || !doc.title?.trim()) return null;

  const coverUrl =
    typeof doc.cover_i === 'number'
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg?default=false`
      : null;

  return {
    key: `ol:search-isbn:${isbn}`,
    isbn,
    title: doc.title.trim(),
    author: doc.author_name?.filter(Boolean).join(', ') || 'Неизвестный автор',
    pageCount:
      typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
        ? Math.round(doc.number_of_pages_median)
        : null,
    publisher: doc.publisher?.[0]?.trim() || null,
    publishedYear: extractYear(doc.first_publish_year),
    coverUrl,
    source: 'openlibrary',
  };
}

/**
 * Looks up a book by ISBN: tries Open Library (`/api/books` then `/search.json`),
 * and falls back to Google Books without turning an anonymous Google 429 quota
 * response into a misleading error when Open Library simply didn't have the book.
 */
export async function lookupByIsbn(rawIsbn: string): Promise<IsbnLookupResult> {
  const isbn = rawIsbn.replace(/[\s-]/g, '').toUpperCase();
  let olSucceeded = false;

  try {
    const olCandidate = await queryOpenLibraryByIsbn(isbn);
    olSucceeded = true;
    if (olCandidate) {
      return { status: 'found', candidate: olCandidate };
    }
  } catch {
    // Fall through to Open Library search and Google Books
  }

  try {
    const olSearchCandidate = await queryOpenLibraryByIsbnSearch(isbn);
    olSucceeded = true;
    if (olSearchCandidate) {
      return { status: 'found', candidate: olSearchCandidate };
    }
  } catch {
    // Fall through to Google Books
  }

  try {
    const googleCandidate = await queryGoogleBooksByIsbn(isbn);
    if (googleCandidate) {
      return { status: 'found', candidate: googleCandidate };
    }
  } catch {
    // Google Books rejects unauthenticated calls with HTTP 429 (quota 0).
    // If Open Library responded cleanly, treat this as "not found" instead of an error.
    if (olSucceeded) {
      return { status: 'not_found' };
    }
    return {
      status: 'error',
      message:
        'Не удалось связаться с Open Library. Проверьте интернет или добавьте книгу вручную.',
    };
  }

  return { status: 'not_found' };
}

async function searchGoogleBooks(query: string): Promise<BookCandidate[]> {
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=10`;
  const data = await fetchJsonWithTimeout<GoogleBooksResponse>(url);
  const results: BookCandidate[] = [];
  for (const item of data.items ?? []) {
    const parsed = parseGoogleVolume(item);
    if (parsed) results.push(parsed);
  }
  return results;
}

async function searchOpenLibrary(query: string): Promise<BookCandidate[]> {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&fields=key,title,author_name,first_publish_year,publisher,number_of_pages_median,isbn,cover_i&limit=10`;
  const data = await fetchJsonWithTimeout<OpenLibrarySearchResponse>(url);
  const results: BookCandidate[] = [];

  for (const doc of data.docs ?? []) {
    const title = doc.title?.trim();
    if (!title) continue;

    const isbn13 = doc.isbn?.find((code) => isValidIsbn13(code)) ?? null;
    const anyIsbn = isbn13 ?? doc.isbn?.[0] ?? null;
    const coverUrl =
      typeof doc.cover_i === 'number'
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg?default=false`
        : null;

    results.push({
      key: `ol:${doc.key ?? `${title}:${anyIsbn ?? results.length}`}`,
      isbn: anyIsbn,
      title,
      author: doc.author_name?.filter(Boolean).join(', ') || 'Неизвестный автор',
      pageCount:
        typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
          ? Math.round(doc.number_of_pages_median)
          : null,
      publisher: doc.publisher?.[0]?.trim() || null,
      publishedYear: extractYear(doc.first_publish_year),
      coverUrl,
      source: 'openlibrary',
    });
  }

  return results;
}

/**
 * Searches books by ISBN, title, or author using Google Books with Open Library fallback.
 */
export async function searchBooks(rawQuery: string): Promise<SearchBooksResult> {
  const query = rawQuery.trim();
  if (!query) return { status: 'ok', candidates: [] };

  const maybeIsbn = normalizeIsbn(query);
  if (maybeIsbn) {
    const isbnResult = await lookupByIsbn(maybeIsbn);
    if (isbnResult.status === 'found') {
      return { status: 'ok', candidates: [isbnResult.candidate] };
    }
    if (isbnResult.status === 'error') {
      return { status: 'error', message: isbnResult.message };
    }
    return { status: 'ok', candidates: [] };
  }

  let olSucceeded = false;
  try {
    const olCandidates = await searchOpenLibrary(query);
    olSucceeded = true;
    if (olCandidates.length > 0) {
      return { status: 'ok', candidates: olCandidates };
    }
  } catch {
    // Fall through to Google Books
  }

  try {
    const googleCandidates = await searchGoogleBooks(query);
    return { status: 'ok', candidates: googleCandidates };
  } catch {
    if (olSucceeded) {
      return { status: 'ok', candidates: [] };
    }
    return {
      status: 'error',
      message:
        'Не удалось выполнить поиск в Open Library. Проверьте подключение к сети или добавьте книгу вручную.',
    };
  }
}

/**
 * Attempts to fetch a remote cover image as a Blob with a short timeout.
 * Returns null if CORS blocks the request, the URL times out, or the image is invalid.
 */
export async function fetchCoverBlob(
  coverUrl: string | null,
  timeoutMs = COVER_TIMEOUT_MS,
): Promise<Blob | null> {
  const safeUrl = toHttpsUrl(coverUrl);
  if (!safeUrl) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(safeUrl, {
      mode: 'cors',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith('image/') || blob.size < 800) {
      return null;
    }
    return blob;
  } catch {
    // Expected when external image servers disallow CORS or time out
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Converts a catalog candidate into a draft Book ready for the 3D card screen.
 */
export async function candidateToDraftBook(
  candidate: BookCandidate,
): Promise<{ book: Book; coverLoaded: boolean }> {
  const coverBlob = await fetchCoverBlob(candidate.coverUrl);
  const now = Date.now();
  const accentIndex =
    hashString(`${candidate.title}:${candidate.author}`) % ACCENT_PALETTE.length;

  const book: Book = {
    id: crypto.randomUUID(),
    isbn: candidate.isbn,
    title: candidate.title,
    author: candidate.author,
    pageCount: candidate.pageCount,
    publisher: candidate.publisher,
    publishedYear: candidate.publishedYear,
    status: 'want',
    displayMode: 'spine',
    order: 0,
    shelfName: DEFAULT_SHELF_NAME,
    coverBlob,
    spineBlob: null,
    backCoverBlob: null,
    accentColor: ACCENT_PALETTE[accentIndex].hex,
    createdAt: now,
    updatedAt: now,
  };

  return { book, coverLoaded: coverBlob !== null };
}
