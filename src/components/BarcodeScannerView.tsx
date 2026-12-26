import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { AlertCircle, Flashlight, FlashlightOff, Image as ImageIcon, Loader2, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { setTorchEnabled, supportsTorch } from '../lib/cameraTorch';
import { isValidIsbn13 } from '../services/bookLookup';

interface BarcodeScannerViewProps {
  onIsbnDetected: (isbn: string) => void;
  onOpenSearch: () => void;
  onClose: () => void;
}

function createIsbnReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints);
}

function describeCameraError(err: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Камера работает только по HTTPS или на localhost. Загрузите фото штрихкода или введите ISBN вручную.';
  }
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Доступ к камере запрещён. Вы можете загрузить фото штрихкода или ввести ISBN вручную.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'Камера не найдена. Загрузите фото штрихкода с ПК или введите ISBN вручную.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Камера занята другим приложением. Загрузите фото штрихкода или введите ISBN вручную.';
    }
  }
  return 'Не удалось запустить камеру. Загрузите фото штрихкода или введите ISBN вручную.';
}

export function BarcodeScannerView({
  onIsbnDetected,
  onOpenSearch,
  onClose,
}: BarcodeScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const detectedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraStatus, setCameraStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [isDecodingPhoto, setIsDecodingPhoto] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const stopScanner = useCallback(() => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Ignore stop errors if already released
      }
      controlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  useEffect(() => {
    let active = true;
    detectedRef.current = false;

    async function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (active) {
          setCameraStatus('error');
          setCameraError(
            'Браузер не поддерживает доступ к камере. Загрузите фото штрихкода или введите ISBN.',
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        const reader = createIsbnReader();
        const controls = await reader.decodeFromStream(stream, video, (result) => {
          if (!active || detectedRef.current || !result) return;
          const code = result.getText().replace(/[\s-]/g, '');
          if (isValidIsbn13(code)) {
            detectedRef.current = true;
            stopScanner();
            onIsbnDetected(code);
          } else if (/^\d{13}$/.test(code)) {
            setScanNotice(
              `Штрихкод ${code} не похож на ISBN (должен начинаться с 978 или 979).`,
            );
          }
        });

        if (!active) {
          controls.stop();
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        controlsRef.current = controls;
        setTorchSupported(supportsTorch(stream));
        setCameraStatus('ready');
      } catch (err) {
        if (active) {
          setCameraStatus('error');
          setCameraError(describeCameraError(err));
        }
      }
    }

    void start();

    return () => {
      active = false;
      stopScanner();
    };
  }, [onIsbnDetected, stopScanner]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopScanner();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, stopScanner]);

  const handleToggleTorch = async () => {
    const next = !torchOn;
    const ok = await setTorchEnabled(streamRef.current, next);
    if (ok) {
      setTorchOn(next);
    }
  };

  const handleClose = () => {
    stopScanner();
    onClose();
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanNotice(null);
    setIsDecodingPhoto(true);
    const url = URL.createObjectURL(file);
    try {
      const reader = createIsbnReader();
      const result = await reader.decodeFromImageUrl(url);
      const code = result.getText().replace(/[\s-]/g, '');

      if (isValidIsbn13(code)) {
        detectedRef.current = true;
        stopScanner();
        onIsbnDetected(code);
      } else {
        setScanNotice(
          `Найден штрихкод ${code}, но это не ISBN (нужен EAN-13 с префиксом 978 или 979).`,
        );
      }
    } catch {
      setScanNotice(
        'Штрихкод на фото не распознан. Попробуйте более чёткий снимок или введите ISBN вручную.',
      );
    } finally {
      URL.revokeObjectURL(url);
      setIsDecodingPhoto(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Сканер штрихкода ISBN"
      className="animate-fade-in fixed inset-0 z-50 flex justify-center bg-black"
    >
      <div className="relative flex h-[100dvh] w-full max-w-[460px] flex-col overflow-hidden bg-[#0e0f11]">
        {/* Header */}
        <header
          className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pb-3"
          style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
        >
          <button
            type="button"
            onClick={handleClose}
            aria-label="Закрыть сканер"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-[#f5efe6] backdrop-blur-sm hover:bg-black/75"
          >
            <X className="h-5 w-5" />
          </button>

          <span className="rounded-full border border-[#d9b26f]/40 bg-black/60 px-3.5 py-1.5 text-xs font-semibold text-[#ebd19a] backdrop-blur-sm">
            Сканер ISBN (EAN-13)
          </span>

          {torchSupported && cameraStatus === 'ready' ? (
            <button
              type="button"
              onClick={() => void handleToggleTorch()}
              aria-label={torchOn ? 'Выключить фонарик' : 'Включить фонарик'}
              aria-pressed={torchOn}
              className={`flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-sm transition-colors ${
                torchOn
                  ? 'border-[#ebd19a] bg-[#d9b26f] text-[#1d090d]'
                  : 'border-white/15 bg-black/55 text-[#f5efe6] hover:bg-black/75'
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

        {/* Video viewport */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover transition-opacity duration-200 ${
              cameraStatus === 'ready' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Barcode viewfinder reticle */}
          {cameraStatus === 'ready' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-7">
              <div className="relative h-[168px] w-full max-w-[300px] rounded-2xl border-2 border-[#ebd19a]/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.54)]">
                <span className="absolute -top-[2px] -left-[2px] h-6 w-6 rounded-tl-2xl border-t-[4px] border-l-[4px] border-[#ebd19a]" />
                <span className="absolute -top-[2px] -right-[2px] h-6 w-6 rounded-tr-2xl border-t-[4px] border-r-[4px] border-[#ebd19a]" />
                <span className="absolute -bottom-[2px] -left-[2px] h-6 w-6 rounded-bl-2xl border-b-[4px] border-l-[4px] border-[#ebd19a]" />
                <span className="absolute -bottom-[2px] -right-[2px] h-6 w-6 rounded-br-2xl border-b-[4px] border-r-[4px] border-[#ebd19a]" />
                <span className="absolute inset-x-4 top-1/2 h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-[#ebd19a] to-transparent opacity-80" />
              </div>

              <p className="relative z-10 mt-5 rounded-full bg-black/65 px-3.5 py-1.5 text-center text-xs font-medium text-[#f2e8da] backdrop-blur-sm">
                Наведите рамку на штрихкод ISBN (978 / 979)
              </p>
            </div>
          )}

          {cameraStatus === 'loading' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-[#ebd19a]" />
              <p className="text-sm text-[#e6dcd0]">Запускаем камеру…</p>
            </div>
          )}

          {cameraStatus === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#d9b26f]/30 bg-[#2b1015] text-[#ebd19a]">
                <AlertCircle className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-serif text-2xl font-bold text-[#f6efe4]">
                Камера недоступна
              </h3>
              <p className="mt-2 max-w-[300px] text-sm leading-relaxed text-[#cfc3b8]">
                {cameraError}
              </p>
            </div>
          )}

          {scanNotice && (
            <div className="absolute inset-x-4 bottom-4 z-20 rounded-xl border border-[#ebd19a]/40 bg-[#261216]/95 px-3.5 py-2.5 text-center text-xs font-medium text-[#f6e4c4] shadow-lg backdrop-blur-sm">
              {scanNotice}
            </div>
          )}
        </div>

        {/* Footer controls */}
        <footer
          className="z-20 space-y-2.5 border-t border-white/10 bg-[#141518]/96 px-4 pt-3.5"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isDecodingPhoto}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#d9b26f] px-4 py-3.5 text-sm font-semibold text-[#1d090d] transition-colors hover:bg-[#ebd19a] disabled:opacity-55"
          >
            {isDecodingPhoto ? (
              <>
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
                Распознаю штрихкод…
              </>
            ) : (
              <>
                <ImageIcon className="h-4.5 w-4.5" />
                Загрузить фото штрихкода
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              stopScanner();
              onOpenSearch();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/6 px-4 py-3 text-xs font-semibold text-[#f2ece2] transition-colors hover:bg-white/12"
          >
            <Search className="h-4 w-4 text-[#ebd19a]" />
            Ввести ISBN или название вручную
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhotoUpload(e)}
            className="hidden"
          />
        </footer>
      </div>
    </div>
  );
}
