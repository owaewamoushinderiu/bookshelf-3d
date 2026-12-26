import { BookOpen, CheckCircle2, Clock, Info, Library } from 'lucide-react';
import { formatBookCount } from '../lib/format';
import { STATUS_LABELS, type Book, type BookStatus } from '../types/book';

interface StatsScreenProps {
  books: Book[];
  onGoToLibrary: () => void;
}

const STATUS_META: ReadonlyArray<{
  id: BookStatus;
  barClass: string;
  dotClass: string;
  icon: typeof BookOpen;
}> = [
  {
    id: 'want',
    barClass: 'bg-[#bfa99b]',
    dotClass: 'bg-[#bfa99b]',
    icon: Clock,
  },
  {
    id: 'reading',
    barClass: 'bg-[#e6b35c]',
    dotClass: 'bg-[#e6b35c]',
    icon: BookOpen,
  },
  {
    id: 'read',
    barClass: 'bg-[#5ba97d]',
    dotClass: 'bg-[#5ba97d]',
    icon: CheckCircle2,
  },
];

export function StatsScreen({ books, onGoToLibrary }: StatsScreenProps) {
  const total = books.length;
  const counts: Record<BookStatus, number> = {
    want: books.filter((b) => b.status === 'want').length,
    reading: books.filter((b) => b.status === 'reading').length,
    read: books.filter((b) => b.status === 'read').length,
  };

  const readBooks = books.filter((b) => b.status === 'read');
  const readBooksWithPages = readBooks.filter(
    (b) => typeof b.pageCount === 'number' && b.pageCount > 0,
  );
  const readBooksMissingPages = readBooks.length - readBooksWithPages.length;
  const readPagesSum = readBooksWithPages.reduce(
    (sum, b) => sum + (b.pageCount ?? 0),
    0,
  );

  const allBooksWithPages = books.filter(
    (b) => typeof b.pageCount === 'number' && b.pageCount > 0,
  );
  const allPagesMissing = total - allBooksWithPages.length;
  const allPagesSum = allBooksWithPages.reduce(
    (sum, b) => sum + (b.pageCount ?? 0),
    0,
  );

  const coverModeCount = books.filter((b) => b.displayMode === 'cover').length;

  return (
    <div className="art-deco-wall min-h-[100dvh] pb-28">
      <header
        className="sticky top-0 z-30 border-b border-[#d9b26f]/22 bg-[#1c080c]/92 px-4 pb-3 backdrop-blur-md"
        style={{ paddingTop: 'max(0.875rem, env(safe-area-inset-top))' }}
      >
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#d9b26f]/75">
          BookShelf 3D
        </p>
        <h1 className="mt-1 font-serif text-[28px] font-bold leading-none text-[#f6efe4]">
          Статистика
        </h1>
      </header>

      <div className="space-y-4 px-4 pt-4">
        {/* Hero metrics */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#d9b26f]/22 bg-[#210a0f]/86 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.4)]">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d9b26f]/15 text-[#ebd19a]">
              <Library className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <p className="mt-3 font-serif text-[34px] font-bold leading-none text-[#f6efe4]">
              {total}
            </p>
            <p className="mt-1 text-xs text-[#cbb6a8]">
              Всего в библиотеке
            </p>
          </div>

          <div className="rounded-2xl border border-[#5ba97d]/30 bg-[#191512]/88 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.4)]">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5ba97d]/18 text-[#8fd4ac]">
              <CheckCircle2 className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <p className="mt-3 font-serif text-[34px] font-bold leading-none text-[#f6efe4]">
              {readPagesSum.toLocaleString('ru-RU')}
            </p>
            <p className="mt-1 text-xs text-[#cbb6a8]">
              Прочитано страниц
            </p>
          </div>
        </div>

        {/* Explicit note for read books missing pageCount */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#d9b26f]/18 bg-[#1e080d]/82 px-3.5 py-3 text-xs leading-relaxed text-[#d9c7ba]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#ebd19a]" />
          <p>
            {readBooks.length === 0 ? (
              'Пока нет прочитанных книг — отметьте первую в карточке книги.'
            ) : readBooksMissingPages === 0 ? (
              <>
                Учтены все <strong className="text-[#f6efe4]">{formatBookCount(readBooksWithPages.length)}</strong> со статусом «Прочитано» — число страниц заполнено у каждой.
              </>
            ) : (
              <>
                Сумма посчитана только по{' '}
                <strong className="text-[#f6efe4]">{readBooksWithPages.length}</strong> из{' '}
                <strong className="text-[#f6efe4]">{readBooks.length}</strong> прочитанных книг.
                У <strong className="text-[#ebd19a]">{formatBookCount(readBooksMissingPages)}</strong>{' '}
                число страниц не указано.
              </>
            )}
          </p>
        </div>

        {/* Status breakdown */}
        <section className="rounded-2xl border border-[#d9b26f]/20 bg-[#210a0f]/86 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.4)]">
          <h2 className="font-serif text-[21px] font-bold text-[#f6efe4]">
            По статусам
          </h2>

          <div className="mt-4 space-y-3.5">
            {STATUS_META.map(({ id, barClass, dotClass, icon: Icon }) => {
              const count = counts[id];
              const percent = total > 0 ? Math.round((count / total) * 100) : 0;

              return (
                <div key={id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-medium text-[#f0e3d3]">
                      <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                      <Icon className="h-3.5 w-3.5 text-[#c9b3a6]" strokeWidth={1.8} />
                      {STATUS_LABELS[id]}
                    </span>
                    <span className="font-semibold text-[#ebd19a]">
                      {count} <span className="font-normal text-[#b99f91]">({percent}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/8">
                    <div
                      style={{ width: `${percent}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Secondary library summary */}
        <section className="rounded-2xl border border-[#d9b26f]/18 bg-[#210a0f]/80 p-4">
          <h2 className="font-serif text-[20px] font-bold text-[#f6efe4]">
            Дополнительно
          </h2>
          <dl className="mt-3 divide-y divide-white/8 text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#cbb6a8]">Всего страниц в библиотеке</dt>
              <dd className="font-semibold text-[#f6efe4]">
                {allPagesSum.toLocaleString('ru-RU')}
                {allPagesMissing > 0 && (
                  <span className="ml-1 text-[11px] font-normal text-[#d9b26f]">
                    (без {allPagesMissing})
                  </span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#cbb6a8]">Стоят обложкой вперёд</dt>
              <dd className="font-semibold text-[#f6efe4]">{coverModeCount}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#cbb6a8]">Стоят корешком</dt>
              <dd className="font-semibold text-[#f6efe4]">{total - coverModeCount}</dd>
            </div>
          </dl>
        </section>

        {total === 0 && (
          <button
            type="button"
            onClick={onGoToLibrary}
            className="w-full rounded-xl bg-[#d9b26f] px-4 py-3 text-sm font-semibold text-[#1e0a0e]"
          >
            Перейти в библиотеку
          </button>
        )}
      </div>
    </div>
  );
}
