import { useLiveQuery } from 'dexie-react-hooks';
import { Loader2 } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AddBookMethodSheet } from './components/AddBookMethodSheet';
import {
  AddBookModal,
  type ManualBookPrefill,
  type NewBookInput,
} from './components/AddBookModal';
import {
  BookCardScreen,
  type BookPatch,
  type SaveBookOptions,
} from './components/BookCardScreen';
import { BookSearchModal } from './components/BookSearchModal';
import { BooksScreen } from './components/BooksScreen';
import { BottomNav } from './components/BottomNav';
import { LibraryScreen } from './components/LibraryScreen';
import { PlaceholderScreen } from './components/PlaceholderScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { StatsScreen } from './components/StatsScreen';
import { db } from './db/database';
import { ensureInitialSeed } from './db/seed';
import type { TextureSide } from './lib/perspective';
import {
  generateBookTextures,
  generateCoverBlob,
  generateSpineBlob,
} from './lib/textures';
import {
  candidateToDraftBook,
  lookupByIsbn,
  type BookCandidate,
} from './services/bookLookup';
import { DEFAULT_SHELF_NAME, type AppTab, type Book } from './types/book';

const BarcodeScannerView = lazy(() =>
  import('./components/BarcodeScannerView').then((m) => ({
    default: m.BarcodeScannerView,
  })),
);

type AddFlowState =
  | { step: 'idle' }
  | { step: 'method' }
  | { step: 'scan' }
  | { step: 'search'; initialQuery?: string }
  | { step: 'manual'; prefill?: ManualBookPrefill };

interface DraftState {
  book: Book;
  coverMissingHint: boolean;
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('library');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [addFlow, setAddFlow] = useState<AddFlowState>({ step: 'idle' });
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [isLookingUpIsbn, setIsLookingUpIsbn] = useState(false);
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

  const openDraftFromCandidate = useCallback(async (candidate: BookCandidate) => {
    const { book, coverLoaded } = await candidateToDraftBook(candidate);
    setAddFlow({ step: 'idle' });
    setSelectedBookId(null);
    setDraft({ book, coverMissingHint: !coverLoaded });
  }, []);

  const handleIsbnScanned = useCallback(
    async (isbn: string) => {
      setAddFlow({ step: 'idle' });
      setIsLookingUpIsbn(true);
      try {
        const result = await lookupByIsbn(isbn);
        if (result.status === 'found') {
          await openDraftFromCandidate(result.candidate);
        } else {
          const notice =
            result.status === 'error'
              ? result.message
              : `Книга с ISBN ${isbn} не найдена в открытых каталогах — заполните данные вручную.`;
          setAddFlow({
            step: 'manual',
            prefill: { isbn, notice },
          });
        }
      } finally {
        setIsLookingUpIsbn(false);
      }
    },
    [openDraftFromCandidate],
  );

  const handleAddBookManual = useCallback(async (input: NewBookInput) => {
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
      isbn: input.isbn,
      seedKey: id,
    });

    const newBook: Book = {
      id,
      isbn: input.isbn,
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

  const handleSaveExistingBook = useCallback(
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

  const handleSaveDraftBook = useCallback(
    async (_id: string, patch: BookPatch, options: SaveBookOptions) => {
      if (!draft) return;
      const merged: Book = { ...draft.book, ...patch };
      const now = Date.now();
      const maxOrder = await db.books
        .orderBy('order')
        .last()
        .then((b) => b?.order ?? -1);

      const textureInput = {
        title: merged.title,
        author: merged.author,
        accentColor: merged.accentColor,
        publisher: merged.publisher,
        publishedYear: merged.publishedYear,
        isbn: merged.isbn,
        seedKey: `${merged.title}:${merged.author}`,
      };

      const coverBlob =
        !merged.coverBlob || options.regenerateTextures
          ? await generateCoverBlob(textureInput)
          : merged.coverBlob;

      const spineBlob =
        !merged.spineBlob || options.regenerateTextures
          ? await generateSpineBlob(textureInput)
          : merged.spineBlob;

      const toInsert: Book = {
        ...merged,
        order: maxOrder + 1,
        coverBlob,
        spineBlob,
        createdAt: now,
        updatedAt: now,
      };

      await db.books.add(toInsert);
      setDraft(null);
    },
    [draft],
  );

  const handleSaveExistingBookPhoto = useCallback(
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

  const handleSaveDraftPhoto = useCallback(
    async (_id: string, side: TextureSide, blob: Blob) => {
      setDraft((prev) => {
        if (!prev) return prev;
        const field =
          side === 'spine'
            ? 'spineBlob'
            : side === 'cover'
              ? 'coverBlob'
              : 'backCoverBlob';
        return {
          book: { ...prev.book, [field]: blob },
          coverMissingHint: side === 'cover' ? false : prev.coverMissingHint,
        };
      });
    },
    [],
  );

  const handleFindAnother = useCallback(() => {
    setSelectedBookId(null);
    setDraft(null);
    setAddFlow({ step: 'search' });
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
            onOpenAdd={() => setAddFlow({ step: 'method' })}
            onReorderBooks={handleReorderBooks}
          />
        ) : activeTab === 'books' ? (
          <BooksScreen
            books={books}
            onSelectBook={(book) => setSelectedBookId(book.id)}
            onOpenAdd={() => setAddFlow({ step: 'method' })}
          />
        ) : activeTab === 'stats' ? (
          <StatsScreen
            books={books}
            onGoToLibrary={() => setActiveTab('library')}
          />
        ) : activeTab === 'profile' ? (
          <ProfileScreen books={books} />
        ) : (
          <PlaceholderScreen
            kind={activeTab}
            books={books}
            onGoToLibrary={() => setActiveTab('library')}
          />
        )}

        <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

        {/* Existing book 3D card */}
        {selectedBook && (
          <BookCardScreen
            key={selectedBook.id}
            book={selectedBook}
            onClose={() => setSelectedBookId(null)}
            onSave={handleSaveExistingBook}
            onSavePhoto={handleSaveExistingBookPhoto}
            onDelete={handleDeleteBook}
            onFindAnother={handleFindAnother}
          />
        )}

        {/* Scanned / searched draft book 3D card */}
        {draft && (
          <BookCardScreen
            key={draft.book.id}
            book={draft.book}
            isInLibrary={false}
            coverMissingHint={draft.coverMissingHint}
            onClose={() => setDraft(null)}
            onSave={handleSaveDraftBook}
            onSavePhoto={handleSaveDraftPhoto}
            onDelete={async () => setDraft(null)}
            onFindAnother={handleFindAnother}
          />
        )}

        {/* Add method chooser */}
        <AddBookMethodSheet
          isOpen={addFlow.step === 'method'}
          onClose={() => setAddFlow({ step: 'idle' })}
          onSelectScan={() => setAddFlow({ step: 'scan' })}
          onSelectSearch={() => setAddFlow({ step: 'search' })}
          onSelectManual={() => setAddFlow({ step: 'manual' })}
        />

        {/* Barcode scanner (lazy-loaded with @zxing) */}
        {addFlow.step === 'scan' && (
          <Suspense
            fallback={
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90">
                <Loader2 className="h-9 w-9 animate-spin text-[#ebd19a]" />
              </div>
            }
          >
            <BarcodeScannerView
              onIsbnDetected={(isbn) => void handleIsbnScanned(isbn)}
              onOpenSearch={() => setAddFlow({ step: 'search' })}
              onClose={() => setAddFlow({ step: 'idle' })}
            />
          </Suspense>
        )}

        {/* Search by ISBN or title/author */}
        <BookSearchModal
          isOpen={addFlow.step === 'search'}
          initialQuery={addFlow.step === 'search' ? addFlow.initialQuery : undefined}
          onClose={() => setAddFlow({ step: 'idle' })}
          onSelectCandidate={openDraftFromCandidate}
          onOpenScanner={() => setAddFlow({ step: 'scan' })}
          onOpenManual={(prefill) => setAddFlow({ step: 'manual', prefill })}
        />

        {/* Manual fallback / form */}
        <AddBookModal
          isOpen={addFlow.step === 'manual'}
          prefill={addFlow.step === 'manual' ? addFlow.prefill : null}
          onClose={() => setAddFlow({ step: 'idle' })}
          onAdd={handleAddBookManual}
        />

        {/* Full-screen lookup spinner after scanning a barcode */}
        {isLookingUpIsbn && (
          <div
            role="status"
            aria-live="polite"
            className="animate-fade-in fixed inset-0 z-[80] flex flex-col items-center justify-center gap-3 bg-black/75 px-6 text-center backdrop-blur-sm"
          >
            <Loader2 className="h-9 w-9 animate-spin text-[#ebd19a]" />
            <p className="font-serif text-xl text-[#f6efe4]">
              Ищем книгу по ISBN…
            </p>
            <p className="text-xs text-[#cbb6a8]">
              Open Library → Google Books
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
