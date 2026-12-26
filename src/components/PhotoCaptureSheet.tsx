import { BookOpen, Camera, Image as ImageIcon, Layers, RotateCw, X } from 'lucide-react';
import { useEffect, useRef, type ChangeEvent } from 'react';
import { TEXTURE_SIDE_LABELS, type TextureSide } from '../lib/perspective';

interface PhotoCaptureSheetProps {
  selectedSide: TextureSide;
  onSelectSide: (side: TextureSide) => void;
  onChooseCamera: () => void;
  onPickFile: (file: File) => void;
  onClose: () => void;
}

const SIDE_OPTIONS: ReadonlyArray<{
  id: TextureSide;
  label: string;
  hint: string;
  icon: typeof Layers;
}> = [
  {
    id: 'spine',
    label: TEXTURE_SIDE_LABELS.spine,
    hint: 'Узкий торец',
    icon: Layers,
  },
  {
    id: 'cover',
    label: TEXTURE_SIDE_LABELS.cover,
    hint: 'Лицевая 2:3',
    icon: BookOpen,
  },
  {
    id: 'backCover',
    label: TEXTURE_SIDE_LABELS.backCover,
    hint: 'Оборот 2:3',
    icon: RotateCw,
  },
];

export function PhotoCaptureSheet({
  selectedSide,
  onSelectSide,
  onChooseCamera,
  onPickFile,
  onClose,
}: PhotoCaptureSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      onPickFile(file);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Сфотографировать книгу"
      className="animate-fade-in fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-[2px]"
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
            <h2 className="font-serif text-[25px] font-bold leading-tight text-[#231412]">
              Сфотографировать книгу
            </h2>
            <p className="mt-0.5 text-xs text-[#6e524a]">
              Выберите сторону и способ получения снимка
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть шторку"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e8ddd0] text-[#4b312a] transition-colors hover:bg-[#ddd0bf]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Step 1: Side selector */}
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#80635a]">
            Что снимаем
          </p>
          <div className="grid grid-cols-3 gap-2">
            {SIDE_OPTIONS.map(({ id, label, hint, icon: Icon }) => {
              const active = selectedSide === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectSide(id)}
                  aria-pressed={active}
                  className={`flex flex-col items-center rounded-2xl border px-2 py-3 text-center transition-all active:scale-[0.98] ${
                    active
                      ? 'border-[#2c1217] bg-[#2c1217] text-[#f7ecd9] shadow-[0_6px_16px_rgba(44,18,23,0.28)]'
                      : 'border-[#dacbb8] bg-white/65 text-[#3f2722] hover:bg-white/90'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${active ? 'text-[#ebd19a]' : 'text-[#74564d]'}`}
                    strokeWidth={1.9}
                  />
                  <span className="mt-1.5 text-[12px] font-semibold leading-tight">
                    {label}
                  </span>
                  <span
                    className={`mt-0.5 text-[10px] ${
                      active ? 'text-[#f7ecd9]/70' : 'text-[#876b62]'
                    }`}
                  >
                    {hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Source buttons */}
        <div className="mt-5 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#80635a]">
            Источник
          </p>

          <button
            type="button"
            onClick={onChooseCamera}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#2c1217] px-4 py-3.5 text-[15px] font-semibold text-[#f7ecd9] shadow-[0_8px_18px_rgba(44,18,23,0.28)] transition-colors hover:bg-[#3f1a21] active:scale-[0.99]"
          >
            <Camera className="h-5 w-5 text-[#ebd19a]" />
            Камера
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-[#cbbba8] bg-white/75 px-4 py-3.5 text-[15px] font-semibold text-[#3a2420] transition-colors hover:bg-white active:scale-[0.99]"
          >
            <ImageIcon className="h-5 w-5 text-[#6e524a]" />
            Выбрать из галереи
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
}
