import { PencilLine, ScanBarcode, Search, X } from 'lucide-react';
import { useEffect } from 'react';

interface AddBookMethodSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectScan: () => void;
  onSelectSearch: () => void;
  onSelectManual: () => void;
}

export function AddBookMethodSheet({
  isOpen,
  onClose,
  onSelectScan,
  onSelectSearch,
  onSelectManual,
}: AddBookMethodSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Добавить книгу"
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full max-w-[460px] rounded-t-[28px] bg-[#f6efe4] px-5 pt-3 text-[#231412] shadow-[0_-18px_48px_rgba(0,0,0,0.55)]"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
      >
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#d5c7b5]" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-[26px] font-bold leading-tight text-[#231412]">
              Добавить книгу
            </h2>
            <p className="mt-0.5 text-xs text-[#6e524a]">
              Выберите удобный способ поиска или ввода
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e8ddd0] text-[#4b312a] hover:bg-[#ddd0bf]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={onSelectScan}
            className="flex w-full items-center gap-3.5 rounded-2xl bg-[#2c1217] px-4 py-4 text-left text-[#f7ecd9] shadow-[0_8px_18px_rgba(44,18,23,0.28)] transition-colors hover:bg-[#3f1a21] active:scale-[0.99]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#d9b26f]/20 text-[#ebd19a]">
              <ScanBarcode className="h-6 w-6" strokeWidth={1.9} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-tight">
                Сканировать штрихкод
              </span>
              <span className="mt-0.5 block text-xs text-[#f7ecd9]/72">
                Камера или фото EAN-13 / ISBN с оборота книги
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onSelectSearch}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-[#d4c4b1] bg-white/80 px-4 py-3.5 text-left text-[#2b1714] transition-colors hover:bg-white active:scale-[0.99]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#efe4d4] text-[#5e3d35]">
              <Search className="h-5 w-5" strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-tight">
                Ввести ISBN или название
              </span>
              <span className="mt-0.5 block text-xs text-[#75584f]">
                Поиск в Open Library и Google Books
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onSelectManual}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-[#d4c4b1] bg-white/55 px-4 py-3.5 text-left text-[#2b1714] transition-colors hover:bg-white/85 active:scale-[0.99]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#efe4d4] text-[#5e3d35]">
              <PencilLine className="h-5 w-5" strokeWidth={1.9} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-tight">
                Добавить вручную
              </span>
              <span className="mt-0.5 block text-xs text-[#75584f]">
                Для старых изданий и книг без штрихкода
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
