import { db } from '../db/database';
import {
  DEFAULT_SHELF_NAME,
  type Book,
  type BookDisplayMode,
  type BookStatus,
} from '../types/book';

export const BACKUP_FORMAT_VERSION = 1;

export interface SerializedBook {
  id: string;
  isbn: string | null;
  title: string;
  author: string;
  pageCount: number | null;
  publisher: string | null;
  publishedYear: number | null;
  status: BookStatus;
  displayMode: BookDisplayMode;
  order: number;
  shelfName: string;
  coverDataUrl: string | null;
  spineDataUrl: string | null;
  backCoverDataUrl: string | null;
  accentColor: string;
  createdAt: number;
  updatedAt: number;
}

export interface LibraryBackupPayload {
  format: 'bookshelf-3d-backup';
  version: number;
  exportedAt: string;
  books: SerializedBook[];
}

export interface ParsedBackup {
  version: number;
  exportedAt: string;
  books: Book[];
  photoCount: number;
}

export interface StorageUsageInfo {
  supported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode blob as Data URL'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  if (!dataUrl.startsWith('data:')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;

  const header = dataUrl.slice(5, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const isBase64 = header.includes(';base64');
  const mimeType = header.split(';')[0]?.trim() || 'application/octet-stream';

  try {
    if (isBase64) {
      const binary = atob(body);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mimeType });
    }
    return new Blob([decodeURIComponent(body)], { type: mimeType });
  } catch {
    return null;
  }
}

export function formatBytesRu(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} КБ`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} МБ`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} ГБ`;
}

export async function getStorageUsage(): Promise<StorageUsageInfo> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== 'function'
  ) {
    return { supported: false, usageBytes: null, quotaBytes: null };
  }
  try {
    const estimate = await navigator.storage.estimate();
    return {
      supported: true,
      usageBytes: typeof estimate.usage === 'number' ? estimate.usage : null,
      quotaBytes: typeof estimate.quota === 'number' ? estimate.quota : null,
    };
  } catch {
    return { supported: false, usageBytes: null, quotaBytes: null };
  }
}

/**
 * Serializes all books (including Blobs as Base64 Data URLs) and triggers a JSON download.
 */
export async function exportLibraryToJson(): Promise<{
  bookCount: number;
  filename: string;
}> {
  const books = await db.books.orderBy('order').toArray();
  const serialized: SerializedBook[] = await Promise.all(
    books.map(async (book) => ({
      id: book.id,
      isbn: book.isbn,
      title: book.title,
      author: book.author,
      pageCount: book.pageCount,
      publisher: book.publisher,
      publishedYear: book.publishedYear,
      status: book.status,
      displayMode: book.displayMode,
      order: book.order,
      shelfName: book.shelfName,
      coverDataUrl: book.coverBlob ? await blobToDataUrl(book.coverBlob) : null,
      spineDataUrl: book.spineBlob ? await blobToDataUrl(book.spineBlob) : null,
      backCoverDataUrl: book.backCoverBlob
        ? await blobToDataUrl(book.backCoverBlob)
        : null,
      accentColor: book.accentColor,
      createdAt: book.createdAt,
      updatedAt: book.updatedAt,
    })),
  );

  const payload: LibraryBackupPayload = {
    format: 'bookshelf-3d-backup',
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    books: serialized,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `bookshelf-3d-backup-${datePart}.json`;

  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { bookCount: books.length, filename };
}

function isValidStatus(value: unknown): value is BookStatus {
  return value === 'want' || value === 'reading' || value === 'read';
}

function isValidDisplayMode(value: unknown): value is BookDisplayMode {
  return value === 'spine' || value === 'cover';
}

/**
 * Parses and validates an imported backup JSON file into Book records.
 */
export async function parseBackupFile(file: File): Promise<ParsedBackup> {
  const text = await file.text();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Файл не является корректным JSON.');
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('Неверный формат резервной копии.');
  }

  const record = raw as Record<string, unknown>;
  if (record.format !== 'bookshelf-3d-backup') {
    throw new Error('Этот JSON-файл не похож на резервную копию BookShelf 3D.');
  }

  const version = typeof record.version === 'number' ? record.version : 0;
  if (version < 1 || version > BACKUP_FORMAT_VERSION) {
    throw new Error(
      `Неподдерживаемая версия формата (${String(record.version)}). Ожидается версия ${BACKUP_FORMAT_VERSION}.`,
    );
  }

  if (!Array.isArray(record.books)) {
    throw new Error('В резервной копии отсутствует список книг.');
  }

  const now = Date.now();
  let photoCount = 0;

  const books: Book[] = record.books.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Повреждённая запись книги №${index + 1}.`);
    }
    const b = item as Record<string, unknown>;
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    const author = typeof b.author === 'string' ? b.author.trim() : '';
    if (!title) {
      throw new Error(`У книги №${index + 1} отсутствует название.`);
    }

    const coverBlob =
      typeof b.coverDataUrl === 'string' ? dataUrlToBlob(b.coverDataUrl) : null;
    const spineBlob =
      typeof b.spineDataUrl === 'string' ? dataUrlToBlob(b.spineDataUrl) : null;
    const backCoverBlob =
      typeof b.backCoverDataUrl === 'string'
        ? dataUrlToBlob(b.backCoverDataUrl)
        : null;

    if (coverBlob) photoCount += 1;
    if (spineBlob) photoCount += 1;
    if (backCoverBlob) photoCount += 1;

    return {
      id: typeof b.id === 'string' && b.id.trim() ? b.id : crypto.randomUUID(),
      isbn: typeof b.isbn === 'string' && b.isbn.trim() ? b.isbn.trim() : null,
      title,
      author: author || 'Неизвестный автор',
      pageCount:
        typeof b.pageCount === 'number' && Number.isFinite(b.pageCount) && b.pageCount > 0
          ? Math.round(b.pageCount)
          : null,
      publisher:
        typeof b.publisher === 'string' && b.publisher.trim()
          ? b.publisher.trim()
          : null,
      publishedYear:
        typeof b.publishedYear === 'number' && Number.isFinite(b.publishedYear)
          ? Math.round(b.publishedYear)
          : null,
      status: isValidStatus(b.status) ? b.status : 'want',
      displayMode: isValidDisplayMode(b.displayMode) ? b.displayMode : 'spine',
      order:
        typeof b.order === 'number' && Number.isFinite(b.order) ? b.order : index,
      shelfName:
        typeof b.shelfName === 'string' && b.shelfName.trim()
          ? b.shelfName.trim()
          : DEFAULT_SHELF_NAME,
      coverBlob,
      spineBlob,
      backCoverBlob,
      accentColor:
        typeof b.accentColor === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(b.accentColor)
          ? b.accentColor
          : '#6f1d26',
      createdAt:
        typeof b.createdAt === 'number' && Number.isFinite(b.createdAt)
          ? b.createdAt
          : now,
      updatedAt:
        typeof b.updatedAt === 'number' && Number.isFinite(b.updatedAt)
          ? b.updatedAt
          : now,
    };
  });

  // Normalize sequential ordering to prevent collisions
  books.sort((a, b) => a.order - b.order);
  const normalized = books.map((book, idx) => ({ ...book, order: idx }));

  return {
    version,
    exportedAt:
      typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
    books: normalized,
    photoCount,
  };
}

/**
 * Replaces the entire IndexedDB `books` table with the imported backup records.
 */
export async function replaceLibraryWithBackup(books: Book[]): Promise<void> {
  await db.transaction('rw', db.books, async () => {
    await db.books.clear();
    if (books.length > 0) {
      await db.books.bulkPut(books);
    }
  });
}
