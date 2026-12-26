import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { Check, Pencil, Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatBookCount, getBookDimensions } from '../lib/format';
import { DEFAULT_SHELF_NAME, type Book } from '../types/book';
import { BookItem } from './BookItem';
import { SortableBookItem } from './SortableBookItem';

const MIN_SHELVES = 3;
const BOOK_GAP_PX = 6;
const SHELF_PADDING_PX = 36; // 18px left + 18px right inside shelf niche

interface LibraryScreenProps {
  books: Book[];
  onSelectBook: (book: Book) => void;
  onOpenAdd: () => void;
  onReorderBooks: (orderedIds: string[]) => Promise<void>;
}

function packIntoShelves(books: Book[], availableWidth: number): Book[][] {
  const safeWidth = Math.max(220, availableWidth);
  const rows: Book[][] = [];
  let currentRow: Book[] = [];
  let usedWidth = 0;

  for (const book of books) {
    const { width } = getBookDimensions(book);
    const nextWidth =
      currentRow.length === 0 ? width : usedWidth + BOOK_GAP_PX + width;

    if (currentRow.length > 0 && nextWidth > safeWidth) {
      rows.push(currentRow);
      currentRow = [book];
      usedWidth = width;
    } else {
      currentRow.push(book);
      usedWidth = nextWidth;
    }
  }

  if (currentRow.length > 0) {
    rows.push(currentRow);
  }

  while (rows.length < MIN_SHELVES) {
    rows.push([]);
  }

  return rows;
}

export function LibraryScreen({
  books,
  onSelectBook,
  onOpenAdd,
  onReorderBooks,
}: LibraryScreenProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditMode, setIsEditMode] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [localBooks, setLocalBooks] = useState<Book[]>(books);
  const [shelfWidth, setShelfWidth] = useState(354);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Sync optimistic order with IndexedDB live query whenever not actively dragging
  useEffect(() => {
    if (activeId === null) {
      setLocalBooks(books);
    }
  }, [books, activeId]);

  // Focus search input when expanded
  useEffect(() => {
    if (isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isSearchOpen]);

  // Measure shelf inner width so rows fit cleanly on any viewport (~390px+)
  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const updateWidth = () => {
      setShelfWidth(Math.max(220, node.clientWidth - SHELF_PADDING_PX));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase('ru-RU');
  const isFiltering = normalizedQuery.length > 0;

  const visibleBooks = useMemo(() => {
    if (!isFiltering) return localBooks;
    return localBooks.filter((book) => {
      const haystack = `${book.title} ${book.author} ${book.isbn ?? ''}`.toLocaleLowerCase('ru-RU');
      return haystack.includes(normalizedQuery);
    });
  }, [localBooks, isFiltering, normalizedQuery]);

  const shelfRows = useMemo(
    () => packIntoShelves(visibleBooks, shelfWidth),
    [visibleBooks, shelfWidth],
  );

  const activeBook = useMemo(
    () => localBooks.find((b) => b.id === activeId) ?? null,
    [localBooks, activeId],
  );

  const shelfName = books[0]?.shelfName || DEFAULT_SHELF_NAME;

  const handleToggleSearch = () => {
    if (isSearchOpen) {
      setIsSearchOpen(false);
      setSearchQuery('');
      return;
    }
    setIsEditMode(false);
    setIsSearchOpen(true);
  };

  const handleToggleEdit = () => {
    if (isEditMode) {
      setIsEditMode(false);
      return;
    }
    setIsSearchOpen(false);
    setSearchQuery('');
    setIsEditMode(true);
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over || active.id === over.id) return;

    const oldIndex = localBooks.findIndex((b) => b.id === active.id);
    const newIndex = localBooks.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(localBooks, oldIndex, newIndex).map(
      (book, index) => ({ ...book, order: index }),
    );
    setLocalBooks(reordered);
    await onReorderBooks(reordered.map((b) => b.id));
  };

  const handleDragCancel = () => {
    setActiveId(null);
  };

  return (
    <div
      ref={containerRef}
      className="art-deco-wall relative min-h-[100dvh] pb-24"
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 border-b border-[#d9b26f]/22 bg-[#1c080c]/92 px-4 pb-3 backdrop-blur-md"
        style={{ paddingTop: 'max(0.875rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate font-serif text-[26px] font-bold leading-none tracking-tight text-[#f6efe4]">
              {shelfName}
            </h1>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-[#d9b26f]/90">
              <span
                aria-hidden="true"
                className="inline-block h-1.5 w-1.5 rotate-45 bg-[#d9b26f]/80"
              />
              {isFiltering
                ? `Найдено: ${visibleBooks.length} из ${books.length}`
                : formatBookCount(books.length)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleSearch}
              aria-label={isSearchOpen ? 'Закрыть поиск' : 'Поиск по полке'}
              aria-pressed={isSearchOpen}
              className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                isSearchOpen
                  ? 'border-[#ebd19a]/60 bg-[#d9b26f]/20 text-[#ebd19a]'
                  : 'border-[#d9b26f]/20 bg-[#2d1016]/75 text-[#efe2d1] hover:border-[#d9b26f]/45'
              }`}
            >
              {isSearchOpen ? (
                <X className="h-[18px] w-[18px]" strokeWidth={2} />
              ) : (
                <Search className="h-[18px] w-[18px]" strokeWidth={1.9} />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleEdit}
              disabled={books.length < 2}
              aria-label={
                isEditMode ? 'Завершить сортировку' : 'Изменить порядок книг'
              }
              aria-pressed={isEditMode}
              className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors disabled:opacity-40 ${
                isEditMode
                  ? 'border-[#ebd19a] bg-[#d9b26f] text-[#1e0a0e]'
                  : 'border-[#d9b26f]/20 bg-[#2d1016]/75 text-[#efe2d1] hover:border-[#d9b26f]/45'
              }`}
            >
              {isEditMode ? (
                <Check className="h-[18px] w-[18px]" strokeWidth={2.4} />
              ) : (
                <Pencil className="h-[17px] w-[17px]" strokeWidth={1.9} />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsEditMode(false);
                onOpenAdd();
              }}
              aria-label="Добавить книгу"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#d9b26f] text-[#1d090d] shadow-[0_4px_12px_rgba(217,178,111,0.3)] transition-transform hover:bg-[#ebd19a] active:scale-95"
            >
              <Plus className="h-5 w-5" strokeWidth={2.4} />
            </button>
          </div>
        </div>

        {/* Expandable Search Field */}
        {isSearchOpen && (
          <div className="animate-fade-in relative mt-3">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#d9b26f]/70"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Название, автор или ISBN…"
              className="w-full rounded-xl border border-[#d9b26f]/30 bg-[#140609]/90 py-2.5 pr-9 pl-10 text-sm text-[#f6efe4] placeholder:text-[#b99f91]/60 focus:border-[#ebd19a]/70 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Очистить поиск"
                className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#d9c7ba]/70 hover:text-[#f6efe4]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Active Edit Mode Hint */}
        {isEditMode && (
          <div className="animate-fade-in mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#d9b26f]/35 bg-[#d9b26f]/12 px-3 py-1.5 text-[12px] text-[#f3dfb6]">
            <span>Перетаскивайте книги, чтобы поменять порядок</span>
            <button
              type="button"
              onClick={() => setIsEditMode(false)}
              className="shrink-0 font-semibold text-[#ebd19a] underline underline-offset-2"
            >
              Готово
            </button>
          </div>
        )}
      </header>

      {/* Ornamental top cornice */}
      <div
        aria-hidden="true"
        className="mx-3 mt-3 flex items-center gap-2 opacity-65"
      >
        <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#d9b26f]/55" />
        <span className="h-1.5 w-1.5 rotate-45 border border-[#d9b26f]/80" />
        <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#d9b26f]/55" />
      </div>

      {/* Shelves */}
      {isFiltering && visibleBooks.length === 0 ? (
        <div className="mx-4 mt-10 rounded-2xl border border-[#d9b26f]/20 bg-[#1e080c]/75 p-6 text-center">
          <p className="font-serif text-xl font-semibold text-[#f6efe4]">
            Ничего не найдено
          </p>
          <p className="mt-1.5 text-sm text-[#c9b3a6]/80">
            Попробуйте изменить запрос или добавьте новую книгу.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-4 rounded-xl border border-[#d9b26f]/40 px-4 py-2 text-xs font-semibold text-[#ebd19a]"
          >
            Сбросить поиск
          </button>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <SortableContext
            items={visibleBooks.map((b) => b.id)}
            strategy={rectSortingStrategy}
          >
            <div className="mt-2 space-y-1 px-0">
              {shelfRows.map((rowBooks, rowIndex) => (
                <section
                  key={rowIndex}
                  aria-label={`Полка ${rowIndex + 1}`}
                  className="relative"
                >
                  {/* Recessed niche holding books flush to the ledge */}
                  <div className="shelf-niche flex min-h-[168px] items-end justify-start gap-[6px] px-[18px] pt-5 pb-0">
                    {rowBooks.length === 0 ? (
                      <div className="flex w-full items-center justify-center pb-10">
                        {books.length === 0 && rowIndex === 0 ? (
                          <button
                            type="button"
                            onClick={onOpenAdd}
                            className="flex items-center gap-2 rounded-full border border-[#d9b26f]/35 bg-[#1b070a]/75 px-4 py-2 text-xs font-medium text-[#ebd19a]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Добавить первую книгу
                          </button>
                        ) : (
                          <span className="text-[11px] tracking-[0.14em] text-[#d9b26f]/22 uppercase">
                            Свободная полка
                          </span>
                        )}
                      </div>
                    ) : (
                      rowBooks.map((book) => (
                        <SortableBookItem
                          key={book.id}
                          book={book}
                          isEditMode={isEditMode && !isFiltering}
                          onSelect={onSelectBook}
                        />
                      ))
                    )}
                  </div>

                  {/* Wooden 3D-extruded shelf ledge */}
                  <div aria-hidden="true" className="relative z-10">
                    <div className="shelf-ledge-top" />
                    <div className="shelf-ledge-front" />
                  </div>
                </section>
              ))}
            </div>
          </SortableContext>

          <DragOverlay dropAnimation={{ duration: 180, easing: 'ease-out' }}>
            {activeBook ? <BookItem book={activeBook} isEditMode isDragOverlay /> : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Subtle status legend at bottom of bookcase */}
      {books.length > 0 && (
        <div className="mt-6 flex items-center justify-center gap-4 px-4 text-[11px] text-[#c9b3a6]/65">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#e6b35c]" />
            Читаю
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#5ba97d]" />
            Прочитано
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full border border-[#c9b3a6]/50" />
            В планах
          </span>
        </div>
      )}
    </div>
  );
}
