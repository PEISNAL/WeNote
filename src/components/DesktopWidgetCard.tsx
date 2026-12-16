import React from 'react';
import { Bell, Check, FlaskConical, Mic, Plus } from 'lucide-react';
import { NoteEntry } from '../types';
import { formatShortTime } from './NoteCard';

interface Props {
  todos: NoteEntry[];
  onToggleTodo: (note: NoteEntry) => void;
  onQuickDaily: () => void;
  onQuickTodo: () => void;
  onQuickLab: () => void;
  onQuickVoice: () => void;
  onTestReminder: () => void;
}

export const DesktopWidgetCard: React.FC<Props> = ({
  todos,
  onToggleTodo,
  onQuickDaily,
  onQuickTodo,
  onQuickLab,
  onQuickVoice,
  onTestReminder
}) => {
  const pending = todos.filter((t) => !t.todoDone);

  return (
    <aside className="widget-showcase">
      <div className="showcase-label" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <img
          src="./wenote-icon.jpg"
          alt="WeNote"
          style={{
            width: 44,
            height: 44,
            borderRadius: 11,
            boxShadow: '0 6px 16px rgba(0,0,0,0.12)',
            border: '0.5px solid rgba(0,0,0,0.06)'
          }}
        />
        <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-primary)' }}>
          WeNote
        </span>
        <span style={{ marginLeft: 'auto' }}>桌面卡片（4 × 2）</span>
      </div>

      <div className="home-widget-card">
        <div className="widget-head">
          <div className="widget-title">
            <span>WeNote · 待办</span>
          </div>
          <span className="widget-count">{pending.length}</span>
        </div>

        <div className="widget-todo-list">
          {pending.length > 0 ? (
            pending.slice(0, 4).map((item) => (
              <div key={item.id} className="widget-todo-item">
                <button
                  type="button"
                  className="todo-check-btn"
                  onClick={() => onToggleTodo(item)}
                  aria-label="完成待办"
                >
                  {item.todoDone && <Check size={13} strokeWidth={2.8} />}
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="widget-todo-text">{item.content}</div>
                  {item.remindAt && (
                    <div className="widget-todo-time">
                      <Bell size={10.5} />
                      {formatShortTime(item.remindAt, false)}
                    </div>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="widget-empty">暂无待办</div>
          )}
        </div>

        <div className="widget-quick-bar">
          <button
            type="button"
            className="widget-action-btn primary"
            onClick={onQuickDaily}
          >
            <Plus size={15} />
            记一条
          </button>
          <button
            type="button"
            className="widget-action-btn"
            onClick={onQuickLab}
          >
            <FlaskConical size={14} />
            实验室
          </button>
          <button
            type="button"
            className="widget-action-btn"
            onClick={onQuickVoice}
            aria-label="语音速记"
          >
            <Mic size={16} />
          </button>
        </div>
      </div>

      <div className="preview-test-bar">
        <button
          type="button"
          className="preview-pill-btn"
          onClick={onQuickTodo}
        >
          <Plus size={14} />
          新建待办
        </button>
        <button
          type="button"
          className="preview-pill-btn"
          onClick={onTestReminder}
        >
          <Bell size={14} />
          测试弹窗提醒
        </button>
      </div>
    </aside>
  );
};
