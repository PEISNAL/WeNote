import React, { useEffect } from 'react';
import { BellRing } from 'lucide-react';
import { NoteEntry } from '../types';

interface Props {
  note: NoteEntry;
  onComplete: () => void;
  onSnooze: () => void;
  onDismiss: () => void;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.28);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // ignore audio block
  }
}

export const ReminderAlertModal: React.FC<Props> = ({
  note,
  onComplete,
  onSnooze,
  onDismiss
}) => {
  useEffect(() => {
    playGentleChime();
  }, [note.id]);

  return (
    <div className="reminder-alert-card" style={{ boxShadow: 'none', maxWidth: '100%' }}>
      <div className="reminder-alert-icon">
        <BellRing size={20} />
      </div>
      <div className="reminder-alert-title">待办提醒</div>
      <p className="reminder-alert-body">{note.content || '到达提醒时间'}</p>

      <div className="reminder-alert-actions">
        <button
          type="button"
          className="alert-btn primary"
          onClick={onComplete}
        >
          标记已完成
        </button>
        <button type="button" className="alert-btn" onClick={onSnooze}>
          10 分钟后再提醒
        </button>
        <button
          type="button"
          className="alert-btn"
          style={{ background: 'transparent', color: 'var(--ink-secondary)' }}
          onClick={onDismiss}
        >
          知道了
        </button>
      </div>
    </div>
  );
};
