import React, { useRef, useState } from 'react';
import { Archive, Tag, Upload } from 'lucide-react';
import {
  exportZipArchive,
  parseImportedBackupFile
} from '../lib/backup';
import { AppSettings, BubbleTag, NoteEntry } from '../types';

interface Props {
  notes: NoteEntry[];
  tags: BubbleTag[];
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenTagManager: () => void;
  onImportData: (payload: {
    notes: NoteEntry[];
    tags: BubbleTag[];
  }) => Promise<void>;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const SettingsSheet: React.FC<Props> = ({
  notes,
  tags,
  settings,
  onUpdateSettings,
  onOpenTagManager,
  onImportData,
  onToast,
  onClose
}) => {
  const [busy, setBusy] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);

  const handleExportZip = async () => {
    setBusy(true);
    try {
      await exportZipArchive(notes, tags, []);
      onToast('已导出备份');
    } catch {
      onToast('导出失败');
    } finally {
      setBusy(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const parsed = await parseImportedBackupFile(file);
      await onImportData(parsed);
      onToast(`已恢复 ${parsed.notes.length} 条`);
    } catch {
      onToast('备份文件无效');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <>
      <div className="sheet-header">
          <span className="sheet-title">设置</span>
          <button type="button" className="sheet-save-btn" onClick={onClose}>
            完成
          </button>
        </div>

        <div className="sheet-body">
          <div className="settings-group">
            <div className="settings-row">
              <span>外观</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {(
                  [
                    { key: 'light', label: '浅色' },
                    { key: 'dark', label: '深色' }
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`preset-chip ${
                      settings.theme === item.key ? 'active' : ''
                    }`}
                    onClick={() =>
                      onUpdateSettings({ ...settings, theme: item.key })
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-row">
              <span>界面尺寸</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {(
                  [
                    { key: 'regular', label: '常规版' },
                    { key: 'se', label: 'iPhone SE' }
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`preset-chip ${
                      (settings.layoutMode || 'regular') === item.key
                        ? 'active'
                        : ''
                    }`}
                    onClick={() =>
                      onUpdateSettings({ ...settings, layoutMode: item.key })
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="settings-row"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                onClose();
                onOpenTagManager();
              }}
            >
              <span>气泡标签</span>
              <Tag size={17} color="var(--ink-secondary)" />
            </div>
          </div>

          <div className="settings-group">
            <div
              className="settings-row"
              style={{ cursor: 'pointer' }}
              onClick={busy ? undefined : handleExportZip}
            >
              <span>导出备份（ZIP）</span>
              <Archive size={17} color="var(--ink-secondary)" />
            </div>

            <div
              className="settings-row"
              style={{ cursor: 'pointer' }}
              onClick={() => importRef.current?.click()}
            >
              <span>恢复备份</span>
              <Upload size={17} color="var(--ink-secondary)" />
            </div>

            <input
              ref={importRef}
              type="file"
              accept=".zip,.json"
              style={{ display: 'none' }}
              onChange={handleFileImport}
            />
          </div>
        </div>
    </>
  );
};
