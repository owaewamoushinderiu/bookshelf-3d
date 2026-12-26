import { BarChart3, Home, User } from 'lucide-react';
import { formatBookCount } from '../lib/format';
import type { Book } from '../types/book';

type PlaceholderKind = 'home' | 'stats' | 'profile';

interface PlaceholderScreenProps {
  kind: PlaceholderKind;
  books: Book[];
  onGoToLibrary: () => void;
}

export function PlaceholderScreen({
  kind,
  books,
  onGoToLibrary,
}: PlaceholderScreenProps) {
  const readCount = books.filter((b) => b.status === 'read').length;
  const readingCount = books.filter((b) => b.status === 'reading').length;
  const wantCount = books.filter((b) => b.status === 'want').length;
  const totalPages = books.reduce((sum, b) => sum + (b.pageCount ?? 0), 0);

  const meta = {
    home: {
      icon: Home,
      title: 'Главная',
      subtitle: 'Сводка чтения и быстрый вход в библиотеку',
      badge: 'Скоро',
      description:
        'Здесь появятся текущие книги в процессе чтения, последние добавления и кнопка быстрого сканирования штрихкода.',
    },
    stats: {
      icon: BarChart3,
      title: 'Статистика',
      subtitle: 'Прогресс, страницы и распределение по статусам',
      badge: 'Скоро',
      description:
        'Здесь будут наглядные графики по прочитанным книгам, авторам и объёму страниц за год.',
    },
    profile: {
      icon: User,
      title: 'Профиль',
      subtitle: 'Резервное копирование и настройки полки',
      badge: 'Скоро',
      description:
        'Все данные хранятся локально в IndexedDB на этом устройстве. Позже здесь появятся экспорт и импорт JSON-копии и сброс базы.',
    },
  }[kind];

  const Icon = meta.icon;

  return (
    <div
      className="art-deco-wall min-h-[100dvh] px-5 pb-28"
      style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}
    >
      <header className="mb-8 flex items-end justify-between border-b border-[#d9b26f]/20 pb-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#d9b26f]/75">
            BookShelf 3D
          </p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-[#f6efe4]">
            {meta.title}
          </h1>
        </div>
        <span className="rounded-full border border-[#d9b26f]/35 bg-[#d9b26f]/12 px-2.5 py-1 text-[11px] font-medium text-[#ebd19a]">
          {meta.badge}
        </span>
      </header>

      <div className="rounded-2xl border border-[#d9b26f]/22 bg-[#210a0f]/80 p-6 shadow-[0_18px_36px_rgba(0,0,0,0.45)] backdrop-blur-sm">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#d9b26f]/30 bg-[#d9b26f]/12 text-[#ebd19a]">
          <Icon className="h-6 w-6" strokeWidth={1.7} />
        </div>
        <h2 className="font-serif text-2xl font-semibold text-[#f6efe4]">
          {meta.subtitle}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#d9c7ba]/80">
          {meta.description}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#d9b26f]/16 bg-[#17060a]/75 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-[#c9b3a6]/65">
              На полке
            </p>
            <p className="mt-1 font-serif text-2xl font-bold text-[#ebd19a]">
              {formatBookCount(books.length)}
            </p>
          </div>
          <div className="rounded-xl border border-[#d9b26f]/16 bg-[#17060a]/75 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-[#c9b3a6]/65">
              {kind === 'stats' ? 'Всего страниц' : 'Прочитано'}
            </p>
            <p className="mt-1 font-serif text-2xl font-bold text-[#f6efe4]">
              {kind === 'stats' ? totalPages.toLocaleString('ru-RU') : readCount}
            </p>
          </div>
          {kind === 'stats' && (
            <>
              <div className="rounded-xl border border-[#d9b26f]/16 bg-[#17060a]/75 p-3.5">
                <p className="text-[11px] uppercase tracking-wider text-[#c9b3a6]/65">
                  Читаю сейчас
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-[#e6b35c]">
                  {readingCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#d9b26f]/16 bg-[#17060a]/75 p-3.5">
                <p className="text-[11px] uppercase tracking-wider text-[#c9b3a6]/65">
                  В планах
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-[#d9c7ba]">
                  {wantCount}
                </p>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onGoToLibrary}
          className="mt-6 w-full rounded-xl bg-[#d9b26f] px-4 py-3 text-sm font-semibold text-[#1e0a0e] transition-colors hover:bg-[#ebd19a] active:scale-[0.99]"
        >
          Открыть библиотеку
        </button>
      </div>
    </div>
  );
}
