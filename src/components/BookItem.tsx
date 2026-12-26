import { useEffect, useState, type SyntheticEvent } from 'react';
import { useObjectUrl } from '../hooks/useObjectUrl';
import { getBookDimensions, getContrastInk, shadeHex } from '../lib/format';
import type { Book } from '../types/book';

interface BookItemProps {
  book: Book;
  isEditMode?: boolean;
  isDragOverlay?: boolean;
  isDragging?: boolean;
  onClick?: () => void;
}

export function BookItem({
  book,
  isEditMode = false,
  isDragOverlay = false,
  isDragging = false,
  onClick,
}: BookItemProps) {
  const { width, height } = getBookDimensions(book);
  const coverUrl = useObjectUrl(book.coverBlob);
  const spineUrl = useObjectUrl(book.spineBlob);
  const ink = getContrastInk(book.accentColor);
  const [photoSpineAspect, setPhotoSpineAspect] = useState<number | null>(null);

  const isCover = book.displayMode === 'cover';
  const imageUrl = isCover ? coverUrl : spineUrl;

  useEffect(() => {
    setPhotoSpineAspect(null);
  }, [spineUrl]);

  const handleImageLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    if (isCover) return;
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth <= 0 || naturalHeight <= 0) return;
    // Procedural spines use fixed 128x560 canvas; keep their pageCount-based thickness.
    const isProcedural = naturalWidth === 128 && naturalHeight === 560;
    if (!isProcedural) {
      setPhotoSpineAspect(naturalWidth / naturalHeight);
    } else {
      setPhotoSpineAspect(null);
    }
  };

  const renderWidth =
    !isCover && photoSpineAspect !== null
      ? Math.round(Math.max(20, Math.min(54, height * photoSpineAspect)))
      : width;

  const statusDotClass =
    book.status === 'reading'
      ? 'bg-[#e6b35c] ring-[#1f0a0c]'
      : book.status === 'read'
        ? 'bg-[#5ba97d] ring-[#1f0a0c]'
        : null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${book.title} — ${book.author}`}
      title={`${book.title} — ${book.author}`}
      style={{
        width: `${renderWidth}px`,
        height: `${height}px`,
      }}
      className={[
        'relative shrink-0 select-none overflow-hidden text-left transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ebd19a]',
        isCover
          ? 'rounded-l-[2px] rounded-r-[4px]'
          : 'rounded-t-[3px] rounded-b-[1px]',
        isDragging ? 'opacity-25' : 'opacity-100',
        isDragOverlay
          ? 'scale-[1.06] cursor-grabbing shadow-[0_18px_28px_rgba(0,0,0,0.7)] ring-1 ring-[#ebd19a]/65'
          : isEditMode
            ? 'cursor-grab shadow-[2px_4px_10px_rgba(0,0,0,0.55)] ring-1 ring-[#ebd19a]/35'
            : 'cursor-pointer shadow-[3px_0_8px_rgba(0,0,0,0.45),0_4px_8px_rgba(0,0,0,0.4)] hover:-translate-y-1 active:scale-[0.98]',
      ].join(' ')}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={book.title}
          draggable={false}
          onLoad={handleImageLoad}
          className={isCover ? 'h-full w-full object-cover' : 'h-full w-full object-fill'}
        />
      ) : isCover ? (
        <div
          style={{
            background: `linear-gradient(155deg, ${shadeHex(book.accentColor, 0.14)}, ${book.accentColor} 60%, ${shadeHex(book.accentColor, -0.3)})`,
            color: ink.primary,
          }}
          className="flex h-full w-full flex-col items-center justify-between p-2 text-center"
        >
          <span
            style={{ color: ink.secondary }}
            className="line-clamp-1 text-[7px] font-semibold uppercase tracking-[0.12em]"
          >
            {book.author}
          </span>
          <span className="line-clamp-4 font-serif text-[13px] font-bold leading-tight">
            {book.title}
          </span>
          <span
            style={{ backgroundColor: ink.accent }}
            className="h-[1.5px] w-7 opacity-80"
          />
        </div>
      ) : (
        <div
          style={{
            background: `linear-gradient(90deg, ${shadeHex(book.accentColor, -0.45)}, ${shadeHex(book.accentColor, 0.15)} 40%, ${shadeHex(book.accentColor, -0.38)})`,
            color: ink.primary,
          }}
          className="flex h-full w-full items-center justify-center px-0.5 py-2"
        >
          <span
            style={{ writingMode: 'vertical-rl' }}
            className="line-clamp-1 rotate-180 font-serif text-[11px] font-bold tracking-wide"
          >
            {book.title}
          </span>
        </div>
      )}

      {/* Subtle physical lighting overlay */}
      {isCover ? (
        <>
          <div className="pointer-events-none absolute inset-y-0 left-0 w-[6px] bg-gradient-to-r from-black/45 via-white/10 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-[3px] bg-gradient-to-l from-[#e7dcc7]/75 to-black/25" />
          <div className="pointer-events-none absolute inset-0 rounded-l-[2px] rounded-r-[4px] shadow-[inset_0_1px_0_rgba(255,245,220,0.2)]" />
        </>
      ) : (
        <>
          <div className="pointer-events-none absolute inset-y-0 left-0 w-[4px] bg-gradient-to-r from-black/45 to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-[4px] bg-gradient-to-l from-black/45 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-white/16" />
        </>
      )}

      {/* Small reading / read status indicator */}
      {statusDotClass && !isEditMode && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-1 ${statusDotClass}`}
        />
      )}

      {/* Subtle grip pill in edit mode */}
      {isEditMode && !isDragOverlay && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 left-1/2 flex -translate-x-1/2 gap-[2px] rounded-full bg-black/55 px-1.5 py-1 backdrop-blur-[2px]"
        >
          <span className="h-[3px] w-[3px] rounded-full bg-[#ebd19a]" />
          <span className="h-[3px] w-[3px] rounded-full bg-[#ebd19a]" />
          <span className="h-[3px] w-[3px] rounded-full bg-[#ebd19a]" />
        </span>
      )}
    </button>
  );
}
