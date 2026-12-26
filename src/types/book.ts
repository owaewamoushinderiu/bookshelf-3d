export type BookStatus = 'want' | 'reading' | 'read';

export type BookDisplayMode = 'spine' | 'cover';

export type AppTab = 'home' | 'books' | 'library' | 'stats' | 'profile';

/**
 * Core book record stored in IndexedDB (`books` table).
 * Strictly matches the schema in SPEC.md.
 */
export interface Book {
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
  coverBlob: Blob | null;
  spineBlob: Blob | null;
  backCoverBlob: Blob | null;
  accentColor: string;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_SHELF_NAME = 'Моя библиотека';

export const STATUS_LABELS: Record<BookStatus, string> = {
  want: 'Хочу прочитать',
  reading: 'Читаю',
  read: 'Прочитано',
};

export const STATUS_SHORT_LABELS: Record<BookStatus, string> = {
  want: 'В планах',
  reading: 'Читаю',
  read: 'Прочитано',
};

export const ACCENT_PALETTE: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'Бордовый', hex: '#7a222c' },
  { name: 'Изумрудный', hex: '#1e4a3d' },
  { name: 'Сапфировый', hex: '#1e3552' },
  { name: 'Охра', hex: '#a4642d' },
  { name: 'Сливовый', hex: '#4d2b4f' },
  { name: 'Графит', hex: '#2f343a' },
  { name: 'Терракота', hex: '#8f3f2b' },
  { name: 'Морской', hex: '#1f505c' },
  { name: 'Оливковый', hex: '#4c5230' },
  { name: 'Кремовый', hex: '#d8c9b0' },
];
