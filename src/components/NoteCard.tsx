import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  GripVertical,
  Image as ImageIcon,
  MoreHorizontal,
  Pin,
  Trash2
} from 'lucide-react';
import { TAG_TONE_META } from '../lib/db';
import { BubbleTag, MediaAttachment, NoteEntry } from '../types';
import { AudioCapsulePlayer } from './AudioCapsulePlayer';
import { STEP_COLORS } from './ComposerSheet';

interface Props {
  note: NoteEntry;
  tagMap: Map<string, BubbleTag>;
  draggable?: boolean;
  isDragging?: boolean;
  isSettling?: boolean;
  dragOffsetY?: number;
  menuOpen?: boolean;
  onToggleMenu?: (noteId: string | null) => void;
  onDragHandlePointerDown?: (e: React.PointerEvent<HTMLButtonElement>, noteId: string) => void;
  onEdit: (note: NoteEntry) => void;
  onToggleTodo: (note: NoteEntry) => void;
  onToggleLabStep?: (note: NoteEntry, stepId: string) => void;
  onTogglePin: (note: NoteEntry) => void;
  onDelete: (note: NoteEntry) => void;
  onPreviewImage: (att: MediaAttachment) => void;
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatShortTime(ts: number, showSec = false): string {
  const d = new Date(ts);
  const now = new Date();
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const timePart = showSec ? `${hm}:${pad(d.getSeconds())}` : hm;
  const datePart = `${d.getMonth() + 1}/${d.getDate()}`;

  if (d.getFullYear() !== now.getFullYear()) {
    return `${String(d.getFullYear()).slice(-2)}/${datePart} ${timePart}`;
  }
  return `${datePart} ${timePart}`;
}

export const NoteCard: React.FC<Props> = ({
  note,
  tagMap,
  draggable = false,
  isDragging = false,
  isSettling = false,
  dragOffsetY = 0,
  menuOpen = false,
  onToggleMenu,
  onDragHandlePointerDown,
  onEdit,
  onToggleTodo,
  onToggleLabStep,
  onTogglePin,
  onDelete,
  onPreviewImage
}) => {
  const [imagesCollapsed, setImagesCollapsed] = useState(false);

  const images = note.attachments.filter((a) => a.type === 'image');
  const audios = note.attachments.filter((a) => a.type === 'audio');

  return (
    <article
      data-note-id={note.id}
      className={`note-card ${note.pinned ? 'is-pinned' : ''} ${
        note.todoDone ? 'is-done' : ''
      } ${menuOpen ? 'menu-open' : ''} ${isDragging ? 'is-dragging' : ''} ${
        isSettling ? 'is-settling' : ''
      }`}
      style={
        isDragging
          ? {
              transform: `translate3d(0, ${dragOffsetY}px, 0) scale(1.022)`,
              zIndex: 50
            }
          : undefined
      }
      onClick={() => !isDragging && onEdit(note)}
    >
      <div className="note-top-row">
        <div className="note-meta-left">
          {note.pinned && <Pin size={11.5} color="var(--ink-secondary)" />}
          {note.experimentCode && (
            <>
              <span className="exp-code-text">{note.experimentCode}</span>
              <span className="meta-sep">·</span>
            </>
          )}
          <time className={note.mode === 'lab' ? 'tabular' : ''}>
            {formatShortTime(note.createdAt, note.mode === 'lab')}
          </time>
          {note.remindAt && !note.todoDone && (
            <>
              <span className="meta-sep">·</span>
              <span className="remind-inline">
                <Bell size={11} />
                {formatShortTime(note.remindAt, false)}
              </span>
            </>
          )}
        </div>

        <div
          className="card-top-controls"
          onClick={(e) => e.stopPropagation()}
        >
          {draggable && (
            <button
              type="button"
              className="drag-handle-btn"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => onDragHandlePointerDown?.(e, note.id)}
              aria-label="拖动排序"
            >
              <GripVertical size={18} />
            </button>
          )}
          <button
            type="button"
            className="card-more-btn"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu?.(menuOpen ? null : note.id);
            }}
            aria-label="更多"
          >
            <MoreHorizontal size={20} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="card-menu" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="card-menu-item"
            onClick={() => {
              onToggleMenu?.(null);
              onEdit(note);
            }}
          >
            <Edit3 size={15} />
            编辑
          </button>
          <button
            type="button"
            className="card-menu-item"
            onClick={() => {
              onToggleMenu?.(null);
              onTogglePin(note);
            }}
          >
            <Pin size={15} />
            {note.pinned ? '取消置顶' : '置顶'}
          </button>
          <button
            type="button"
            className="card-menu-item danger"
            onClick={() => {
              onToggleMenu?.(null);
              onDelete(note);
            }}
          >
            <Trash2 size={15} />
            删除
          </button>
        </div>
      )}

      {note.title && <h3 className="note-title">{note.title}</h3>}

      {(note.content || note.mode === 'daily' || note.isTodo) && (
        <div className="todo-body-row">
          {(note.mode === 'daily' || note.isTodo) && (
            <button
              type="button"
              className={`todo-check-btn ${note.todoDone ? 'checked' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleTodo(note);
              }}
              aria-label="完成"
            >
              {note.todoDone && <Check size={13} strokeWidth={2.8} />}
            </button>
          )}
          <p className="note-body">
            {note.content || (
              <span style={{ color: 'var(--ink-tertiary)' }}>无文字内容</span>
            )}
          </p>
        </div>
      )}

      {note.labSteps && note.labSteps.length > 0 && (
        <div
          className="lab-steps-list"
          onClick={(e) => e.stopPropagation()}
        >
          {note.labSteps.map((step, idx) => {
            const colorHex =
              STEP_COLORS.find((c) => c.key === step.color)?.hex || '#18181A';
            return (
              <div
                key={step.id}
                className={`lab-step-row ${step.done ? 'is-step-done' : ''}`}
                onClick={() => onToggleLabStep?.(note, step.id)}
              >
                <span
                  className="step-num-badge small"
                  style={{ backgroundColor: colorHex }}
                >
                  {idx + 1}
                </span>
                <span className="lab-step-text">{step.text}</span>
              </div>
            );
          })}
        </div>
      )}

      {note.labParams && note.labParams.length > 0 && (
        <div className="lab-spec-strip">
          {note.labParams.map((p) => (
            <div key={p.id} className="lab-spec-item">
              <span className="lab-spec-key">{p.key}</span>
              <span className="lab-spec-val">
                <span>{p.value || '—'}</span>
                {p.unit && <span className="lab-spec-unit">{p.unit}</span>}
              </span>
            </div>
          ))}
        </div>
      )}

      {note.labTable && note.labTable.rows.length > 0 && (
        <div className="lab-table-wrap" onClick={(e) => e.stopPropagation()}>
          <table className="lab-table">
            <thead>
              <tr>
                {note.labTable.columns.map((col, idx) => (
                  <th key={idx}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {note.labTable.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {note.labTable!.columns.map((_, cIdx) => (
                    <td key={cIdx}>{row[cIdx] || '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {images.length > 0 && (
        <div className="card-media-block" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="media-fold-toggle"
            onClick={() => setImagesCollapsed((v) => !v)}
          >
            <ImageIcon size={12.5} />
            <span>{images.length} 张图片</span>
            {imagesCollapsed ? (
              <ChevronRight size={13} />
            ) : (
              <ChevronDown size={13} />
            )}
          </button>

          {!imagesCollapsed && (
            <div className="image-thumb-strip">
              {images.map((img) => (
                <div
                  key={img.id}
                  className="image-mini-thumb"
                  onClick={() => onPreviewImage(img)}
                >
                  <img src={img.dataUrl} alt="" loading="lazy" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {audios.length > 0 && (
        <div className="audio-list">
          {audios.map((aud) => (
            <AudioCapsulePlayer key={aud.id} attachment={aud} />
          ))}
        </div>
      )}

      {note.tagIds.length > 0 && (
        <div className="note-tags-row">
          {note.tagIds.map((tid) => {
            const tag = tagMap.get(tid);
            if (!tag) return null;
            return (
              <span key={tid} className="note-tag-text">
                # {tag.name}
              </span>
            );
          })}
        </div>
      )}
    </article>
  );
};
