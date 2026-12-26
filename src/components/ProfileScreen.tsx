import {
  CheckCircle2,
  Database,
  Download,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { resetToInitialSeed } from '../db/seed';
import {
  BACKUP_FORMAT_VERSION,
  exportLibraryToJson,
  formatBytesRu,
  getStorageUsage,
  parseBackupFile,
  replaceLibraryWithBackup,
  type ParsedBackup,
  type StorageUsageInfo,
} from '../lib/backup';
import { formatBookCount } from '../lib/format';
import type { Book } from '../types/book';

interface ProfileScreenProps {
  books: Book[];
}

export function ProfileScreen({ books }: ProfileScreenProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageUsageInfo | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isParsingImport, setIsParsingImport] = useState(false);
  const [pendingImport, setPendingImport] = useState<ParsedBackup | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    null,
  );

  const refreshStorage = async () => {
    const info = await getStorageUsage();
    setStorageInfo(info);
  };

  useEffect(() => {
    void refreshStorage();
  }, [books.length]);

  const handleExport = async () => {
    setNotice(null);
    setIsExporting(true);
    try {
      const { bookCount, filename } = await exportLibraryToJson();
      setNotice({
        kind: 'ok',
        text: `Экспортировано ${formatBookCount(bookCount)} в файл ${filename}.`,
      });
    } catch (err) {
      console.error('Export failed:', err);
      setNotice({
        kind: 'error',
        text: 'Не удалось создать резервную копию. Попробуйте ещё раз.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setNotice(null);
    setIsParsingImport(true);
    try {
      const parsed = await parseBackupFile(file);
      setPendingImport(parsed);
    } catch (err) {
      setNotice({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Не удалось прочитать файл резервной копии.',
      });
    } finally {
      setIsParsingImport(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setIsImporting(true);
    setNotice(null);
    try {
      await replaceLibraryWithBackup(pendingImport.books);
      setNotice({
        kind: 'ok',
        text: `Импортировано ${formatBookCount(pendingImport.books.length)} из резервной копии.`,
      });
      setPendingImport(null);
      await refreshStorage();
    } catch (err) {
      console.error('Import failed:', err);
      setNotice({
        kind: 'error',
        text: 'Не удалось импортировать резервную копию в IndexedDB.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmReset = async () => {
    setIsResetting(true);
    setNotice(null);
    try {
      const count = await resetToInitialSeed();
      setConfirmReset(false);
      setNotice({
        kind: 'ok',
        text: `Библиотека сброшена — восстановлено ${formatBookCount(count)}.`,
      });
      await refreshStorage();
    } catch (err) {
      console.error('Reset failed:', err);
      setNotice({
        kind: 'error',
        text: 'Не удалось сбросить библиотеку.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  const usagePercent =
    storageInfo?.usageBytes != null &&
    storageInfo?.quotaBytes != null &&
    storageInfo.quotaBytes > 0
      ? Math.min(100, Math.max(1, Math.round((storageInfo.usageBytes / storageInfo.quotaBytes) * 100)))
      : null;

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
          Профиль
        </h1>
      </header>

      <div className="space-y-4 px-4 pt-4">
        {notice && (
          <div
            role="status"
            className={`animate-fade-in flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs leading-relaxed ${
              notice.kind === 'ok'
                ? 'border-[#5ba97d]/45 bg-[#15291e]/90 text-[#b7e4c9]'
                : 'border-[#ef6b6b]/45 bg-[#331316]/90 text-[#ffd2d2]'
            }`}
          >
            {notice.kind === 'ok' && (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#72c796]" />
            )}
            <span className="flex-1">{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Скрыть уведомление"
              className="shrink-0 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Storage info card */}
        <section className="rounded-2xl border border-[#d9b26f]/20 bg-[#210a0f]/86 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.4)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d9b26f]/15 text-[#ebd19a]">
              <Database className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-[20px] font-bold leading-tight text-[#f6efe4]">
                Локальное хранилище
              </h2>
              <p className="text-xs text-[#cbb6a8]">
                IndexedDB · {formatBookCount(books.length)} на этом устройстве
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-white/8 bg-[#140609]/80 p-3">
            {storageInfo === null ? (
              <p className="text-xs text-[#b99f91]">Оцениваем занятое место…</p>
            ) : storageInfo.supported && storageInfo.usageBytes != null ? (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-[#cbb6a8]">Занято примерно</span>
                  <span className="font-semibold text-[#ebd19a]">
                    {formatBytesRu(storageInfo.usageBytes)}
                    {storageInfo.quotaBytes != null && (
                      <span className="ml-1 text-[11px] font-normal text-[#b99f91]">
                        из {formatBytesRu(storageInfo.quotaBytes)}
                      </span>
                    )}
                  </span>
                </div>
                {usagePercent !== null && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      style={{ width: `${usagePercent}%` }}
                      className="h-full rounded-full bg-[#d9b26f]"
                    />
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-[#b99f91]">
                Браузер не предоставляет оценку размера хранилища.
              </p>
            )}
          </div>
        </section>

        {/* Backup export/import card */}
        <section className="rounded-2xl border border-[#d9b26f]/20 bg-[#210a0f]/86 p-4 shadow-[0_12px_28px_rgba(0,0,0,0.4)]">
          <h2 className="font-serif text-[21px] font-bold text-[#f6efe4]">
            Резервная копия (JSON)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#cbb6a8]">
            Все книги вместе со сжатыми обложками и корешками сохраняются в один JSON-файл (версия формата v{BACKUP_FORMAT_VERSION}).
          </p>

          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={isExporting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#d9b26f] px-4 py-3 text-sm font-semibold text-[#1e0a0e] transition-colors hover:bg-[#ebd19a] disabled:opacity-60"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  Подготовка файла…
                </>
              ) : (
                <>
                  <Download className="h-4.5 w-4.5" />
                  Экспортировать в JSON
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsingImport || isImporting}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#d9b26f]/35 bg-[#17060a]/75 px-4 py-3 text-sm font-semibold text-[#f3e5cf] transition-colors hover:border-[#ebd19a]/60 disabled:opacity-60"
            >
              {isParsingImport ? (
                <>
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  Читаю файл…
                </>
              ) : (
                <>
                  <Upload className="h-4.5 w-4.5 text-[#ebd19a]" />
                  Импортировать из JSON
                </>
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleSelectImportFile(e)}
              className="hidden"
            />
          </div>
        </section>

        {/* Danger zone: reset */}
        <section className="rounded-2xl border border-[#d67b7b]/25 bg-[#240b10]/85 p-4">
          <h2 className="font-serif text-[20px] font-bold text-[#f6efe4]">
            Сброс библиотеки
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#cbb6a8]">
            Удалит все текущие книги и добавленные фотографии, затем вернёт стартовый набор тестовых книг.
          </p>

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#e07979]/40 bg-[#40161a]/80 px-4 py-2.5 text-sm font-semibold text-[#ffd0d0] transition-colors hover:bg-[#521d22]"
          >
            <RotateCcw className="h-4 w-4" />
            Сбросить к тестовым книгам
          </button>
        </section>

        <p className="pb-2 text-center text-[11px] text-[#b99f91]/55">
          BookShelf 3D · MVP без бэкенда и подписок
        </p>
      </div>

      {/* Confirm import modal */}
      {pendingImport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Подтвердить импорт"
          className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
          onClick={() => !isImporting && setPendingImport(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[460px] rounded-t-[28px] bg-[#f6efe4] px-5 pt-5 text-[#231412] shadow-2xl sm:rounded-3xl"
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
          >
            <h3 className="font-serif text-2xl font-bold">Импортировать копию?</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5c433b]">
              Текущие книги ({formatBookCount(books.length)}) будут заменены данными из файла.
            </p>
            <div className="mt-3.5 space-y-1 rounded-xl bg-[#ebe1d2] p-3 text-xs text-[#4b312a]">
              <p>
                Книг в файле: <strong>{pendingImport.books.length}</strong>
              </p>
              <p>
                Сохранено изображений: <strong>{pendingImport.photoCount}</strong>
              </p>
              <p>
                Версия формата: <strong>v{pendingImport.version}</strong>
              </p>
              <p>
                Дата экспорта:{' '}
                <strong>
                  {new Date(pendingImport.exportedAt).toLocaleString('ru-RU')}
                </strong>
              </p>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                disabled={isImporting}
                className="flex-1 rounded-xl border border-[#cbbba8] bg-white/75 px-3 py-3 text-sm font-semibold text-[#4a322c]"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmImport()}
                disabled={isImporting}
                className="flex-1 rounded-xl bg-[#2c1217] px-3 py-3 text-sm font-semibold text-[#f7ecd9] disabled:opacity-60"
              >
                {isImporting ? 'Импортирую…' : 'Заменить и импортировать'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm reset modal */}
      {confirmReset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Подтвердить сброс"
          className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
          onClick={() => !isResetting && setConfirmReset(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-[460px] rounded-t-[28px] bg-[#f6efe4] px-5 pt-5 text-[#231412] shadow-2xl sm:rounded-3xl"
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
          >
            <h3 className="font-serif text-2xl font-bold">Сбросить библиотеку?</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5c433b]">
              Все ваши книги и фотографии на этом устройстве будут удалены и заменены стартовым набором из 10 тестовых книг. Перед сбросом можно экспортировать резервную копию.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                disabled={isResetting}
                className="flex-1 rounded-xl border border-[#cbbba8] bg-white/75 px-3 py-3 text-sm font-semibold text-[#4a322c]"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReset()}
                disabled={isResetting}
                className="flex-1 rounded-xl bg-[#9e2228] px-3 py-3 text-sm font-semibold text-white hover:bg-[#b52930] disabled:opacity-60"
              >
                {isResetting ? 'Сбрасываю…' : 'Сбросить'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
