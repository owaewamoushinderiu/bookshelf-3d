import { Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { formatBookCount, formatPageCount } from '../lib/format';
import {
  STATUS_LABELS,
  STATUS_SHORT_LABELS,
  type Book,
  type BookStatus,
} from '../types/book';

type StatusFilter = 'all' | BookStatus;

interface BooksScreenProps {
  books: Book[];
  onSelectBook: (book: Book) => void;
  onOpenAdd: () => void;
}

const FILTER_OPTIONS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'want', label: STATUS_SHORT_LABELS.want },
  { id: 'reading', label: STATUS_SHORT_LABELS.reading },
  { id: 'read', label: STATUS_SHORT_LABELS.read },
];

const STATUS_BADGE_STYLES: Record<BookStatus, string> = {
  want: 'border-[#c9b3a6]/30 bg-[#c9b3a6]/10 text-[#dfd1c7]',
  reading: 'border-[#e6b35c]/45 bg-[#e6b35c]/15 text-[#f4cf87]',
  read: 'border-[#5ba97d]/45 bg-[#5ba97d]/15 text-[#94d6b0]',
};

function BookListRow({ book, onClick }: { book: Book; onClick: () => void }) {
  const coverUrl = useObjectUrl(book.coverBlob);

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3.5 rounded-2xl border border-[#d9b26f]/16 bg-[#210a0f]/82 p-3 text-left shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition-colors hover:border-[#d9b26f]/40 active:scale-[0.99]"
    >
      <div
        style={{ backgroundColor: book.accentColor }}
        className="h-[72px] w-[48px] shrink-0 overflow-hidden rounded-[4px] shadow-[2px_4px_10px_rgba(0,0,0,0.5)] ring-1 ring-white/10"
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={book.title}
            className="h-full w-full object-cover"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="truncate font-serif text-[20px] font-bold leading-snug text-[#f6efe4]">
          {book.title}
        </h3>
        <p className="truncate text-[13px] text-[#cbb6a8]">{book.author}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE_STYLES[book.status]}`}
          >
            {STATUS_LABELS[book.status]}
          </span>
          {book.pageCount && (
            <span className="text-[11px] text-[#b99f91]/75">
              {formatPageCount(book.pageCount)}
            </span>
          )}
        </div>
      </div>

      <span className="shrink-0 rounded-md border border-[#d9b26f]/22 bg-[#17060a]/75 px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-[#d9b26f]/85">
        {book.displayMode === 'cover' ? 'Лицом' : 'Корешок'}
      </span>
    </button>
  );
}

export function BooksScreen({
  books,
  onSelectBook,
  onOpenAdd,
}: BooksScreenProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(
    () => ({
      all: books.length,
      want: books.filter((b) => b.status === 'want').length,
      reading: books.filter((b) => b.status === 'reading').length,
      read: books.filter((b) => b.status === 'read').length,
    }),
    [books],
  );

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ru-RU');
    return books.filter((book) => {
      if (filter !== 'all' && book.status !== filter) return false;
      if (!q) return true;
      return `${book.title} ${book.author} ${book.isbn ?? ''}`
        .toLocaleLowerCase('ru-RU')
        .includes(q);
    });
  }, [books, filter, query]);

  return (
    <div className="art-deco-wall min-h-[100dvh] pb-28">
      <header
        className="sticky top-0 z-30 border-b border-[#d9b26f]/22 bg-[#1c080c]/92 px-4 pb-3 backdrop-blur-md"
        style={{ paddingTop: 'max(0.875rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-serif text-[26px] font-bold leading-none text-[#f6efe4]">
              Книги
            </h1>
            <p className="mt-1.5 text-[12px] font-medium text-[#d9b26f]/90">
              {formatBookCount(filteredBooks.length)}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAdd}
            aria-label="Добавить книгу"
            className="flex h-10 items-center gap-1.5 rounded-full bg-[#d9b26f] px-3.5 text-xs font-semibold text-[#1d090d] shadow-[0_4px_12px_rgba(217,178,111,0.28)] transition-transform hover:bg-[#ebd19a] active:scale-95"
          >
            <Plus className="h-4 w-4" strokeWidth={2.4} />
            Добавить
          </button>
        </div>

        {/* Search input */}
        <div className="relative mt-3">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#d9b26f]/70"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по названию или автору…"
            className="w-full rounded-xl border border-[#d9b26f]/26 bg-[#140609]/88 py-2.5 pr-9 pl-10 text-sm text-[#f6efe4] placeholder:text-[#b99f91]/60 focus:border-[#ebd19a]/70 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Очистить поиск"
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#d9c7ba]/70 hover:text-[#f6efe4]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Status Filter Chips */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
          {FILTER_OPTIONS.map((option) => {
            const active = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setFilter(option.id)}
                aria-pressed={active}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#ebd19a] bg-[#d9b26f] text-[#1d090d]'
                    : 'border-[#d9b26f]/24 bg-[#260c11]/80 text-[#dfd1c7] hover:border-[#d9b26f]/45'
                }`}
              >
                <span>{option.label}</span>
                <span
                  className={`rounded-full px-1.5 py-px text-[10px] font-semibold ${
                    active
                      ? 'bg-[#1d090d]/15 text-[#1d090d]'
                      : 'bg-white/10 text-[#ebd19a]'
                  }`}
                >
                  {counts[option.id]}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="space-y-2.5 px-4 pt-4">
        {filteredBooks.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#d9b26f]/18 bg-[#210a0f]/75 p-6 text-center">
            <p className="font-serif text-xl font-semibold text-[#f6efe4]">
              Список пуст
            </p>
            <p className="mt-1.5 text-sm text-[#c9b3a6]/80">
              {query
                ? 'По этому запросу книги не найдены.'
                : 'В этом статусе пока нет книг.'}
            </p>
            {(query || filter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
                className="mt-4 rounded-xl border border-[#d9b26f]/40 px-4 py-2 text-xs font-semibold text-[#ebd19a]"
              >
                Показать все книги
              </button>
            )}
          </div>
        ) : (
          filteredBooks.map((book) => (
            <BookListRow
              key={book.id}
              book={book}
              onClick={() => onSelectBook(book)}
            />
          ))
        )}
      </div>
    </div>
  );
}
