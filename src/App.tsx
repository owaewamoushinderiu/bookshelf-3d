import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import { AddBookModal, type NewBookInput } from './components/AddBookModal';
import {
  BookCardScreen,
  type BookPatch,
  type SaveBookOptions,
} from './components/BookCardScreen';
import { BooksScreen } from './components/BooksScreen';
import { BottomNav } from './components/BottomNav';
import { LibraryScreen } from './components/LibraryScreen';
import { PlaceholderScreen } from './components/PlaceholderScreen';
import { db } from './db/database';
import { ensureInitialSeed } from './db/seed';
import type { TextureSide } from './lib/perspective';
import { generateBookTextures } from './lib/textures';
import { DEFAULT_SHELF_NAME, type AppTab, type Book } from './types/book';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('library');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSeedReady, setIsSeedReady] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    ensureInitialSeed()
      .then(() => {
        if (active) setIsSeedReady(true);
      })
      .catch((err) => {
        console.error('Failed to seed IndexedDB:', err);
        if (active) {
          setSeedError('Не удалось открыть локальное хранилище IndexedDB.');
          setIsSeedReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const books = useLiveQuery(
    async () => {
      const list = await db.books.orderBy('order').toArray();
      return list;
    },
    [],
    [] as Book[],
  );

  const selectedBook =
    selectedBookId !== null
      ? books.find((b) => b.id === selectedBookId) ?? null
      : null;

  const handleAddBook = useCallback(async (input: NewBookInput) => {
    const id = crypto.randomUUID();
    const now = Date.now();
    const maxOrder = await db.books
      .orderBy('order')
      .last()
      .then((b) => b?.order ?? -1);

    const { coverBlob, spineBlob } = await generateBookTextures({
      title: input.title,
      author: input.author,
      accentColor: input.accentColor,
      seedKey: id,
    });

    const newBook: Book = {
      id,
      isbn: null,
      title: input.title,
      author: input.author,
      pageCount: input.pageCount,
      publisher: null,
      publishedYear: null,
      status: input.status,
      displayMode: 'spine',
      order: maxOrder + 1,
      shelfName: DEFAULT_SHELF_NAME,
      coverBlob,
      spineBlob,
      backCoverBlob: null,
      accentColor: input.accentColor,
      createdAt: now,
      updatedAt: now,
    };

    await db.books.add(newBook);
  }, []);

  const handleSaveBook = useCallback(
    async (id: string, patch: BookPatch, options: SaveBookOptions) => {
      const current = await db.books.get(id);
      if (!current) return;
      const next = { ...current, ...patch };

      let textureChanges: Pick<Book, 'coverBlob' | 'spineBlob'> | null = null;
      if (options.regenerateTextures) {
        textureChanges = await generateBookTextures({
          title: next.title,
          author: next.author,
          accentColor: next.accentColor,
          publisher: next.publisher,
          publishedYear: next.publishedYear,
          seedKey: `${next.title}:${next.author}`,
        });
      }

      await db.books.update(id, {
        ...patch,
        ...(textureChanges ?? {}),
        updatedAt: Date.now(),
      });
    },
    [],
  );

  const handleSaveBookPhoto = useCallback(
    async (id: string, side: TextureSide, blob: Blob) => {
      const field =
        side === 'spine'
          ? 'spineBlob'
          : side === 'cover'
            ? 'coverBlob'
            : 'backCoverBlob';
      await db.books.update(id, {
        [field]: blob,
        updatedAt: Date.now(),
      });
    },
    [],
  );

  const handleFindAnother = useCallback(() => {
    setSelectedBookId(null);
    setIsAddOpen(true);
  }, []);

  const handleDeleteBook = useCallback(async (id: string) => {
    await db.books.delete(id);
    setSelectedBookId((prev) => (prev === id ? null : prev));
  }, []);

  const handleReorderBooks = useCallback(async (orderedIds: string[]) => {
    const now = Date.now();
    await db.transaction('rw', db.books, async () => {
      await Promise.all(
        orderedIds.map((id, index) =>
          db.books.update(id, { order: index, updatedAt: now }),
        ),
      );
    });
  }, []);

  return (
    <div className="min-h-[100dvh] bg-[#120508]">
      {/* Mobile-first shell centered cleanly on wider desktop screens */}
      <main className="relative mx-auto min-h-[100dvh] w-full max-w-[460px] shadow-[0_0_60px_rgba(0,0,0,0.75)]">
        {!isSeedReady ? (
          <div className="art-deco-wall flex min-h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#d9b26f]/25 border-t-[#ebd19a]" />
            <p className="font-serif text-xl text-[#f6efe4]">
              Расставляем книги на полке…
            </p>
          </div>
        ) : seedError ? (
          <div className="art-deco-wall flex min-h-[100dvh] flex-col items-center justify-center px-6 text-center">
            <p className="font-serif text-2xl font-bold text-[#f6efe4]">
              Ошибка хранилища
            </p>
            <p className="mt-2 text-sm text-[#d9c7ba]/80">{seedError}</p>
          </div>
        ) : activeTab === 'library' ? (
          <LibraryScreen
            books={books}
            onSelectBook={(book) => setSelectedBookId(book.id)}
            onOpenAdd={() => setIsAddOpen(true)}
            onReorderBooks={handleReorderBooks}
          />
        ) : activeTab === 'books' ? (
          <BooksScreen
            books={books}
            onSelectBook={(book) => setSelectedBookId(book.id)}
            onOpenAdd={() => setIsAddOpen(true)}
          />
        ) : (
          <PlaceholderScreen
            kind={activeTab}
            books={books}
            onGoToLibrary={() => setActiveTab('library')}
          />
        )}

        <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

        {selectedBook && (
          <BookCardScreen
            key={selectedBook.id}
            book={selectedBook}
            onClose={() => setSelectedBookId(null)}
            onSave={handleSaveBook}
            onSavePhoto={handleSaveBookPhoto}
            onDelete={handleDeleteBook}
            onFindAnother={handleFindAnother}
          />
        )}

        <AddBookModal
          isOpen={isAddOpen}
          onClose={() => setIsAddOpen(false)}
          onAdd={handleAddBook}
        />
      </main>
    </div>
  );
}
