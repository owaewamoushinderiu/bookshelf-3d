import { AlertCircle, Camera, Flashlight, FlashlightOff, Image as ImageIcon, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { setTorchEnabled, supportsTorch } from '../lib/cameraTorch';
import { TEXTURE_SIDE_LABELS, type TextureSide } from '../lib/perspective';

interface CameraCaptureViewProps {
  side: TextureSide;
  onCaptured: (blob: Blob) => void;
  onPickGalleryFile: (file: File) => void;
  onClose: () => void;
}

function describeCameraError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Камера работает только по защищённому соединению (HTTPS или localhost). Выберите фото из галереи.';
  }
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Доступ к камере запрещён. Разрешите его в настройках браузера или выберите фото из галереи.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'Камера на устройстве не найдена. Выберите готовое фото из галереи.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Камера занята другим приложением. Закройте его или выберите фото из галереи.';
    }
  }
  return 'Не удалось запустить камеру. Вы можете выбрать фото из галереи.';
}

export function CameraCaptureView({
  side,
  onCaptured,
  onPickGalleryFile,
  onClose,
}: CameraCaptureViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video && video.srcObject) {
      video.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  useEffect(() => {
    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (active) {
          setStatus('error');
          setErrorMessage(
            'Браузер не поддерживает доступ к камере. Выберите фото из галереи.',
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        // If closed while permission prompt was open, stop tracks immediately
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        if (active) {
          setTorchSupported(supportsTorch(stream));
          setStatus('ready');
        }
      } catch (err) {
        if (active) {
          setStatus('error');
          setErrorMessage(describeCameraError(err));
        }
      }
    }

    void startCamera();

    return () => {
      active = false;
      stopStream();
    };
  }, [stopStream]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopStream();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, stopStream]);

  const handleToggleTorch = async () => {
    const next = !torchOn;
    const ok = await setTorchEnabled(streamRef.current, next);
    if (ok) {
      setTorchOn(next);
    }
  };

  const handleClose = () => {
    stopStream();
    onClose();
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0 || isCapturing) {
      return;
    }

    setIsCapturing(true);
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setIsCapturing(false);
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Release camera immediately once the frame is captured on canvas
    stopStream();

    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        setIsCapturing(false);
        if (blob) {
          onCaptured(blob);
        } else {
          setStatus('error');
          setErrorMessage('Не удалось сохранить кадр с камеры. Попробуйте выбрать фото из галереи.');
        }
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleGalleryChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      stopStream();
      onPickGalleryFile(file);
    }
  };

  const isSpine = side === 'spine';
  const guideHint =
    side === 'spine'
      ? 'Расположите корешок внутри вертикальной рамки'
      : side === 'cover'
        ? 'Расположите обложку внутри рамки'
        : 'Расположите заднюю обложку внутри рамки';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Камера: ${TEXTURE_SIDE_LABELS[side]}`}
      className="animate-fade-in fixed inset-0 z-[70] flex justify-center bg-black"
    >
      <div className="relative flex h-[100dvh] w-full max-w-[460px] flex-col overflow-hidden bg-[#0e0f11]">
        {/* Top bar */}
        <header
          className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pb-3"
          style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
        >
          <button
            type="button"
            onClick={handleClose}
            aria-label="Закрыть камеру"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/50 text-[#f5efe6] backdrop-blur-sm transition-colors hover:bg-black/70"
          >
            <X className="h-5 w-5" />
          </button>

          <span className="rounded-full border border-[#d9b26f]/40 bg-black/55 px-3.5 py-1.5 text-xs font-semibold text-[#ebd19a] backdrop-blur-sm">
            {TEXTURE_SIDE_LABELS[side]}
          </span>

          {torchSupported && status === 'ready' ? (
            <button
              type="button"
              onClick={() => void handleToggleTorch()}
              aria-label={torchOn ? 'Выключить фонарик' : 'Включить фонарик'}
              aria-pressed={torchOn}
              className={`flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-sm transition-colors ${
                torchOn
                  ? 'border-[#ebd19a] bg-[#d9b26f] text-[#1d090d]'
                  : 'border-white/15 bg-black/50 text-[#f5efe6] hover:bg-black/70'
              }`}
            >
              {torchOn ? (
                <Flashlight className="h-5 w-5" />
              ) : (
                <FlashlightOff className="h-5 w-5" />
              )}
            </button>
          ) : (
            <div className="h-10 w-10" aria-hidden="true" />
          )}
        </header>

        {/* Camera viewport */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover transition-opacity duration-200 ${
              status === 'ready' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Dashed alignment guide overlay */}
          {status === 'ready' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6">
              <div
                className={
                  isSpine
                    ? 'relative h-[68%] aspect-[1/4.2] max-w-[34%] rounded-xl border-2 border-dashed border-[#ebd19a]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.48)]'
                    : 'relative w-[76%] aspect-[2/3] max-h-[68%] rounded-xl border-2 border-dashed border-[#ebd19a]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.48)]'
                }
              >
                {/* Corner L-brackets for crisp visual alignment */}
                <span className="absolute -top-[2px] -left-[2px] h-5 w-5 rounded-tl-xl border-t-[3px] border-l-[3px] border-[#ebd19a]" />
                <span className="absolute -top-[2px] -right-[2px] h-5 w-5 rounded-tr-xl border-t-[3px] border-r-[3px] border-[#ebd19a]" />
                <span className="absolute -bottom-[2px] -left-[2px] h-5 w-5 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#ebd19a]" />
                <span className="absolute -bottom-[2px] -right-[2px] h-5 w-5 rounded-br-xl border-b-[3px] border-r-[3px] border-[#ebd19a]" />
              </div>

              <p className="relative z-10 mt-5 rounded-full bg-black/60 px-3.5 py-1.5 text-center text-xs font-medium text-[#f2e8da] backdrop-blur-sm">
                {guideHint}
              </p>
            </div>
          )}

          {/* Loading state */}
          {status === 'loading' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#ebd19a]" />
              <p className="text-sm text-[#e6dcd0]">Подключаем камеру…</p>
            </div>
          )}

          {/* Fallback when camera unavailable or denied */}
          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#d9b26f]/30 bg-[#2b1015] text-[#ebd19a]">
                <AlertCircle className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-serif text-2xl font-bold text-[#f6efe4]">
                Камера недоступна
              </h3>
              <p className="mt-2 max-w-[300px] text-sm leading-relaxed text-[#cfc3b8]">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-6 flex items-center gap-2 rounded-2xl bg-[#d9b26f] px-5 py-3.5 text-sm font-semibold text-[#1e0a0e] transition-colors hover:bg-[#ebd19a]"
              >
                <ImageIcon className="h-4.5 w-4.5" />
                Выбрать из галереи
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="mt-3 px-4 py-2 text-xs font-semibold text-[#c7b8ab] underline underline-offset-4"
              >
                Назад к карточке
              </button>
            </div>
          )}
        </div>

        {/* Bottom shutter bar */}
        <footer
          className="relative z-20 flex items-center justify-between bg-[#121316]/95 px-6 pt-4"
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-12 w-12 flex-col items-center justify-center rounded-2xl border border-white/15 bg-white/8 text-[#f2ece2] transition-colors hover:bg-white/15"
            aria-label="Выбрать из галереи"
          >
            <ImageIcon className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={handleCapture}
            disabled={status !== 'ready' || isCapturing}
            aria-label="Сделать снимок"
            className="flex h-[70px] w-[70px] items-center justify-center rounded-full border-[3px] border-[#ebd19a] p-1 transition-transform active:scale-95 disabled:opacity-35"
          >
            <span className="flex h-full w-full items-center justify-center rounded-full bg-[#f6efe4] text-[#1d0a0e]">
              <Camera className="h-6 w-6" />
            </span>
          </button>

          <div className="h-12 w-12" aria-hidden="true" />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleGalleryChange}
            className="hidden"
          />
        </footer>
      </div>
    </div>
  );
}
