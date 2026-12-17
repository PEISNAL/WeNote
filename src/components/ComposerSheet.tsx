import React, { useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Bell,
  Camera as CameraIcon,
  Check,
  FileText,
  Image as ImageIcon,
  ListOrdered,
  Mic,
  Plus,
  Share,
  SlidersHorizontal,
  Table,
  X
} from 'lucide-react';
import { shareNoteAsCardImage, shareNoteAsMarkdown } from '../lib/shareNote';
import {
  captureCameraPhoto,
  fileToCompressedImage,
  triggerHaptic
} from '../lib/nativeBridge';
import { TAG_TONE_META } from '../lib/db';
import {
  AppMode,
  BubbleTag,
  LabParamItem,
  LabStepItem,
  LabTableData,
  MediaAttachment,
  NoteEntry,
  StepColor
} from '../types';

export const STEP_COLORS: Array<{ key: StepColor; hex: string; label: string }> = [
  { key: 'ink', hex: '#18181A', label: '石墨' },
  { key: 'blue', hex: '#2B6CB0', label: '精蓝' },
  { key: 'green', hex: '#2F7D57', label: '松绿' },
  { key: 'amber', hex: '#C47D1A', label: '琥珀' },
  { key: 'red', hex: '#C84B31', label: '朱砂' },
  { key: 'purple', hex: '#7B5EA7', label: '暮紫' }
];
import { AudioCapsulePlayer } from './AudioCapsulePlayer';
import { VoiceRecorderBox } from './VoiceRecorderBox';

interface Props {
  initialMode: AppMode;
  editingNote: NoteEntry | null;
  tags: BubbleTag[];
  speechLang: string;
  hapticsEnabled: boolean;
  initialOpenVoice?: boolean;
  initialTodo?: boolean;
  onSave: (note: NoteEntry) => void;
  onCreateQuickTag: (name: string, mode: AppMode) => BubbleTag;
  onClose: () => void;
}

function toLocalDateTimeInput(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const ComposerSheet: React.FC<Props> = ({
  initialMode,
  editingNote,
  tags,
  speechLang,
  hapticsEnabled,
  initialOpenVoice = false,
  initialTodo = false,
  onSave,
  onCreateQuickTag,
  onClose
}) => {
  const [mode, setMode] = useState<AppMode>(editingNote?.mode || initialMode);
  const [experimentCode, setExperimentCode] = useState(
    editingNote?.experimentCode || ''
  );
  const [content, setContent] = useState(editingNote?.content || '');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(() => {
    if (editingNote) return editingNote.tagIds;
    if (initialTodo) {
      const todoTag = tags.find((t) => t.name === '待办');
      return todoTag ? [todoTag.id] : [];
    }
    return [];
  });
  const [isTodo, setIsTodo] = useState<boolean>(
    Boolean(editingNote?.isTodo) || initialTodo
  );
  const [remindAt, setRemindAt] = useState<number | undefined>(
    editingNote?.remindAt
  );
  const [attachments, setAttachments] = useState<MediaAttachment[]>(
    editingNote?.attachments || []
  );
  const [labParams, setLabParams] = useState<LabParamItem[]>(
    editingNote?.labParams || []
  );
  const [labTable, setLabTable] = useState<LabTableData | undefined>(
    editingNote?.labTable
  );
  const [labSteps, setLabSteps] = useState<LabStepItem[]>(
    editingNote?.labSteps || []
  );
  const [activeStepColor, setActiveStepColor] = useState<StepColor>('blue');

  // Panels open strictly on demand (no forced pre-filled clutter)
  const [showVoiceBox, setShowVoiceBox] = useState(initialOpenVoice);
  const [showReminderPanel, setShowReminderPanel] = useState(
    Boolean(editingNote?.remindAt) || initialTodo
  );
  const [showStepsEditor, setShowStepsEditor] = useState(
    Boolean(editingNote?.labSteps && editingNote.labSteps.length > 0)
  );
  const [showParamsEditor, setShowParamsEditor] = useState(
    Boolean(editingNote?.labParams && editingNote.labParams.length > 0)
  );
  const [showTableEditor, setShowTableEditor] = useState(
    Boolean(editingNote?.labTable && editingNote.labTable.rows.length > 0)
  );

  const [addingQuickTag, setAddingQuickTag] = useState(false);
  const [quickTagInput, setQuickTagInput] = useState('');
  const [shareMenuOpen, setShareMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleTags = tags.filter((t) => t.mode === mode || t.mode === 'both');
  const images = attachments.filter((a) => a.type === 'image');
  const audios = attachments.filter((a) => a.type === 'audio');

  const toggleTag = (tag: BubbleTag) => {
    triggerHaptic('selection', hapticsEnabled);
    setSelectedTagIds((prev) => {
      const exists = prev.includes(tag.id);
      const next = exists ? prev.filter((i) => i !== tag.id) : [...prev, tag.id];
      if (!exists && tag.name === '待办') {
        setIsTodo(true);
      }
      return next;
    });
  };

  const handleQuickTagCreate = () => {
    const trimmed = quickTagInput.trim();
    if (trimmed) {
      const created = onCreateQuickTag(trimmed, mode);
      setSelectedTagIds((prev) => [...prev, created.id]);
    }
    setQuickTagInput('');
    setAddingQuickTag(false);
  };

  const handleFilesChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const added: MediaAttachment[] = [];
    for (const file of files) {
      const compressed = await fileToCompressedImage(file);
      added.push({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'image',
        mimeType: 'image/jpeg',
        dataUrl: compressed,
        name: file.name,
        createdAt: Date.now()
      });
    }
    setAttachments((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const handleNativeCamera = async () => {
    const dataUrl = await captureCameraPhoto();
    if (dataUrl) {
      setAttachments((prev) => [
        ...prev,
        {
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: 'image',
          mimeType: 'image/jpeg',
          dataUrl,
          name: `拍照_${Date.now()}.jpg`,
          createdAt: Date.now()
        }
      ]);
    } else {
      fileInputRef.current?.click();
    }
  };

  const setQuickRemind = (minutesFromNow: number) => {
    triggerHaptic('light', hapticsEnabled);
    setIsTodo(true);
    setRemindAt(Date.now() + minutesFromNow * 60 * 1000);
  };

  const setTomorrowMorning = () => {
    triggerHaptic('light', hapticsEnabled);
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    setIsTodo(true);
    setRemindAt(d.getTime());
  };

  // Lab Colored Steps
  const toggleSteps = () => {
    if (!showStepsEditor) {
      setShowStepsEditor(true);
      if (labSteps.length === 0) {
        setLabSteps([
          { id: `ls-${Date.now()}`, text: '', color: activeStepColor, done: false }
        ]);
      }
    } else {
      setShowStepsEditor(false);
    }
  };

  const addLabStep = (colorOverride?: StepColor) => {
    const col = colorOverride || activeStepColor;
    setLabSteps((prev) => [
      ...prev,
      {
        id: `ls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        text: '',
        color: col,
        done: false
      }
    ]);
  };

  const cycleStepColor = (id: string) => {
    triggerHaptic('selection', hapticsEnabled);
    setLabSteps((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const idx = STEP_COLORS.findIndex((c) => c.key === s.color);
        const next = STEP_COLORS[(idx + 1) % STEP_COLORS.length].key;
        setActiveStepColor(next);
        return { ...s, color: next };
      })
    );
  };

  // Lab Params
  const toggleParams = () => {
    if (!showParamsEditor) {
      setShowParamsEditor(true);
      if (labParams.length === 0) {
        setLabParams([
          { id: `lp-${Date.now()}`, key: '', value: '', unit: '' }
        ]);
      }
    } else {
      setShowParamsEditor(false);
    }
  };

  const toggleTable = () => {
    if (!showTableEditor) {
      setShowTableEditor(true);
      if (!labTable) {
        setLabTable({
          id: `lt-${Date.now()}`,
          title: '',
          columns: ['时间', '数值', '备注'],
          rows: [
            ['', '', ''],
            ['', '', '']
          ]
        });
      }
    } else {
      setShowTableEditor(false);
    }
  };

  const cleanedParams = labParams.filter(
    (p) => p.key.trim() || p.value.trim()
  );
  const cleanedSteps = labSteps.filter((s) => s.text.trim().length > 0);
  const hasTableRows =
    showTableEditor &&
    labTable &&
    labTable.rows.some((r) => r.some((cell) => cell.trim() !== ''));

  const canSave =
    content.trim().length > 0 ||
    attachments.length > 0 ||
    cleanedParams.length > 0 ||
    cleanedSteps.length > 0 ||
    Boolean(hasTableRows);

  const buildEntrySnapshot = (): NoteEntry => {
    const now = Date.now();
    return {
      id:
        editingNote?.id ||
        `note-${now}-${Math.random().toString(36).slice(2, 7)}`,
      mode,
      experimentCode:
        mode === 'lab' && experimentCode.trim()
          ? experimentCode.trim()
          : undefined,
      content: content.trim(),
      tagIds: selectedTagIds,
      attachments,
      labParams: mode === 'lab' ? cleanedParams : [],
      labSteps: mode === 'lab' && cleanedSteps.length > 0 ? cleanedSteps : undefined,
      labTable:
        mode === 'lab' && hasTableRows && labTable
          ? {
              ...labTable,
              rows: labTable.rows.filter((r) =>
                r.some((cell) => cell.trim() !== '')
              )
            }
          : undefined,
      isTodo,
      todoDone: editingNote?.todoDone || false,
      remindAt: isTodo ? remindAt : undefined,
      reminded:
        remindAt && remindAt !== editingNote?.remindAt
          ? false
          : editingNote?.reminded || false,
      pinned: editingNote?.pinned || false,
      createdAt: editingNote?.createdAt || now,
      updatedAt: now
    };
  };

  const handleSave = () => {
    if (!canSave) return;
    triggerHaptic('medium', hapticsEnabled);
    onSave(buildEntrySnapshot());
  };

  const handleShareMd = async () => {
    setShareMenuOpen(false);
    if (!canSave) return;
    await shareNoteAsMarkdown(buildEntrySnapshot(), tags);
  };

  const handleShareCard = async () => {
    setShareMenuOpen(false);
    if (!canSave) return;
    await shareNoteAsCardImage(buildEntrySnapshot(), tags);
  };

  return (
    <>
      <div
        className="sheet-panel composer-card"
        onClick={() => shareMenuOpen && setShareMenuOpen(false)}
      >
        {/* Fixed Header */}
        <div className="sheet-header" style={{ position: 'relative' }}>
          <button
            type="button"
            className="circle-action-btn"
            onClick={() => {
              triggerHaptic('light', hapticsEnabled);
              onClose();
            }}
            aria-label="关闭"
          >
            <X size={17} strokeWidth={2.1} />
          </button>

          <div className="segmented-control" style={{ minWidth: 136 }}>
            <div
              className={`segmented-thumb ${mode === 'lab' ? 'is-lab' : ''}`}
            />
            <button
              type="button"
              className={`segmented-btn ${mode === 'daily' ? 'active' : ''}`}
              onClick={() => setMode('daily')}
            >
              日常
            </button>
            <button
              type="button"
              className={`segmented-btn ${mode === 'lab' ? 'active' : ''}`}
              onClick={() => setMode('lab')}
            >
              实验室
            </button>
          </div>

          <button
            type="button"
            className="circle-action-btn"
            disabled={!canSave}
            style={{ opacity: canSave ? 1 : 0.34 }}
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('light', hapticsEnabled);
              setShareMenuOpen((v) => !v);
            }}
            aria-label="分享"
          >
            <Share size={16} strokeWidth={2} />
          </button>

          {shareMenuOpen && (
            <div
              className="card-menu"
              style={{ top: 50, right: 14, minWidth: 154 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="card-menu-item"
                onClick={handleShareCard}
              >
                <ImageIcon size={15} />
                生成卡片图片
              </button>
              <button
                type="button"
                className="card-menu-item"
                onClick={handleShareMd}
              >
                <FileText size={15} />
                导出 Markdown
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="sheet-body">
          {/* Bubble Tags */}
          <div className="bubble-rail">
            {visibleTags.map((tag) => {
              const selected = selectedTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  className={`bubble-pill tone-${tag.tone} ${
                    selected ? 'selected' : ''
                  }`}
                  onClick={() => toggleTag(tag)}
                >
                  {tag.name}
                </button>
              );
            })}

            {addingQuickTag ? (
              <input
                autoFocus
                className="param-cell-input"
                style={{
                  width: 88,
                  borderRadius: 999,
                  padding: '5px 11px',
                  background: 'var(--bg-input)'
                }}
                placeholder="标签"
                value={quickTagInput}
                maxLength={10}
                onChange={(e) => setQuickTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleQuickTagCreate();
                  }
                }}
                onBlur={handleQuickTagCreate}
              />
            ) : (
              <button
                type="button"
                className="bubble-add-circle"
                onClick={() => setAddingQuickTag(true)}
                aria-label="新建气泡"
              >
                <Plus size={14} />
              </button>
            )}
          </div>

          {mode === 'lab' && (
            <input
              className="clean-input tabular"
              placeholder="实验编号（选填，如 EXP-01）"
              value={experimentCode}
              onChange={(e) => setExperimentCode(e.target.value)}
            />
          )}

          {/* Clean Main Textarea */}
          <textarea
            autoFocus={!initialOpenVoice}
            className="composer-textarea"
            placeholder={mode === 'lab' ? '记录实验…' : '记点什么…'}
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />

          {/* Reminder Panel (only when opened) */}
          {showReminderPanel && (
            <div className="reminder-panel">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 14.5,
                    fontWeight: 560
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isTodo}
                    onChange={(e) => {
                      setIsTodo(e.target.checked);
                      if (!e.target.checked) setRemindAt(undefined);
                    }}
                  />
                  设为待办
                </label>

                {remindAt && (
                  <button
                    type="button"
                    className="sheet-cancel-btn"
                    style={{ fontSize: 13 }}
                    onClick={() => setRemindAt(undefined)}
                  >
                    清除时间
                  </button>
                )}
              </div>

              <div className="reminder-quick-row">
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => setQuickRemind(1)}
                >
                  1分钟后
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => setQuickRemind(15)}
                >
                  15分钟后
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => setQuickRemind(60)}
                >
                  1小时后
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={setTomorrowMorning}
                >
                  明早 9:00
                </button>
              </div>

              <input
                type="datetime-local"
                className="param-cell-input tabular"
                value={remindAt ? toLocalDateTimeInput(remindAt) : ''}
                onChange={(e) => {
                  if (e.target.value) {
                    setIsTodo(true);
                    setRemindAt(new Date(e.target.value).getTime());
                  } else {
                    setRemindAt(undefined);
                  }
                }}
              />
            </div>
          )}

          {/* Lab Colored Numbered Plan Steps */}
          {mode === 'lab' && showStepsEditor && (
            <div className="editor-section-card">
              <div className="step-color-picker-row">
                {STEP_COLORS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className={`step-color-dot ${
                      activeStepColor === c.key ? 'selected' : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                    onClick={() => {
                      triggerHaptic('selection', hapticsEnabled);
                      setActiveStepColor(c.key);
                    }}
                    title={c.label}
                  />
                ))}
                <button
                  type="button"
                  className="preset-chip"
                  style={{ marginLeft: 'auto', fontSize: 12, padding: '3px 10px' }}
                  onClick={() => addLabStep()}
                >
                  + 加序号
                </button>
              </div>

              <div className="step-edit-list">
                {labSteps.map((step, idx) => {
                  const colorHex =
                    STEP_COLORS.find((c) => c.key === step.color)?.hex || '#18181A';
                  return (
                    <div key={step.id} className="step-edit-row">
                      <button
                        type="button"
                        className="step-num-badge"
                        style={{ backgroundColor: colorHex }}
                        onClick={() => cycleStepColor(step.id)}
                        title="点击切换序号颜色"
                      >
                        {idx + 1}
                      </button>
                      <input
                        className="param-cell-input"
                        placeholder={`步骤 ${idx + 1}…`}
                        value={step.text}
                        onChange={(e) =>
                          setLabSteps((prev) =>
                            prev.map((s) =>
                              s.id === step.id ? { ...s, text: e.target.value } : s
                            )
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addLabStep(step.color);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="card-more-btn"
                        style={{ width: 28, height: 28 }}
                        onClick={() =>
                          setLabSteps((prev) =>
                            prev.filter((s) => s.id !== step.id)
                          )
                        }
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lab Params (on-demand only) */}
          {mode === 'lab' && showParamsEditor && (
            <div className="editor-section-card">
              {labParams.map((param) => (
                <div key={param.id} className="param-edit-row">
                  <input
                    className="param-cell-input"
                    placeholder="参数"
                    value={param.key}
                    onChange={(e) =>
                      setLabParams((prev) =>
                        prev.map((p) =>
                          p.id === param.id ? { ...p, key: e.target.value } : p
                        )
                      )
                    }
                  />
                  <input
                    className="param-cell-input tabular"
                    placeholder="数值"
                    value={param.value}
                    onChange={(e) =>
                      setLabParams((prev) =>
                        prev.map((p) =>
                          p.id === param.id ? { ...p, value: e.target.value } : p
                        )
                      )
                    }
                  />
                  <input
                    className="param-cell-input tabular"
                    placeholder="单位"
                    value={param.unit}
                    onChange={(e) =>
                      setLabParams((prev) =>
                        prev.map((p) =>
                          p.id === param.id ? { ...p, unit: e.target.value } : p
                        )
                      )
                    }
                  />
                  <button
                    type="button"
                    className="card-more-btn"
                    onClick={() =>
                      setLabParams((prev) =>
                        prev.filter((p) => p.id !== param.id)
                      )
                    }
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
              <div>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() =>
                    setLabParams((prev) => [
                      ...prev,
                      { id: `lp-${Date.now()}`, key: '', value: '', unit: '' }
                    ])
                  }
                >
                  + 加一项
                </button>
              </div>
            </div>
          )}

          {/* Lab Table (on-demand only) */}
          {mode === 'lab' && showTableEditor && labTable && (
            <div className="editor-section-card">
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() => {
                    if (labTable.columns.length >= 6) return;
                    setLabTable({
                      ...labTable,
                      columns: [...labTable.columns, `列${labTable.columns.length + 1}`],
                      rows: labTable.rows.map((r) => [...r, ''])
                    });
                  }}
                >
                  + 列
                </button>
                <button
                  type="button"
                  className="preset-chip"
                  onClick={() =>
                    setLabTable({
                      ...labTable,
                      rows: [
                        ...labTable.rows,
                        Array(labTable.columns.length).fill('')
                      ]
                    })
                  }
                >
                  + 行
                </button>
              </div>

              <div className="table-edit-wrap">
                <table className="table-edit-grid">
                  <thead>
                    <tr>
                      {labTable.columns.map((col, cIdx) => (
                        <th key={cIdx}>
                          <input
                            className="table-cell-input"
                            style={{ fontWeight: 600 }}
                            value={col}
                            onChange={(e) => {
                              const cols = [...labTable.columns];
                              cols[cIdx] = e.target.value;
                              setLabTable({ ...labTable, columns: cols });
                            }}
                          />
                        </th>
                      ))}
                      <th style={{ width: 24 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {labTable.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {labTable.columns.map((_, cIdx) => (
                          <td key={cIdx}>
                            <input
                              className="table-cell-input tabular"
                              placeholder="—"
                              value={row[cIdx] || ''}
                              onChange={(e) => {
                                const rows = labTable.rows.map((r) => [...r]);
                                rows[rIdx][cIdx] = e.target.value;
                                setLabTable({ ...labTable, rows });
                              }}
                            />
                          </td>
                        ))}
                        <td>
                          <button
                            type="button"
                            className="card-more-btn"
                            onClick={() =>
                              setLabTable({
                                ...labTable,
                                rows: labTable.rows.filter((_, i) => i !== rIdx)
                              })
                            }
                          >
                            <X size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Voice Recorder */}
          {showVoiceBox && (
            <VoiceRecorderBox
              lang={speechLang}
              hapticsEnabled={hapticsEnabled}
              onClose={() => setShowVoiceBox(false)}
              onSaveVoice={(att, insertText) => {
                if (att) setAttachments((prev) => [...prev, att]);
                if (insertText) {
                  setContent((prev) =>
                    prev ? `${prev}\n${insertText}` : insertText
                  );
                }
                setShowVoiceBox(false);
              }}
            />
          )}

          {/* Draft Images */}
          {images.length > 0 && (
            <div className="draft-media-strip">
              {images.map((img) => (
                <div key={img.id} className="draft-img-card">
                  <img src={img.dataUrl} alt="" />
                  <button
                    type="button"
                    className="draft-remove-btn"
                    onClick={() =>
                      setAttachments((prev) =>
                        prev.filter((a) => a.id !== img.id)
                      )
                    }
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Draft Audio */}
          {audios.length > 0 && (
            <div className="audio-list" style={{ marginTop: 0 }}>
              {audios.map((aud) => (
                <AudioCapsulePlayer
                  key={aud.id}
                  attachment={aud}
                  onRemove={() =>
                    setAttachments((prev) => prev.filter((a) => a.id !== aud.id))
                  }
                />
              ))}
            </div>
          )}
        </div>

        {/* Fixed Bottom Action Bar — Always Visible */}
        <div className="sheet-footer-bar">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: 'none' }}
            onChange={handleFilesChosen}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: 7, overflowX: 'auto' }}>
            {Capacitor.isNativePlatform() && (
              <button
                type="button"
                className="toolbar-icon-btn"
                onClick={handleNativeCamera}
              >
                <CameraIcon size={16} />
              </button>
            )}

            <button
              type="button"
              className="toolbar-icon-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImageIcon size={16} />
              图片
            </button>

            <button
              type="button"
              className={`toolbar-icon-btn ${showVoiceBox ? 'active' : ''}`}
              onClick={() => setShowVoiceBox((v) => !v)}
            >
              <Mic size={16} />
              语音
            </button>

            <button
              type="button"
              className={`toolbar-icon-btn ${
                showReminderPanel || isTodo || remindAt ? 'active' : ''
              }`}
              onClick={() => setShowReminderPanel((v) => !v)}
            >
              <Bell size={16} />
              {remindAt ? '已设提醒' : '提醒'}
            </button>

            {mode === 'lab' && (
              <>
                <button
                  type="button"
                  className={`toolbar-icon-btn ${showStepsEditor ? 'active' : ''}`}
                  onClick={toggleSteps}
                >
                  <ListOrdered size={16} />
                  序号
                </button>
                <button
                  type="button"
                  className={`toolbar-icon-btn ${showParamsEditor ? 'active' : ''}`}
                  onClick={toggleParams}
                >
                  <SlidersHorizontal size={16} />
                  参数
                </button>
                <button
                  type="button"
                  className={`toolbar-icon-btn ${showTableEditor ? 'active' : ''}`}
                  onClick={toggleTable}
                >
                  <Table size={16} />
                  表格
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Detached Floating Submit Pill Below Card */}
      <div className="floating-submit-wrap">
        <button
          type="button"
          className="floating-submit-btn"
          disabled={!canSave}
          onClick={handleSave}
        >
          <Check size={17} strokeWidth={2.4} />
          完成
        </button>
      </div>
    </>
  );
};
