import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileJson,
  HardDriveDownload,
  Upload,
  X,
} from 'lucide-react';
import type { GitRepoState } from '../engine/types';
import { useI18n } from '../i18n/I18nContext';
import { CAMPAIGN_LEVELS } from '../levels';
import {
  createProgressSaveData,
  makeSaveFilename,
  parseProgressSave,
  serializeProgressSave,
} from '../utils/progressIO';
import type { ProgressSaveData } from '../utils/progressIO';

interface ProgressSyncModalProps {
  currentLevelId: number;
  completedLevels: number[];
  repoState: GitRepoState;
  commandHistory: string[];
  onImport: (
    data: ProgressSaveData,
    options: { mode: 'merge' | 'overwrite'; restoreSession: boolean },
  ) => void;
  onClose: () => void;
}

export function ProgressSyncModal({
  currentLevelId,
  completedLevels,
  repoState,
  commandHistory,
  onImport,
  onClose,
}: ProgressSyncModalProps) {
  const { lang, tr } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [includeSession, setIncludeSession] = useState(true);
  const [copied, setCopied] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'overwrite'>('merge');
  const [restoreSession, setRestoreSession] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const totalLevels = CAMPAIGN_LEVELS.length;
  const sortedCompleted = [...completedLevels]
    .filter((id) => id >= 1 && id <= totalLevels)
    .sort((a, b) => a - b);

  const buildSaveJson = () => {
    const save = createProgressSaveData({
      lang,
      currentLevelId,
      completedLevels: sortedCompleted,
      repoState,
      commandHistory,
      includeActiveSession: includeSession,
    });
    return serializeProgressSave(save);
  };

  const handleDownload = () => {
    const json = buildSaveJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = makeSaveFilename();
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setFeedback({
      type: 'success',
      text: tr(
        `已导出存档文件（包含 ${sortedCompleted.length}/${totalLevels} 关通关记录）。`,
        `Exported save file (${sortedCompleted.length}/${totalLevels} levels cleared).`,
      ),
    });
  };

  const handleCopyJson = async () => {
    const json = buildSaveJson();
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      setFeedback({
        type: 'success',
        text: tr(
          '已复制存档 JSON 到剪贴板，可粘贴保存至备忘录或跨设备导入。',
          'Copied save JSON to clipboard. Paste it into Notes or another device to restore!',
        ),
      });
    } catch {
      setPasteText(json);
      setFeedback({
        type: 'error',
        text: tr(
          '浏览器限制了自动复制，已将存档 JSON 填入下方输入框，请手动全选复制。',
          'Clipboard access blocked—save JSON placed in the box below for manual copying.',
        ),
      });
    }
  };

  const processImportJson = (rawText: string) => {
    const parsed = parseProgressSave(rawText);
    if (!parsed.ok) {
      setFeedback({
        type: 'error',
        text: lang === 'en' ? parsed.errorEn : parsed.errorZh,
      });
      return;
    }

    const shouldRestore = restoreSession && Boolean(parsed.data.activeSession);
    onImport(parsed.data, { mode: importMode, restoreSession: shouldRestore });
    setPasteText('');
    setFeedback({
      type: 'success',
      text: tr(
        `读取成功！已${importMode === 'merge' ? '合并' : '覆盖'}导入 ${parsed.data.completedLevels.length} 关通关记录${shouldRestore ? '，并恢复了存档中的实时仓库状态' : ''}。`,
        `Success! ${importMode === 'merge' ? 'Merged' : 'Loaded'} ${parsed.data.completedLevels.length} cleared level(s)${shouldRestore ? ' and restored saved repository snapshot' : ''}.`,
      ),
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      processImportJson(content);
    };
    reader.onerror = () => {
      setFeedback({
        type: 'error',
        text: tr('读取文件失败，请重试。', 'Failed to read file. Please try again.'),
      });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-sky-500/35 bg-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-sky-950/30 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <HardDriveDownload className="h-5 w-5 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-100">
                {tr('离线存档导出与读取', 'Offline Save Export & Import')}
              </h3>
              <p className="text-[11px] text-slate-400">
                {tr(
                  '无需服务器与账号，随时导出 JSON 备份或在电脑 / iPad / iPhone 间迁移通关进度',
                  'Serverless progress backup — export/import JSON across Desktop, iPad, and iPhone',
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          {/* Current Progress Overview */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                {tr('当前本地通关记录', 'Current Local Progress')}
              </span>
              <span className="font-mono font-bold text-emerald-300">
                {sortedCompleted.length} / {totalLevels}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CAMPAIGN_LEVELS.map((lvl) => {
                const done = sortedCompleted.includes(lvl.id);
                return (
                  <span
                    key={lvl.id}
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      done
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                        : 'bg-slate-900 text-slate-500 ring-1 ring-slate-800'
                    }`}
                  >
                    L{lvl.id}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs ring-1 ${
                feedback.type === 'success'
                  ? 'bg-emerald-950/40 text-emerald-200 ring-emerald-500/40'
                  : 'bg-rose-950/40 text-rose-200 ring-rose-500/40'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Export Card */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/65 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
              <Download className="h-4 w-4" />
              <span>{tr('1. 导出通关记录', '1. Export Progress')}</span>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSession}
                onChange={(e) => setIncludeSession(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-sky-500"
              />
              <span>
                {tr(
                  '同时打包当前所在关卡的实时仓库快照与命令历史',
                  'Also include active level repository snapshot & command history',
                )}
              </span>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 cursor-pointer touch-manipulation"
              >
                <FileJson className="h-4 w-4" />
                <span>{tr('下载 .json 存档文件', 'Download .json File')}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyJson}
                className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 ring-1 ring-slate-700 transition hover:bg-slate-700 cursor-pointer touch-manipulation"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4 text-sky-400" />
                )}
                <span>
                  {copied
                    ? tr('已复制到剪贴板', 'Copied to Clipboard')
                    : tr('复制存档 JSON 文本', 'Copy Save JSON')}
                </span>
              </button>
            </div>
          </div>

          {/* Import Card */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/65 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
              <Upload className="h-4 w-4" />
              <span>{tr('2. 读取 / 导入通关记录', '2. Import / Restore Progress')}</span>
            </div>

            {/* Import Mode Switch */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">{tr('导入方式：', 'Import mode:')}</span>
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ring-1 transition cursor-pointer ${
                  importMode === 'merge'
                    ? 'bg-emerald-500/20 text-emerald-200 ring-emerald-500/45'
                    : 'bg-slate-900 text-slate-400 ring-slate-800'
                }`}
              >
                {tr('合并到现有记录（推荐）', 'Merge with current (Safe)')}
              </button>
              <button
                type="button"
                onClick={() => setImportMode('overwrite')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ring-1 transition cursor-pointer ${
                  importMode === 'overwrite'
                    ? 'bg-amber-500/20 text-amber-200 ring-amber-500/45'
                    : 'bg-slate-900 text-slate-400 ring-slate-800'
                }`}
              >
                {tr('覆盖现有记录', 'Overwrite current')}
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={restoreSession}
                onChange={(e) => setRestoreSession(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-emerald-500"
              />
              <span>
                {tr(
                  '若存档包含实时仓库快照，则同时恢复到该关卡现场（默认仅更新通关记录，保留当前操作）',
                  'Also restore saved active repository snapshot if present (off = keep current workspace)',
                )}
              </span>
            </label>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3.5 py-2 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-500/40 transition hover:bg-emerald-500/30 cursor-pointer touch-manipulation"
              >
                <Upload className="h-4 w-4" />
                <span>{tr('从本地选择 .json 文件读取', 'Choose .json Save File')}</span>
              </button>
            </div>

            {/* Paste JSON Fallback (especially friendly on iPhone/iPad) */}
            <div className="space-y-2 pt-1">
              <label htmlFor="paste-save-json" className="block text-[11px] text-slate-400">
                {tr(
                  '或者直接粘贴导出的 JSON 文本：',
                  'Or paste exported save JSON directly:',
                )}
              </label>
              <textarea
                id="paste-save-json"
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                spellCheck={false}
                placeholder='{"app":"GitCraft","schemaVersion":1,"completedLevels":[1,2,3]}'
                className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 font-mono text-base text-slate-100 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none sm:text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={() => processImportJson(pasteText)}
                  className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer touch-manipulation"
                >
                  {tr('校验并读取粘贴的存档', 'Validate & Import JSON')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
