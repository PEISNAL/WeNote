import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { MediaAttachment } from '../types';

interface Props {
  attachment: MediaAttachment;
  onRemove?: () => void;
}

const RATES = [1, 1.5, 2];

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const AudioCapsulePlayer: React.FC<Props> = ({ attachment, onRemove }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(attachment.durationSec || 0);
  const [rateIdx, setRateIdx] = useState(0);

  const bars = useMemo(() => {
    if (attachment.waveform && attachment.waveform.length >= 16) {
      return attachment.waveform.slice(0, 32);
    }
    // Deterministic organic waveform based on attachment id
    const arr: number[] = [];
    let seed = 7;
    for (let i = 0; i < attachment.id.length; i++) {
      seed = (seed * 31 + attachment.id.charCodeAt(i)) % 997;
    }
    for (let i = 0; i < 28; i++) {
      seed = (seed * 73 + 19) % 101;
      arr.push(0.22 + (seed / 101) * 0.78);
    }
    return arr;
  }, [attachment.id, attachment.waveform]);

  useEffect(() => {
    const audio = new Audio(attachment.dataUrl);
    audioRef.current = audio;

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onTime = () => setCurrentTime(audio.currentTime);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
    };
  }, [attachment.dataUrl]);

  const togglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.playbackRate = RATES[rateIdx];
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const cycleRate = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = (rateIdx + 1) % RATES.length;
    setRateIdx(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = RATES[next];
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="audio-capsule" onClick={(e) => e.stopPropagation()}>
      <div className="audio-capsule-main">
        <button
          type="button"
          className="audio-play-btn"
          onClick={togglePlay}
          aria-label={playing ? '暂停语音' : '播放语音'}
        >
          {playing ? <Pause size={14} /> : <Play size={14} style={{ marginLeft: 1.5 }} />}
        </button>

        <div className="audio-bars" onClick={handleSeek}>
          {bars.map((val, idx) => {
            const barRatio = idx / bars.length;
            const isPlayed = progress > barRatio;
            return (
              <div
                key={idx}
                className={`audio-bar ${isPlayed ? 'played' : ''}`}
                style={{ height: `${Math.max(16, Math.round(val * 100))}%` }}
              />
            );
          })}
        </div>

        <span className="audio-time">
          {playing || currentTime > 0
            ? formatSec(currentTime)
            : formatSec(duration || attachment.durationSec || 0)}
        </span>

        <button type="button" className="audio-rate-btn" onClick={cycleRate}>
          {RATES[rateIdx]}x
        </button>

        {onRemove && (
          <button
            type="button"
            className="sheet-cancel-btn"
            style={{ fontSize: 12, padding: '2px 4px' }}
            onClick={onRemove}
          >
            移除
          </button>
        )}
      </div>

      {attachment.transcript && (
        <div className="audio-transcript">{attachment.transcript}</div>
      )}
    </div>
  );
};
