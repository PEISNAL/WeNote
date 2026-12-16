import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AppMode, BubbleTag } from '../types';

interface Props {
  tags: BubbleTag[];
  currentMode: AppMode;
  onSaveTag: (tag: BubbleTag) => void;
  onDeleteTag: (id: string) => void;
  onClose: () => void;
}

const SCOPE_LABELS: Record<AppMode | 'both', string> = {
  daily: '日常',
  lab: '实验室',
  both: '通用'
};

export const TagManagerSheet: React.FC<Props> = ({
  tags,
  currentMode,
  onSaveTag,
  onDeleteTag,
  onClose
}) => {
  const [name, setName] = useState('');
  const [scope, setScope] = useState<AppMode | 'both'>(currentMode);

  const visibleTags = useMemo(() => {
    return tags.filter((t) => t.mode === scope);
  }, [tags, scope]);

  const counts = useMemo(() => {
    return {
      daily: tags.filter((t) => t.mode === 'daily').length,
      lab: tags.filter((t) => t.mode === 'lab').length,
      both: tags.filter((t) => t.mode === 'both').length
    };
  }, [tags]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSaveTag({
      id: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      mode: scope,
      tone: 'stone',
      order: tags.length + 1
    });
    setName('');
  };

  const cycleTagScope = (tag: BubbleTag) => {
    const order: Array<AppMode | 'both'> = ['daily', 'lab', 'both'];
    const next = order[(order.indexOf(tag.mode) + 1) % order.length];
    onSaveTag({ ...tag, mode: next });
  };

  return (
    <>
      <div className="sheet-header">
          <span className="sheet-title">标签</span>
          <button type="button" className="sheet-save-btn" onClick={onClose}>
            完成
          </button>
        </div>

        <div className="sheet-body">
          {/* Scope Tabs — Controls both viewing & adding */}
          <div style={{ display: 'flex', gap: 6 }}>
            {(['daily', 'lab', 'both'] as const).map((key) => (
              <button
                key={key}
                type="button"
                className={`preset-chip ${scope === key ? 'active' : ''}`}
                onClick={() => setScope(key)}
              >
                {SCOPE_LABELS[key]} · {counts[key]}
              </button>
            ))}
          </div>

          <form style={{ display: 'flex', gap: 8 }} onSubmit={handleAdd}>
            <input
              className="param-cell-input"
              placeholder={`添加到「${SCOPE_LABELS[scope]}」`}
              value={name}
              maxLength={12}
              onChange={(e) => setName(e.target.value)}
            />
            <button
              type="submit"
              className="sheet-save-btn"
              disabled={!name.trim()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                whiteSpace: 'nowrap'
              }}
            >
              <Plus size={15} />
              添加
            </button>
          </form>

          <div className="settings-group">
            {visibleTags.length > 0 ? (
              visibleTags.map((tag) => (
                <div key={tag.id} className="settings-row">
                  <span style={{ fontSize: 15 }}># {tag.name}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className="preset-chip"
                      style={{ fontSize: 12, padding: '3px 9px' }}
                      onClick={() => cycleTagScope(tag)}
                      title="点击切换归属"
                    >
                      {SCOPE_LABELS[tag.mode]}
                    </button>
                    <button
                      type="button"
                      className="card-more-btn"
                      onClick={() => onDeleteTag(tag.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div
                style={{
                  padding: '22px 0',
                  textAlign: 'center',
                  fontSize: 13.5,
                  color: 'var(--ink-tertiary)'
                }}
              >
                「{SCOPE_LABELS[scope]}」下暂无标签
              </div>
            )}
          </div>
        </div>
    </>
  );
};
