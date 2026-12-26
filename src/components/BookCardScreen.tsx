import {
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  Layers,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { formatPageCount } from '../lib/format';
import type { TextureSide } from '../lib/perspective';
import {
  ACCENT_PALETTE,
  STATUS_LABELS,
  type Book,
  type BookDisplayMode,
  type BookStatus,
} from '../types/book';
import { CameraCaptureView } from './CameraCaptureView';
import { PerspectiveCropEditor } from './PerspectiveCropEditor';
import { PhotoCaptureSheet } from './PhotoCaptureSheet';

// Three.js is heavy: load the 3D viewer only when a card is opened
const Book3D = lazy(() => import('./Book3D'));

export type BookPatch = Partial<
  Pick<
    Book,
    | 'title'
    | 'author'
    | 'pageCount'
    | 'publisher'
    | 'publishedYear'
    | 'isbn'
    | 'status'
    | 'displayMode'
    | 'accentColor'
  >
>;

export interface SaveBookOptions {
  regenerateTextures: boolean;
}

interface BookCardScreenProps {
  book: Book;
  /** `false` for a freshly scanned draft that is not stored yet. */
  isInLibrary?: boolean;
  /** Shows a gentle hint when remote cover couldn't be fetched (CORS or missing). */
  coverMissingHint?: boolean;
  onClose: () => void;
  onSave: (id: string, patch: BookPatch, options: SaveBookOptions) => Promise<void>;
  onSavePhoto: (id: string, side: TextureSide, blob: Blob) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onFindAnother: () => void;
}

type PhotoFlowState =
  | { step: 'idle' }
  | { step: 'sheet' }
  | { step: 'camera' }
  | { step: 'crop'; blob: Blob; source: 'camera' | 'gallery' };

const PHOTO_UPDATED_MESSAGES: Record<TextureSide, string> = {
  spine: 'Корешок обновлён',
  cover: 'Обложка обновлена',
  backCover: 'Задняя обложка обновлена',
};

interface FieldDraft {
  title: string;
  author: string;
  pageCount: string;
  publisher: string;
  publishedYear: string;
  isbn: string;
  accentColor: string;
}

const STATUS_OPTIONS: BookStatus[] = ['want', 'reading', 'read'];
const TEXTURE_FIELDS = ['title', 'author', 'accentColor', 'publisher', 'publishedYear'] as const;

function toFieldDraft(book: Book): FieldDraft {
  return {
    title: book.title,
    author: book.author,
    pageCount: book.pageCount != null ? String(book.pageCount) : '',
    publisher: book.publisher ?? '',
    publishedYear: book.publishedYear != null ? String(book.publishedYear) : '',
    isbn: book.isbn ?? '',
    accentColor: book.accentColor,
  };
}

type ParsedFields =
  | { ok: true; values: Required<Omit<BookPatch, 'status' | 'displayMode'>> }
  | { ok: false; error: string };

function parseFields(draft: FieldDraft): ParsedFields {
  const title = draft.title.trim();
  const author = draft.author.trim();
  if (!title) return { ok: false, error: 'Введите название книги.' };
  if (!author) return { ok: false, error: 'Введите автора книги.' };

  let pageCount: number | null = null;
  if (draft.pageCount.trim() !== '') {
    const n = Number(draft.pageCount);
    if (!Number.isFinite(n) || n <= 0 || n > 10_000) {
      return { ok: false, error: 'Страниц: укажите число от 1 до 10 000.' };
    }
    pageCount = Math.round(n);
  }

  let publishedYear: number | null = null;
  if (draft.publishedYear.trim() !== '') {
    const y = Number(draft.publishedYear);
    const maxYear = new Date().getFullYear() + 1;
    if (!Number.isInteger(y) || y < 1400 || y > maxYear) {
      return { ok: false, error: `Год издания: от 1400 до ${maxYear}.` };
    }
    publishedYear = y;
  }

  let isbn: string | null = null;
  const isbnRaw = draft.isbn.replace(/[\s-]/g, '').toUpperCase();
  if (isbnRaw !== '') {
    if (!/^(\d{9}[\dX]|\d{13})$/.test(isbnRaw)) {
      return { ok: false, error: 'ISBN должен содержать 10 или 13 цифр.' };
    }
    isbn = isbnRaw;
  }

  return {
    ok: true,
    values: {
      title,
      author,
      pageCount,
      publisher: draft.publisher.trim() || null,
      publishedYear,
      isbn,
      accentColor: draft.accentColor,
    },
  };
}

export function BookCardScreen({
  book,
  isInLibrary = true,
  coverMissingHint = false,
  onClose,
  onSave,
  onSavePhoto,
  onDelete,
  onFindAnother,
}: BookCardScreenProps) {
  const [status, setStatus] = useState<BookStatus>(book.status);
  const [displayMode, setDisplayMode] = useState<BookDisplayMode>(book.displayMode);
  const [fields, setFields] = useState<FieldDraft>(() => toFieldDraft(book));
  const [isEditing, setIsEditing] = useState(false);
  const [regenerate, setRegenerate] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [photoFlow, setPhotoFlow] = useState<PhotoFlowState>({ step: 'idle' });
  const [photoSide, setPhotoSide] = useState<TextureSide>(
    book.displayMode === 'spine' ? 'spine' : 'cover',
  );
  const [textureRevision, setTextureRevision] = useState(0);
  const toastTimerRef = useRef<number | null>(null);

  const parsed = useMemo(() => parseFields(fields), [fields]);

  // Only fields that differ from the stored book
  const patch = useMemo<BookPatch>(() => {
    const next: BookPatch = {};
    if (status !== book.status) next.status = status;
    if (displayMode !== book.displayMode) next.displayMode = displayMode;
    if (parsed.ok) {
      const v = parsed.values;
      if (v.title !== book.title) next.title = v.title;
      if (v.author !== book.author) next.author = v.author;
      if (v.pageCount !== book.pageCount) next.pageCount = v.pageCount;
      if (v.publisher !== book.publisher) next.publisher = v.publisher;
      if (v.publishedYear !== book.publishedYear) next.publishedYear = v.publishedYear;
      if (v.isbn !== book.isbn) next.isbn = v.isbn;
      if (v.accentColor !== book.accentColor) next.accentColor = v.accentColor;
    }
    return next;
  }, [book, status, displayMode, parsed]);

  const fieldsTouched = useMemo(() => {
    const initial = toFieldDraft(book);
    return (Object.keys(initial) as Array<keyof FieldDraft>).some(
      (key) => initial[key] !== fields[key],
    );
  }, [book, fields]);

  const isDirty = Object.keys(patch).length > 0 || (!parsed.ok && fieldsTouched);
  const textureFieldsChanged = TEXTURE_FIELDS.some((key) => key in patch);

  // Live thickness preview while editing page count
  const previewSource = useMemo(
    () => ({
      ...book,
      pageCount: parsed.ok ? parsed.values.pageCount : book.pageCount,
    }),
    [book, parsed],
  );

  // Lock background scroll while the full-screen card is open
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  const requestClose = () => {
    if (isInLibrary && isDirty && !isSaving) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  // Escape closes the card (or the discard prompt) when no photo overlay is open
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;
  useEffect(() => {
    if (photoFlow.step !== 'idle') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDiscard) setConfirmDiscard(false);
      else requestCloseRef.current();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [confirmDiscard, photoFlow.step]);

  const handleConfirmCroppedPhoto = async (warpedBlob: Blob) => {
    await onSavePhoto(book.id, photoSide, warpedBlob);
    setTextureRevision((rev) => rev + 1);
    setRegenerate(false);
    setPhotoFlow({ step: 'idle' });
    showToast(PHOTO_UPDATED_MESSAGES[photoSide]);
  };

  const handleSave = async () => {
    if (!parsed.ok) {
      setError(parsed.error);
      setIsEditing(true);
      setConfirmDiscard(false);
      return;
    }
    setError(null);
    if (Object.keys(patch).length === 0 && isInLibrary) {
      onClose();
      return;
    }
    setIsSaving(true);
    try {
      await onSave(book.id, patch, {
        regenerateTextures: textureFieldsChanged && regenerate,
      });
      onClose();
    } catch (err) {
      console.error('Failed to save book', err);
      setError('Не удалось сохранить изменения. Попробуйте ещё раз.');
      setConfirmDiscard(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(book.id);
      onClose();
    } catch (err) {
      console.error('Failed to delete book', err);
      setError('Не удалось удалить книгу.');
      setIsDeleting(false);
    }
  };

  const updateField = (key: keyof FieldDraft, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    setError(null);
  };

  const displayTitle = parsed.ok ? parsed.values.title : fields.title || book.title;
  const displayAuthor = parsed.ok ? parsed.values.author : fields.author || book.author;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Карточка книги «${book.title}»`}
      className="animate-fade-in fixed inset-0 z-50 flex justify-center bg-black/85"
    >
      <div className="relative flex h-[100dvh] w-full max-w-[460px] flex-col overflow-hidden bg-[#1b1c1f]">
        {/* ── Top: dark graphite stage with the 3D book ── */}
        <section
          className="relative min-h-[280px] flex-1 bg-[radial-gradient(ellipse_at_50%_40%,#3b3d43_0%,#25262a_52%,#141517_100%)]"
          aria-label="3D-модель книги"
        >
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#ebd19a]" />
              </div>
            }
          >
            <Book3D
              source={previewSource}
              textureRevision={textureRevision}
              className="absolute inset-0"
            />
          </Suspense>

          <button
            type="button"
            onClick={requestClose}
            aria-label="Закрыть карточку"
            className="absolute left-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/35 text-[#f2ece2] backdrop-blur-sm transition-colors hover:bg-black/55"
            style={{ top: 'max(1rem, env(safe-area-inset-top))' }}
          >
            <X className="h-5 w-5" />
          </button>

          <span
            className="pointer-events-none absolute right-4 z-10 rounded-full border border-white/12 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-[#d8d2c8] backdrop-blur-sm"
            style={{ top: 'max(1.4rem, calc(env(safe-area-inset-top) + 0.4rem))' }}
          >
            {displayMode === 'cover' ? 'На полке: обложкой' : 'На полке: корешком'}
          </span>

          <p className="pointer-events-none absolute inset-x-0 bottom-8 z-10 flex items-center justify-center gap-1.5 text-[11px] text-white/45">
            <RotateCcw className="h-3.5 w-3.5" />
            Вращайте книгу пальцем
          </p>
        </section>

        {/* ── Bottom: light cream panel ── */}
        <section
          className="relative z-20 -mt-5 max-h-[60dvh] overflow-y-auto overscroll-contain rounded-t-[28px] bg-[#f6efe4] px-5 pt-3 text-[#231412] shadow-[0_-12px_32px_rgba(0,0,0,0.45)]"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#d5c7b5]" />

          <div className="text-center">
            <h2 className="font-serif text-[28px] font-bold leading-tight text-[#231412]">
              {displayTitle}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-[#6e524a]">{displayAuthor}</p>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-medium text-[#634942]">
            {book.pageCount != null && (
              <span className="rounded-full bg-[#e9dfd0] px-2.5 py-1">
                {formatPageCount(book.pageCount)}
              </span>
            )}
            {book.publishedYear != null && (
              <span className="rounded-full bg-[#e9dfd0] px-2.5 py-1">
                {book.publishedYear} г.
              </span>
            )}
            {book.publisher && (
              <span className="rounded-full bg-[#e9dfd0] px-2.5 py-1">{book.publisher}</span>
            )}
            {book.isbn && (
              <span className="rounded-full bg-[#e9dfd0] px-2.5 py-1 font-mono text-[10px]">
                ISBN {book.isbn}
              </span>
            )}
          </div>

          {/* Status switcher */}
          <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#e8ddd0] p-1">
            {STATUS_OPTIONS.map((option) => {
              const active = status === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setStatus(option)}
                  aria-pressed={active}
                  className={`rounded-xl px-1.5 py-2.5 text-[12px] font-semibold leading-tight transition-all ${
                    active
                      ? 'bg-[#2c1217] text-[#f7ecd9] shadow-sm'
                      : 'text-[#5b413a] hover:bg-black/5'
                  }`}
                >
                  {STATUS_LABELS[option]}
                </button>
              );
            })}
          </div>

          {/* Hint when catalog cover was blocked by CORS or unavailable */}
          {coverMissingHint && !book.coverBlob && (
            <p className="mt-3 rounded-xl border border-[#d6c2a5] bg-[#efe4d2] px-3 py-2 text-center text-[11px] leading-relaxed text-[#5e4133]">
              Обложку не удалось загрузить — создана временная. Нажмите «Сфотографировать книгу», чтобы добавить своё фото.
            </p>
          )}

          {/* Photo capture trigger */}
          <button
            type="button"
            onClick={() => setPhotoFlow({ step: 'sheet' })}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-[#cbbba8] bg-white/75 px-4 py-3 text-sm font-semibold text-[#3a2420] transition-colors hover:bg-white active:scale-[0.99]"
          >
            <Camera className="h-[18px] w-[18px] text-[#6e524a]" />
            Сфотографировать книгу
          </button>

          {error && (
            <p className="mt-3 rounded-xl bg-[#f4dcd9] px-3 py-2 text-xs font-medium text-[#9e2228]">
              {error}
            </p>
          )}

          {/* Primary action */}
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving || isDeleting}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2c1217] px-4 py-3.5 text-[15px] font-semibold text-[#f7ecd9] shadow-[0_8px_18px_rgba(44,18,23,0.28)] transition-colors hover:bg-[#3f1a21] disabled:opacity-60"
          >
            {isSaving ? (
              'Сохраняю…'
            ) : isInLibrary ? (
              <>
                <Check className="h-[18px] w-[18px]" strokeWidth={2.4} />
                {isDirty ? 'Сохранить' : 'Готово'}
              </>
            ) : (
              'Добавить в библиотеку'
            )}
          </button>

          <button
            type="button"
            onClick={onFindAnother}
            className="mx-auto mt-2.5 flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-semibold text-[#7a4b3c] underline decoration-[#7a4b3c]/40 underline-offset-4 hover:text-[#4a2a20]"
          >
            <Search className="h-3.5 w-3.5" />
            Найти другую книгу
          </button>

          {/* ── Book options ── */}
          <div className="mt-4 border-t border-[#e0d3c2] pt-4">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#80635a]">
              Настройки книги
            </p>

            {/* Edit fields */}
            <div className="overflow-hidden rounded-2xl border border-[#e0d3c2] bg-white/55">
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                aria-expanded={isEditing}
                className="flex w-full items-center gap-3 px-4 py-3 text-left"
              >
                <Pencil className="h-4 w-4 text-[#6e524a]" />
                <span className="flex-1 text-sm font-semibold text-[#3a2420]">
                  Редактировать данные
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#80635a] transition-transform ${isEditing ? 'rotate-180' : ''}`}
                />
              </button>

              {isEditing && (
                <div className="animate-fade-in space-y-3 border-t border-[#e8dccd] px-4 pt-3 pb-4">
                  <Field
                    id="edit-title"
                    label="Название *"
                    value={fields.title}
                    onChange={(v) => updateField('title', v)}
                  />
                  <Field
                    id="edit-author"
                    label="Автор *"
                    value={fields.author}
                    onChange={(v) => updateField('author', v)}
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <Field
                      id="edit-pages"
                      label="Страниц"
                      value={fields.pageCount}
                      onChange={(v) => updateField('pageCount', v)}
                      inputMode="numeric"
                    />
                    <Field
                      id="edit-year"
                      label="Год издания"
                      value={fields.publishedYear}
                      onChange={(v) => updateField('publishedYear', v)}
                      inputMode="numeric"
                    />
                  </div>
                  <Field
                    id="edit-publisher"
                    label="Издательство"
                    value={fields.publisher}
                    onChange={(v) => updateField('publisher', v)}
                  />
                  <Field
                    id="edit-isbn"
                    label="ISBN"
                    value={fields.isbn}
                    onChange={(v) => updateField('isbn', v)}
                    inputMode="numeric"
                  />

                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[#5a3f37]">
                      Цвет-заглушка
                    </span>
                    <div className="grid grid-cols-5 gap-2">
                      {ACCENT_PALETTE.map((swatch) => {
                        const selected = fields.accentColor === swatch.hex;
                        const isLight = swatch.hex.toLowerCase() === '#d8c9b0';
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => updateField('accentColor', swatch.hex)}
                            aria-label={swatch.name}
                            title={swatch.name}
                            aria-pressed={selected}
                            style={{ backgroundColor: swatch.hex }}
                            className={`flex h-8 w-full items-center justify-center rounded-lg ${
                              selected
                                ? 'ring-2 ring-[#2c1217] ring-offset-2 ring-offset-[#f6efe4]'
                                : 'ring-1 ring-black/15'
                            }`}
                          >
                            {selected && (
                              <Check
                                className={`h-3.5 w-3.5 ${isLight ? 'text-[#231412]' : 'text-[#f6efe4]'}`}
                                strokeWidth={2.6}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {textureFieldsChanged && (
                    <label className="flex items-start gap-2.5 rounded-xl bg-[#efe5d6] px-3 py-2.5 text-xs text-[#4a322c]">
                      <input
                        type="checkbox"
                        checked={regenerate}
                        onChange={(e) => setRegenerate(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#2c1217]"
                      />
                      <span>
                        Перерисовать сгенерированные обложку и корешок под новые данные
                        <span className="block text-[11px] text-[#80635a]">
                          Снимите галочку, если обложка — ваша фотография.
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Shelf display mode */}
            <div className="mt-2.5 rounded-2xl border border-[#e0d3c2] bg-white/55 px-4 py-3">
              <p className="mb-2 text-sm font-semibold text-[#3a2420]">Вид на полке</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDisplayMode('spine')}
                  aria-pressed={displayMode === 'spine'}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    displayMode === 'spine'
                      ? 'border-[#2c1217] bg-[#2c1217] text-[#f7ecd9]'
                      : 'border-[#d3c4b2] bg-white/70 text-[#4a322c]'
                  }`}
                >
                  <Layers className="h-4 w-4" />
                  Корешком
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode('cover')}
                  aria-pressed={displayMode === 'cover'}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    displayMode === 'cover'
                      ? 'border-[#2c1217] bg-[#2c1217] text-[#f7ecd9]'
                      : 'border-[#d3c4b2] bg-white/70 text-[#4a322c]'
                  }`}
                >
                  <BookOpen className="h-4 w-4" />
                  Обложкой
                </button>
              </div>
            </div>

            {/* Delete */}
            {isInLibrary && (
              <div className="mt-2.5">
                {confirmDelete ? (
                  <div className="rounded-2xl border border-[#e3b9b4] bg-[#f9e9e7] p-3">
                    <p className="text-xs font-medium text-[#7d1d22]">
                      Удалить «{book.title}» с полки? Это действие нельзя отменить.
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        disabled={isDeleting}
                        className="flex-1 rounded-xl border border-[#cbbba8] bg-white/80 px-3 py-2.5 text-xs font-semibold text-[#4a322c]"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete()}
                        disabled={isDeleting}
                        className="flex-1 rounded-xl bg-[#9e2228] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#b52930] disabled:opacity-60"
                      >
                        {isDeleting ? 'Удаляю…' : 'Удалить'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-[#ead0cc] bg-[#fbf1ef] px-4 py-3 text-left text-sm font-semibold text-[#9e2228] transition-colors hover:bg-[#f7e3e0]"
                  >
                    <Trash2 className="h-4 w-4" />
                    Удалить книгу
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Unsaved changes prompt */}
        {confirmDiscard && (
          <div
            className="animate-fade-in absolute inset-0 z-40 flex items-end bg-black/55"
            onClick={() => setConfirmDiscard(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-sheet-up w-full rounded-t-3xl bg-[#f6efe4] px-5 pt-5 text-[#231412]"
              style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            >
              <p className="font-serif text-xl font-bold">Сохранить изменения?</p>
              <p className="mt-1 text-sm text-[#6e524a]">
                Вы изменили данные книги, но ещё не сохранили их.
              </p>
              <div className="mt-4 flex gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-xl border border-[#cbbba8] bg-white/70 px-3 py-3 text-sm font-semibold text-[#4a322c]"
                >
                  Не сохранять
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={isSaving}
                  className="flex-1 rounded-xl bg-[#2c1217] px-3 py-3 text-sm font-semibold text-[#f7ecd9] disabled:opacity-60"
                >
                  {isSaving ? 'Сохраняю…' : 'Сохранить'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Toast */}
        {toast && (
          <div
            role="status"
            className="animate-fade-in pointer-events-none absolute inset-x-4 top-20 z-50 rounded-2xl border border-white/10 bg-[#141517]/92 px-4 py-3 text-center text-[13px] font-medium text-[#f2ece2] shadow-[0_12px_28px_rgba(0,0,0,0.5)] backdrop-blur"
          >
            {toast}
          </div>
        )}

        {/* Photo capture & 4-point perspective crop overlays */}
        {photoFlow.step === 'sheet' && (
          <PhotoCaptureSheet
            selectedSide={photoSide}
            onSelectSide={setPhotoSide}
            onChooseCamera={() => setPhotoFlow({ step: 'camera' })}
            onPickFile={(file) =>
              setPhotoFlow({ step: 'crop', blob: file, source: 'gallery' })
            }
            onClose={() => setPhotoFlow({ step: 'idle' })}
          />
        )}

        {photoFlow.step === 'camera' && (
          <CameraCaptureView
            side={photoSide}
            onCaptured={(blob) =>
              setPhotoFlow({ step: 'crop', blob, source: 'camera' })
            }
            onPickGalleryFile={(file) =>
              setPhotoFlow({ step: 'crop', blob: file, source: 'gallery' })
            }
            onClose={() => setPhotoFlow({ step: 'idle' })}
          />
        )}

        {photoFlow.step === 'crop' && (
          <PerspectiveCropEditor
            imageBlob={photoFlow.blob}
            side={photoSide}
            onRetake={() =>
              setPhotoFlow(
                photoFlow.source === 'camera'
                  ? { step: 'camera' }
                  : { step: 'sheet' },
              )
            }
            onCancel={() => setPhotoFlow({ step: 'idle' })}
            onConfirm={handleConfirmCroppedPhoto}
          />
        )}
      </div>
    </div>
  );
}

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  inputMode?: 'text' | 'numeric';
}

function Field({ id, label, value, onChange, inputMode = 'text' }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-[#5a3f37]">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode={inputMode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-[#d1c1ae] bg-white/85 px-3 py-2.5 text-sm text-[#231412] placeholder:text-[#a28b7f] focus:border-[#4b1e25] focus:outline-none"
      />
    </div>
  );
}
