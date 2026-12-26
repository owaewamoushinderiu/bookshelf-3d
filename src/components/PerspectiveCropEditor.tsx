import { Check, RotateCcw, X } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useObjectUrl } from '../hooks/useObjectUrl';
import {
  TEXTURE_SIDE_LABELS,
  containerPointToImagePixel,
  getContainedImageRect,
  getInitialQuad,
  imagePixelToContainerPoint,
  isValidConvexQuad,
  warpPerspectiveToBlob,
  type QuadCorners,
  type TextureSide,
} from '../lib/perspective';

interface PerspectiveCropEditorProps {
  imageBlob: Blob;
  side: TextureSide;
  onRetake: () => void;
  onCancel: () => void;
  onConfirm: (warpedBlob: Blob) => Promise<void>;
}

const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'] as const;
const LOUPE_SIZE = 96;
const LOUPE_ZOOM = 2.6;

export function PerspectiveCropEditor({
  imageBlob,
  side,
  onRetake,
  onCancel,
  onConfirm,
}: PerspectiveCropEditorProps) {
  const imageUrl = useObjectUrl(imageBlob);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [corners, setCorners] = useState<QuadCorners | null>(null);
  const [activeCorner, setActiveCorner] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset geometry state whenever a fresh photo arrives
  useEffect(() => {
    setNaturalSize({ width: 0, height: 0 });
    setCorners(null);
    setActiveCorner(null);
    setError(null);
  }, [imageBlob]);

  // Track stage CSS dimensions accurately
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      setStageSize({ width: stage.clientWidth, height: stage.clientHeight });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isProcessing, onCancel]);

  const handleImageLoad = () => {
    const img = imgRef.current;
    if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    setNaturalSize({ width: nw, height: nh });
    setCorners(getInitialQuad(nw, nh, side));
  };

  const imageRect = useMemo(
    () =>
      getContainedImageRect(
        stageSize.width,
        stageSize.height,
        naturalSize.width,
        naturalSize.height,
      ),
    [stageSize.width, stageSize.height, naturalSize.width, naturalSize.height],
  );

  const displayCorners = useMemo(() => {
    if (!corners || imageRect.width <= 0 || imageRect.height <= 0) return null;
    return corners.map((pt) =>
      imagePixelToContainerPoint(pt, imageRect, naturalSize.width, naturalSize.height),
    ) as QuadCorners;
  }, [corners, imageRect, naturalSize.width, naturalSize.height]);

  const isConvex = useMemo(
    () => (corners ? isValidConvexQuad(corners) : false),
    [corners],
  );

  // Render live zoomed loupe while dragging a corner so the user's thumb doesn't occlude it
  useEffect(() => {
    if (activeCorner === null || !corners) return;
    const img = imgRef.current;
    const canvas = loupeCanvasRef.current;
    if (!img || !canvas || naturalSize.width <= 0 || naturalSize.height <= 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pxSize = Math.round(LOUPE_SIZE * dpr);
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize;
      canvas.height = pxSize;
    }

    const pt = corners[activeCorner];
    const baseSampleRadius =
      Math.min(naturalSize.width, naturalSize.height) / (LOUPE_ZOOM * 3.4);
    const sampleSize = Math.max(40, baseSampleRadius * 2);
    const sx = pt.x - sampleSize / 2;
    const sy = pt.y - sampleSize / 2;

    ctx.save();
    ctx.fillStyle = '#141518';
    ctx.fillRect(0, 0, pxSize, pxSize);
    ctx.drawImage(img, sx, sy, sampleSize, sampleSize, 0, 0, pxSize, pxSize);

    // Crosshair at exact corner pixel
    const half = pxSize / 2;
    ctx.strokeStyle = 'rgba(235, 209, 154, 0.95)';
    ctx.lineWidth = Math.max(1.5, dpr);
    ctx.beginPath();
    ctx.moveTo(half - 12 * dpr, half);
    ctx.lineTo(half + 12 * dpr, half);
    ctx.moveTo(half, half - 12 * dpr);
    ctx.lineTo(half, half + 12 * dpr);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(half, half, 3 * dpr, 0, Math.PI * 2);
    ctx.fillStyle = '#ebd19a';
    ctx.fill();
    ctx.restore();
  }, [activeCorner, corners, naturalSize.width, naturalSize.height]);

  const updateCornerFromClient = (index: number, clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage || imageRect.width <= 0 || imageRect.height <= 0) return;
    const rect = stage.getBoundingClientRect();
    const localPoint = {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
    const pixelPoint = containerPointToImagePixel(
      localPoint,
      imageRect,
      naturalSize.width,
      naturalSize.height,
    );

    setCorners((prev) => {
      if (!prev) return prev;
      const next: QuadCorners = [prev[0], prev[1], prev[2], prev[3]];
      next[index] = pixelPoint;
      return next;
    });
    setError(null);
  };

  const handlePointerDown = (
    index: number,
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (isProcessing) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveCorner(index);
    updateCornerFromClient(index, e.clientX, e.clientY);
  };

  const handlePointerMove = (
    index: number,
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (activeCorner !== index) return;
    e.preventDefault();
    updateCornerFromClient(index, e.clientX, e.clientY);
  };

  const handlePointerEnd = (
    index: number,
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (activeCorner !== index) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setActiveCorner(null);
  };

  const handleReset = () => {
    if (naturalSize.width <= 0 || naturalSize.height <= 0) return;
    setCorners(getInitialQuad(naturalSize.width, naturalSize.height, side));
    setError(null);
  };

  const handleDone = async () => {
    const img = imgRef.current;
    if (!img || !corners || !isConvex || isProcessing) return;

    setError(null);
    setIsProcessing(true);
    try {
      // Yield one frame so the spinner renders before synchronous Canvas pixel loop
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const warpedBlob = await warpPerspectiveToBlob(img, corners);
      await onConfirm(warpedBlob);
    } catch (err) {
      console.error('Perspective warp failed:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось выровнять изображение. Попробуйте поправить углы.',
      );
      setIsProcessing(false);
    }
  };

  // Place loupe on the opposite horizontal side of the active corner
  const loupeOnRight =
    activeCorner !== null &&
    displayCorners !== null &&
    displayCorners[activeCorner].x < stageSize.width / 2;

  const maskPath = useMemo(() => {
    if (!displayCorners || stageSize.width <= 0 || stageSize.height <= 0) return '';
    const [tl, tr, br, bl] = displayCorners;
    const outer = `M 0 0 H ${stageSize.width} V ${stageSize.height} H 0 Z`;
    const inner = `M ${tl.x} ${tl.y} L ${tr.x} ${tr.y} L ${br.x} ${br.y} L ${bl.x} ${bl.y} Z`;
    return `${outer} ${inner}`;
  }, [displayCorners, stageSize.width, stageSize.height]);

  const polygonPoints = useMemo(() => {
    if (!displayCorners) return '';
    return displayCorners.map((p) => `${p.x},${p.y}`).join(' ');
  }, [displayCorners]);

  const strokeColor = isConvex ? '#ebd19a' : '#ef6b6b';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Границы снимка"
      className="animate-fade-in fixed inset-0 z-[75] flex justify-center bg-[#0c0d10]"
    >
      <div className="relative flex h-[100dvh] w-full max-w-[460px] flex-col overflow-hidden bg-[#141518] text-[#f6efe4]">
        {/* Header */}
        <header
          className="z-20 flex items-center justify-between gap-2 border-b border-white/10 bg-[#18191d]/95 px-4 pb-3"
          style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
        >
          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            aria-label="Отменить"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/5 text-[#f2ece2] transition-colors hover:bg-white/12 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="min-w-0 text-center">
            <h2 className="font-serif text-[21px] font-bold leading-tight text-[#f6efe4]">
              Границы снимка
            </h2>
            <p className="text-[11px] font-medium text-[#d9b26f]">
              {TEXTURE_SIDE_LABELS[side]} · перетяните 4 угла
            </p>
          </div>

          <button
            type="button"
            onClick={handleReset}
            disabled={isProcessing || !corners}
            aria-label="Сбросить углы"
            title="Сбросить углы"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-white/5 text-[#f2ece2] transition-colors hover:bg-white/12 disabled:opacity-40"
          >
            <RotateCcw className="h-4.5 w-4.5" />
          </button>
        </header>

        {/* Interactive image + 4-corner quad stage */}
        <div
          ref={stageRef}
          className="relative flex-1 touch-none select-none overflow-hidden bg-[#0e0f12]"
        >
          {imageUrl && (
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Снимок книги для выравнивания"
              onLoad={handleImageLoad}
              draggable={false}
              className="pointer-events-none h-full w-full select-none object-contain"
            />
          )}

          {/* Quadrilateral overlay & darkened exterior */}
          {displayCorners && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {maskPath && (
                <path
                  d={maskPath}
                  fill="rgba(8, 8, 10, 0.56)"
                  fillRule="evenodd"
                />
              )}

              {/* Subtle center guide cross inside quad while dragging */}
              {activeCorner !== null && isConvex && (
                <>
                  <line
                    x1={(displayCorners[0].x + displayCorners[1].x) / 2}
                    y1={(displayCorners[0].y + displayCorners[1].y) / 2}
                    x2={(displayCorners[3].x + displayCorners[2].x) / 2}
                    y2={(displayCorners[3].y + displayCorners[2].y) / 2}
                    stroke="rgba(235, 209, 154, 0.35)"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                  <line
                    x1={(displayCorners[0].x + displayCorners[3].x) / 2}
                    y1={(displayCorners[0].y + displayCorners[3].y) / 2}
                    x2={(displayCorners[1].x + displayCorners[2].x) / 2}
                    y2={(displayCorners[1].y + displayCorners[2].y) / 2}
                    stroke="rgba(235, 209, 154, 0.35)"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                </>
              )}

              <polygon
                points={polygonPoints}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
            </svg>
          )}

          {/* 4 draggable corner handles with generous 56x56 touch hit targets */}
          {displayCorners &&
            displayCorners.map((pt, index) => {
              const isActive = activeCorner === index;
              return (
                <div
                  key={CORNER_LABELS[index]}
                  role="slider"
                  tabIndex={0}
                  aria-label={`Угол ${CORNER_LABELS[index]}`}
                  aria-valuetext={`${Math.round(corners?.[index].x ?? 0)}, ${Math.round(corners?.[index].y ?? 0)}`}
                  onPointerDown={(e) => handlePointerDown(index, e)}
                  onPointerMove={(e) => handlePointerMove(index, e)}
                  onPointerUp={(e) => handlePointerEnd(index, e)}
                  onPointerCancel={(e) => handlePointerEnd(index, e)}
                  style={{
                    left: `${pt.x}px`,
                    top: `${pt.y}px`,
                  }}
                  className="absolute z-10 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border-2 shadow-[0_2px_10px_rgba(0,0,0,0.75)] transition-transform ${
                      isActive
                        ? 'scale-125 border-[#ebd19a] bg-[#ebd19a]/30'
                        : isConvex
                          ? 'border-[#ebd19a] bg-[#1c1012]/80'
                          : 'border-[#ef6b6b] bg-[#3a1212]/85'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isConvex ? 'bg-[#f6efe4]' : 'bg-[#ef6b6b]'
                      }`}
                    />
                  </span>
                </div>
              );
            })}

          {/* Magnifying loupe during active drag */}
          {activeCorner !== null && (
            <div
              className={`pointer-events-none absolute top-3 z-20 overflow-hidden rounded-full border-2 border-[#ebd19a] bg-[#141518] shadow-[0_10px_28px_rgba(0,0,0,0.75)] ${
                loupeOnRight ? 'right-3' : 'left-3'
              }`}
              style={{ width: LOUPE_SIZE, height: LOUPE_SIZE }}
            >
              <canvas
                ref={loupeCanvasRef}
                className="h-full w-full"
              />
              <span className="absolute inset-x-0 bottom-1 text-center text-[9px] font-bold tracking-wider text-[#ebd19a] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {CORNER_LABELS[activeCorner]}
              </span>
            </div>
          )}

          {/* Non-convex warning pill */}
          {corners && !isConvex && (
            <div className="pointer-events-none absolute inset-x-4 bottom-3 z-20 rounded-xl border border-[#ef6b6b]/50 bg-[#3a1214]/92 px-3 py-2 text-center text-xs font-medium text-[#ffd4d4] backdrop-blur-sm">
              Углы не должны пересекаться — расставьте их по краям книги
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="absolute inset-x-4 bottom-3 z-20 rounded-xl border border-[#ef6b6b]/50 bg-[#3a1214]/95 px-3 py-2 text-center text-xs font-medium text-[#ffd4d4]">
              {error}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <footer
          className="z-20 flex items-center gap-3 border-t border-white/10 bg-[#18191d]/95 px-4 pt-3.5"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onRetake}
            disabled={isProcessing}
            className="flex-1 rounded-2xl border border-white/15 bg-white/8 px-4 py-3.5 text-sm font-semibold text-[#f2ece2] transition-colors hover:bg-white/14 disabled:opacity-45"
          >
            Переснять
          </button>

          <button
            type="button"
            onClick={() => void handleDone()}
            disabled={!corners || !isConvex || isProcessing}
            className="flex flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-[#d9b26f] px-4 py-3.5 text-sm font-semibold text-[#1d090d] shadow-[0_6px_18px_rgba(217,178,111,0.28)] transition-colors hover:bg-[#ebd19a] disabled:opacity-45"
          >
            {isProcessing ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#1d090d]/30 border-t-[#1d090d]" />
                Выравниваю…
              </>
            ) : (
              <>
                <Check className="h-4.5 w-4.5" strokeWidth={2.5} />
                Готово
              </>
            )}
          </button>
        </footer>
      </div>
    </div>
  );
}
