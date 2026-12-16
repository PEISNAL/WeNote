import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Check, Mic, Square, X } from 'lucide-react';
import {
  invokeNativeSpeechDictation,
  requestMicPermissionIfNeeded,
  triggerHaptic
} from '../lib/nativeBridge';
import { MediaAttachment } from '../types';

interface Props {
  lang: string;
  hapticsEnabled: boolean;
  onSaveVoice: (attachment: MediaAttachment | null, insertText: string) => void;
  onClose: () => void;
}

export const VoiceRecorderBox: React.FC<Props> = ({
  lang,
  hapticsEnabled,
  onSaveVoice,
  onClose
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(Array(24).fill(0.18));
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [recordedDataUrl, setRecordedDataUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState<string>('audio/webm');
  const [waveformHistory, setWaveformHistory] = useState<number[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<any>(null);
  const waveSamplesRef = useRef<number[]>([]);

  const cleanupMedia = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {});
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
  };

  useEffect(() => {
    startRecording();
    return () => cleanupMedia();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startRecording = async () => {
    setErrorMsg('');
    setRecordedDataUrl(null);
    setElapsedSec(0);
    chunksRef.current = [];
    waveSamplesRef.current = [];

    const granted = await requestMicPermissionIfNeeded();
    if (!granted) {
      setErrorMsg('未开启麦克风权限');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      setRecordedMime(recorder.mimeType || 'audio/webm');

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm'
        });
        const reader = new FileReader();
        reader.onloadend = () => setRecordedDataUrl(reader.result as string);
        reader.readAsDataURL(blob);

        const raw = waveSamplesRef.current;
        if (raw.length > 0) {
          const step = Math.max(1, Math.floor(raw.length / 26));
          const sampled: number[] = [];
          for (let i = 0; i < 26; i++) {
            sampled.push(
              Number((raw[Math.min(raw.length - 1, i * step)] ?? 0.25).toFixed(2))
            );
          }
          setWaveformHistory(sampled);
        }
      };

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(dataArr);
          const next: number[] = [];
          let sum = 0;
          for (let i = 0; i < 24; i++) {
            const v = Math.max(
              0.14,
              Math.min(1, ((dataArr[i % dataArr.length] || 0) / 255) * 1.25)
            );
            next.push(v);
            sum += v;
          }
          waveSamplesRef.current.push(sum / 24);
          setLiveBars(next);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }

      recorder.start(250);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      triggerHaptic('medium', hapticsEnabled);

      const SpeechRec =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.lang = lang || 'zh-CN';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (event: any) => {
            let f = '';
            let m = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const t = event.results[i][0].transcript;
              if (event.results[i].isFinal) f += t;
              else m += t;
            }
            if (f) setTranscript((p) => (p ? `${p}${f}` : f));
            setInterimText(m);
          };
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // ignore
        }
      }

      const startAt = Date.now();
      timerRef.current = window.setInterval(() => {
        setElapsedSec((Date.now() - startAt) / 1000);
      }, 200);
    } catch {
      setErrorMsg('无法使用麦克风');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setInterimText('');
    cleanupMedia();
  };

  const handleNativeDictation = async () => {
    if (isRecording) stopRecording();
    try {
      const txt = await invokeNativeSpeechDictation(lang);
      if (txt) setTranscript((p) => (p ? `${p} ${txt}` : txt));
    } catch {
      setErrorMsg('系统暂不支持语音听写');
    }
  };

  const handleConfirm = () => {
    const finalText = `${transcript}${interimText}`.trim();
    const att: MediaAttachment | null = recordedDataUrl
      ? {
          id: `aud-${Date.now()}`,
          type: 'audio',
          mimeType: recordedMime,
          dataUrl: recordedDataUrl,
          name: '语音',
          createdAt: Date.now(),
          durationSec: Math.max(1, Math.round(elapsedSec)),
          transcript: finalText || undefined,
          waveform: waveformHistory.length ? waveformHistory : undefined
        }
      : null;
    onSaveVoice(att, finalText);
  };

  const formatTimer = (sec: number) => {
    const s = Math.floor(sec);
    return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
  };

  return (
    <div className="voice-recorder-panel">
      <div className="voice-status-row">
        <div className="voice-rec-badge">
          {isRecording ? <span className="rec-pulse-dot" /> : <Mic size={15} />}
          <span>{errorMsg || (isRecording ? '录音中' : '已录完')}</span>
        </div>
        <span className="tabular" style={{ fontSize: 13.5, fontWeight: 600 }}>
          {formatTimer(elapsedSec)}
        </span>
      </div>

      {isRecording && (
        <div className="live-waveform">
          {liveBars.map((h, i) => (
            <div
              key={i}
              className="live-wave-bar"
              style={{ height: `${Math.round(h * 100)}%` }}
            />
          ))}
        </div>
      )}

      <textarea
        className="voice-transcript-box"
        rows={2}
        value={transcript + (interimText ? ` ${interimText}` : '')}
        onChange={(e) => {
          setInterimText('');
          setTranscript(e.target.value);
        }}
        placeholder="语音转写…"
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', gap: 6 }}>
          {isRecording ? (
            <button
              type="button"
              className="preset-chip"
              style={{
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5
              }}
              onClick={stopRecording}
            >
              <Square size={12} fill="currentColor" />
              停止
            </button>
          ) : (
            <button
              type="button"
              className="preset-chip"
              onClick={startRecording}
            >
              重录
            </button>
          )}

          {Capacitor.isNativePlatform() && (
            <button
              type="button"
              className="preset-chip"
              onClick={handleNativeDictation}
            >
              听写
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" className="card-more-btn" onClick={onClose}>
            <X size={17} />
          </button>
          <button
            type="button"
            className="sheet-save-btn"
            disabled={isRecording || (!recordedDataUrl && !transcript.trim())}
            onClick={handleConfirm}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <Check size={14} />
            插入
          </button>
        </div>
      </div>
    </div>
  );
};
