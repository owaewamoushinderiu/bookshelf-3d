import { AlertCircle, BookOpen, Loader2, PencilLine, ScanBarcode, Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatPageCount } from '../lib/format';
import {
  normalizeIsbn,
  searchBooks,
  type BookCandidate,
} from '../services/bookLookup';

interface BookSearchModalProps {
  isOpen: boolean;
  initialQuery?: string;
  onClose: () => void;
  onSelectCandidate: (candidate: BookCandidate) => Promise<void>;
  onOpenScanner: () => void;
  onOpenManual: (prefill: { isbn?: string; title?: string }) => void;
}

export function BookSearchModal({
  isOpen,
  initialQuery = '',
  onClose,
  onSelectCandidate,
  onOpenScanner,
  onOpenManual,
}: BookSearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [candidates, setCandidates] = useState<BookCandidate[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectingKey, setSelectingKey] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery(initialQuery);
    setCandidates([]);
    setHasSearched(false);
    setError(null);
    setSelectingKey(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialQuery]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !selectingKey) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose, selectingKey]);

  if (!isOpen) return null;

  const runSearch = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setError('Введите ISBN, название книги или автора.');
      return;
    }

    setError(null);
    setIsSearching(true);
    setHasSearched(true);
    try {
      const result = await searchBooks(trimmed);
      if (result.status === 'error') {
        setCandidates([]);
        setError(result.message);
      } else {
        setCandidates(result.candidates);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const handlePickCandidate = async (candidate: BookCandidate) => {
    if (selectingKey) return;
    setSelectingKey(candidate.key);
    try {
      await onSelectCandidate(candidate);
    } finally {
      setSelectingKey(null);
    }
  };

  const handleManualFallback = () => {
    const trimmed = query.trim();
    const isbn = normalizeIsbn(trimmed);
    onOpenManual(isbn ? { isbn } : trimmed ? { title: trimmed } : {});
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Поиск книги по ISBN или названию"
      className="animate-fade-in fixed inset-0 z-50 flex justify-center bg-black/80"
    >
      <div className="relative flex h-[100dvh] w-full max-w-[460px] flex-col overflow-hidden bg-[#1a090d] text-[#f6efe4]">
        {/* Header */}
        <header
          className="border-b border-[#d9b26f]/20 bg-[#1e090e]/95 px-4 pb-3.5"
          style={{ paddingTop: 'max(0.9rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={selectingKey !== null}
              aria-label="Закрыть поиск"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d9b26f]/22 bg-[#2b1016] text-[#f5ece0] hover:border-[#d9b26f]/45 disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 className="font-serif text-[23px] font-bold text-[#f6efe4]">
              Поиск книги
            </h2>

            <button
              type="button"
              onClick={onOpenScanner}
              disabled={selectingKey !== null}
              aria-label="Сканировать штрихкод"
              title="Сканировать штрихкод"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d9b26f]/30 bg-[#2b1016] text-[#ebd19a] hover:border-[#ebd19a]/60 disabled:opacity-40"
            >
              <ScanBarcode className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#d9b26f]/70"
              />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ISBN, название или автор…"
                className="w-full rounded-xl border border-[#d9b26f]/30 bg-[#120508] py-2.5 pr-3 pl-10 text-sm text-[#f6efe4] placeholder:text-[#b99f91]/60 focus:border-[#ebd19a]/75 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || selectingKey !== null}
              className="shrink-0 rounded-xl bg-[#d9b26f] px-4 py-2.5 text-sm font-semibold text-[#1e0a0e] transition-colors hover:bg-[#ebd19a] disabled:opacity-55"
            >
              {isSearching ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : 'Найти'}
            </button>
          </form>
        </header>

        {/* Results list */}
        <div
          className="art-deco-wall flex-1 overflow-y-auto px-4 pt-4"
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        >
          {!hasSearched && !isSearching && (
            <div className="mt-6 rounded-2xl border border-[#d9b26f]/18 bg-[#210a0f]/80 p-5 text-center">
              <p className="font-serif text-xl font-semibold text-[#f6efe4]">
                Найдите издание в каталоге
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#cbb6a8]">
                Введите 13-значный ISBN (например, <span className="font-mono text-[#ebd19a]">9785170907106</span>) или название книги — данные загрузятся из Open Library и Google Books.
              </p>
              <button
                type="button"
                onClick={handleManualFallback}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#d9b26f]/35 px-3.5 py-2 text-xs font-semibold text-[#ebd19a]"
              >
                <PencilLine className="h-3.5 w-3.5" />
                Добавить вручную
              </button>
            </div>
          )}

          {isSearching && (
            <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#ebd19a]" />
              <p className="text-sm text-[#e6d7c8]">Ищем в книжных каталогах…</p>
            </div>
          )}

          {!isSearching && error && (
            <div className="mt-4 rounded-2xl border border-[#e37d7d]/35 bg-[#311116]/90 p-5 text-center">
              <AlertCircle className="mx-auto h-8 w-8 text-[#f09a9a]" />
              <p className="mt-2.5 text-sm font-medium text-[#f8d7d7]">{error}</p>
              <button
                type="button"
                onClick={handleManualFallback}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#d9b26f] px-4 py-2.5 text-xs font-semibold text-[#1e0a0e]"
              >
                <PencilLine className="h-4 w-4" />
                Заполнить вручную
              </button>
            </div>
          )}

          {!isSearching && !error && hasSearched && candidates.length === 0 && (
            <div className="mt-4 rounded-2xl border border-[#d9b26f]/20 bg-[#210a0f]/82 p-5 text-center">
              <p className="font-serif text-xl font-semibold text-[#f6efe4]">
                Книга не найдена
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#cbb6a8]">
                В открытых каталогах нет совпадений по этому запросу. Вы можете ввести данные вручную — ISBN подставится автоматически.
              </p>
              <button
                type="button"
                onClick={handleManualFallback}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#d9b26f] px-4 py-2.5 text-xs font-semibold text-[#1e0a0e]"
              >
                <PencilLine className="h-4 w-4" />
                Добавить вручную
              </button>
            </div>
          )}

          {!isSearching && candidates.length > 0 && (
            <div className="space-y-2.5">
              {candidates.map((candidate) => {
                const isLoadingThis = selectingKey === candidate.key;
                return (
                  <button
                    key={candidate.key}
                    type="button"
                    onClick={() => void handlePickCandidate(candidate)}
                    disabled={selectingKey !== null}
                    className="flex w-full items-center gap-3.5 rounded-2xl border border-[#d9b26f]/18 bg-[#210a0f]/86 p-3 text-left shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition-colors hover:border-[#d9b26f]/45 active:scale-[0.99] disabled:opacity-60"
                  >
                    <div className="flex h-[76px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-[#36151c] ring-1 ring-white/10">
                      {candidate.coverUrl ? (
                        <img
                          src={candidate.coverUrl}
                          alt={candidate.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <BookOpen className="h-5 w-5 text-[#d9b26f]/55" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-serif text-[19px] font-bold leading-snug text-[#f6efe4]">
                        {candidate.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#cbb6a8]">
                        {candidate.author}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#b99f91]">
                        {candidate.publishedYear && (
                          <span className="rounded-md bg-white/8 px-1.5 py-0.5">
                            {candidate.publishedYear} г.
                          </span>
                        )}
                        {candidate.pageCount && (
                          <span className="rounded-md bg-white/8 px-1.5 py-0.5">
                            {formatPageCount(candidate.pageCount)}
                          </span>
                        )}
                        {candidate.isbn && (
                          <span className="rounded-md bg-white/8 px-1.5 py-0.5 font-mono">
                            {candidate.isbn}
                          </span>
                        )}
                        <span className="rounded-md border border-[#d9b26f]/25 px-1.5 py-0.5 text-[#ebd19a]/85">
                          {candidate.source === 'openlibrary'
                            ? 'Open Library'
                            : 'Google Books'}
                        </span>
                      </div>
                    </div>

                    {isLoadingThis && (
                      <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#ebd19a]" />
                    )}
                  </button>
                );
              })}

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={handleManualFallback}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#ebd19a]/85 underline underline-offset-4"
                >
                  <PencilLine className="h-3.5 w-3.5" />
                  Нет нужного издания? Добавить вручную
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
