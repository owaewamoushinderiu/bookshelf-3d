import { Check, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ACCENT_PALETTE,
  STATUS_LABELS,
  type BookStatus,
} from '../types/book';

export interface NewBookInput {
  title: string;
  author: string;
  pageCount: number | null;
  isbn: string | null;
  accentColor: string;
  status: BookStatus;
}

export interface ManualBookPrefill {
  isbn?: string;
  title?: string;
  author?: string;
  notice?: string;
}

interface AddBookModalProps {
  isOpen: boolean;
  prefill?: ManualBookPrefill | null;
  onClose: () => void;
  onAdd: (input: NewBookInput) => Promise<void>;
}

const STATUS_OPTIONS: BookStatus[] = ['want', 'reading', 'read'];

export function AddBookModal({
  isOpen,
  prefill = null,
  onClose,
  onAdd,
}: AddBookModalProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [pages, setPages] = useState('');
  const [isbn, setIsbn] = useState('');
  const [accentColor, setAccentColor] = useState<string>(ACCENT_PALETTE[0].hex);
  const [status, setStatus] = useState<BookStatus>('want');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(prefill?.title ?? '');
    setAuthor(prefill?.author ?? '');
    setPages('');
    setIsbn(prefill?.isbn ?? '');
    setAccentColor(ACCENT_PALETTE[0].hex);
    setStatus('want');
    setError(null);
    setIsSaving(false);
  }, [isOpen, prefill]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedAuthor = author.trim();
    if (!trimmedTitle) {
      setError('Введите название книги.');
      return;
    }
    if (!trimmedAuthor) {
      setError('Введите автора книги.');
      return;
    }

    let parsedPages: number | null = null;
    if (pages.trim() !== '') {
      const n = Number(pages);
      if (!Number.isFinite(n) || n <= 0 || n > 10_000) {
        setError('Укажите корректное количество страниц (от 1 до 10 000).');
        return;
      }
      parsedPages = Math.round(n);
    }

    const cleanIsbn = isbn.replace(/[\s-]/g, '').toUpperCase();

    setError(null);
    setIsSaving(true);
    try {
      await onAdd({
        title: trimmedTitle,
        author: trimmedAuthor,
        pageCount: parsedPages,
        isbn: cleanIsbn || null,
        accentColor,
        status,
      });
      onClose();
    } catch {
      setError('Не удалось сохранить книгу. Попробуйте ещё раз.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Добавить книгу"
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full max-w-[460px] rounded-t-3xl bg-[#f6efe4] px-5 pt-5 pb-6 text-[#231412] shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:rounded-3xl"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-serif text-[26px] font-bold leading-none text-[#231412]">
              Новая книга
            </h2>
            <p className="mt-1 text-xs text-[#785c53]">
              Ручное добавление на полку
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть форму"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e8ddd0] text-[#4b312a] hover:bg-[#ddd0bf]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {prefill?.notice && (
          <p className="mb-3.5 rounded-xl border border-[#d4b88c] bg-[#efe3cf] px-3 py-2 text-xs leading-relaxed text-[#5c3d28]">
            {prefill.notice}
          </p>
        )}

        <div className="space-y-3.5">
          <div>
            <label
              htmlFor="book-title"
              className="mb-1 block text-xs font-semibold text-[#5a3f37]"
            >
              Название *
            </label>
            <input
              id="book-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например, Преступление и наказание"
              autoFocus
              className="w-full rounded-xl border border-[#d1c1ae] bg-white/80 px-3.5 py-2.5 text-sm text-[#231412] placeholder:text-[#a28b7f] focus:border-[#4b1e25] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="book-author"
              className="mb-1 block text-xs font-semibold text-[#5a3f37]"
            >
              Автор *
            </label>
            <input
              id="book-author"
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Например, Фёдор Достоевский"
              className="w-full rounded-xl border border-[#d1c1ae] bg-white/80 px-3.5 py-2.5 text-sm text-[#231412] placeholder:text-[#a28b7f] focus:border-[#4b1e25] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="book-pages"
                className="mb-1 block text-xs font-semibold text-[#5a3f37]"
              >
                Страниц
              </label>
              <input
                id="book-pages"
                type="number"
                inputMode="numeric"
                min={1}
                max={10000}
                value={pages}
                onChange={(e) => setPages(e.target.value)}
                placeholder="480"
                className="w-full rounded-xl border border-[#d1c1ae] bg-white/80 px-3.5 py-2.5 text-sm text-[#231412] placeholder:text-[#a28b7f] focus:border-[#4b1e25] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="book-isbn"
                className="mb-1 block text-xs font-semibold text-[#5a3f37]"
              >
                ISBN
              </label>
              <input
                id="book-isbn"
                type="text"
                inputMode="numeric"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="978…"
                className="w-full rounded-xl border border-[#d1c1ae] bg-white/80 px-3.5 py-2.5 text-sm text-[#231412] placeholder:text-[#a28b7f] focus:border-[#4b1e25] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#5a3f37]">
              Статус
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#e8ddd0] p-1">
              {STATUS_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setStatus(option)}
                  aria-pressed={status === option}
                  className={`rounded-lg px-1.5 py-2 text-[11px] font-semibold leading-tight transition-all ${
                    status === option
                      ? 'bg-[#2c1217] text-[#f7ecd9] shadow-sm'
                      : 'text-[#5b413a]'
                  }`}
                >
                  {STATUS_LABELS[option]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold text-[#5a3f37]">
              Цвет обложки и корешка
            </span>
            <div className="grid grid-cols-5 gap-2.5">
              {ACCENT_PALETTE.map((swatch) => {
                const selected = accentColor === swatch.hex;
                const isLight = swatch.hex.toLowerCase() === '#d8c9b0';
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setAccentColor(swatch.hex)}
                    aria-label={swatch.name}
                    title={swatch.name}
                    aria-pressed={selected}
                    style={{ backgroundColor: swatch.hex }}
                    className={`flex h-9 w-full items-center justify-center rounded-xl transition-transform active:scale-95 ${
                      selected
                        ? 'scale-105 ring-2 ring-[#2c1217] ring-offset-2 ring-offset-[#f6efe4]'
                        : 'ring-1 ring-black/15'
                    }`}
                  >
                    {selected && (
                      <Check
                        className={`h-4 w-4 ${isLight ? 'text-[#231412]' : 'text-[#f6efe4]'}`}
                        strokeWidth={2.5}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-lg bg-[#f4dcd9] px-3 py-2 text-xs font-medium text-[#9e2228]">
            {error}
          </p>
        )}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#ccbba8] bg-white/60 px-4 py-3 text-sm font-semibold text-[#4a322c]"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="flex-1 rounded-xl bg-[#2c1217] px-4 py-3 text-sm font-semibold text-[#f7ecd9] transition-colors hover:bg-[#411a22] disabled:opacity-60"
          >
            {isSaving ? 'Сохраняю…' : 'Добавить на полку'}
          </button>
        </div>
      </form>
    </div>
  );
}
