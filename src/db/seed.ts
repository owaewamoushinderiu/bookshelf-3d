import { generateBookTextures } from '../lib/textures';
import { DEFAULT_SHELF_NAME, type Book, type BookDisplayMode, type BookStatus } from '../types/book';
import { db } from './database';

interface SeedBookDefinition {
  title: string;
  author: string;
  pageCount: number;
  publisher: string;
  publishedYear: number;
  isbn: string | null;
  status: BookStatus;
  displayMode: BookDisplayMode;
  accentColor: string;
}

const INITIAL_BOOKS: ReadonlyArray<SeedBookDefinition> = [
  {
    title: 'Крутой маршрут',
    author: 'Евгения Гинзбург',
    pageCount: 736,
    publisher: 'АСТ',
    publishedYear: 1989,
    isbn: '9785170929948',
    status: 'read',
    displayMode: 'spine',
    accentColor: '#6f1d26',
  },
  {
    title: 'Мастер и Маргарита',
    author: 'Михаил Булгаков',
    pageCount: 480,
    publisher: 'Азбука',
    publishedYear: 1967,
    isbn: '9785389016422',
    status: 'read',
    displayMode: 'cover',
    accentColor: '#1d2d44',
  },
  {
    title: 'Щегол',
    author: 'Донна Тартт',
    pageCount: 832,
    publisher: 'Corpus',
    publishedYear: 2013,
    isbn: '9785170875443',
    status: 'reading',
    displayMode: 'spine',
    accentColor: '#a6682e',
  },
  {
    title: 'Идиот',
    author: 'Фёдор Достоевский',
    pageCount: 640,
    publisher: 'Эксмо',
    publishedYear: 1869,
    isbn: '9785040912872',
    status: 'read',
    displayMode: 'spine',
    accentColor: '#214c3e',
  },
  {
    title: 'Тысяча сияющих солнц',
    author: 'Халед Хоссейни',
    pageCount: 416,
    publisher: 'Фантом Пресс',
    publishedYear: 2007,
    isbn: '9785864718193',
    status: 'want',
    displayMode: 'spine',
    accentColor: '#914229',
  },
  {
    title: 'Тайная история',
    author: 'Донна Тартт',
    pageCount: 592,
    publisher: 'Corpus',
    publishedYear: 1992,
    isbn: '9785170907106',
    status: 'read',
    displayMode: 'cover',
    accentColor: '#d9cbb3',
  },
  {
    title: 'Сияние',
    author: 'Стивен Кинг',
    pageCount: 544,
    publisher: 'АСТ',
    publishedYear: 1977,
    isbn: '9785170804931',
    status: 'read',
    displayMode: 'spine',
    accentColor: '#30343b',
  },
  {
    title: 'Зелёная миля',
    author: 'Стивен Кинг',
    pageCount: 384,
    publisher: 'АСТ',
    publishedYear: 1996,
    isbn: '9785170838929',
    status: 'want',
    displayMode: 'spine',
    accentColor: '#1f525e',
  },
  {
    title: '1984',
    author: 'Джордж Оруэлл',
    pageCount: 320,
    publisher: 'АСТ',
    publishedYear: 1949,
    isbn: '9785170801152',
    status: 'reading',
    displayMode: 'spine',
    accentColor: '#4c2c50',
  },
  {
    title: 'Сто лет одиночества',
    author: 'Габриэль Гарсиа Маркес',
    pageCount: 464,
    publisher: 'АСТ',
    publishedYear: 1967,
    isbn: '9785170905249',
    status: 'want',
    displayMode: 'spine',
    accentColor: '#4f5530',
  },
];

let seedPromise: Promise<void> | null = null;

/**
 * Seeds the IndexedDB database with initial books on first run.
 * Guarded by a module-level promise to prevent duplicate seeds under React StrictMode.
 */
export function ensureInitialSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function buildSeedBooks(): Promise<Book[]> {
  const now = Date.now();
  return Promise.all(
    INITIAL_BOOKS.map(async (item, index) => {
      const id = crypto.randomUUID();
      const { coverBlob, spineBlob } = await generateBookTextures({
        title: item.title,
        author: item.author,
        accentColor: item.accentColor,
        publisher: item.publisher,
        publishedYear: item.publishedYear,
        seedKey: `${item.title}:${item.author}`,
      });

      return {
        id,
        isbn: item.isbn,
        title: item.title,
        author: item.author,
        pageCount: item.pageCount,
        publisher: item.publisher,
        publishedYear: item.publishedYear,
        status: item.status,
        displayMode: item.displayMode,
        order: index,
        shelfName: DEFAULT_SHELF_NAME,
        coverBlob,
        spineBlob,
        backCoverBlob: null,
        accentColor: item.accentColor,
        createdAt: now - (INITIAL_BOOKS.length - index) * 60_000,
        updatedAt: now - (INITIAL_BOOKS.length - index) * 60_000,
      };
    }),
  );
}

async function runSeed(): Promise<void> {
  const existingCount = await db.books.count();
  if (existingCount > 0) return;

  const seededBooks = await buildSeedBooks();

  // Double-check before bulkAdd in case another tab seeded concurrently
  await db.transaction('rw', db.books, async () => {
    const countInsideTx = await db.books.count();
    if (countInsideTx === 0) {
      await db.books.bulkAdd(seededBooks);
    }
  });
}

/**
 * Clears the entire library and restores the starter set of test books.
 */
export async function resetToInitialSeed(): Promise<number> {
  const seededBooks = await buildSeedBooks();
  await db.transaction('rw', db.books, async () => {
    await db.books.clear();
    await db.books.bulkAdd(seededBooks);
  });
  return seededBooks.length;
}
