import { Capacitor, registerPlugin } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

export interface NativeVoicePlugin {
  ensureAudioPermission(): Promise<{ granted: boolean }>;
  startSpeechDictation(options: { lang?: string }): Promise<{ text: string }>;
  syncWidgetTodos(options: { items: string[] }): Promise<void>;
  scheduleReminder(options: {
    id: string;
    text: string;
    triggerAt: number;
  }): Promise<void>;
}

export const SuijiVoice = registerPlugin<NativeVoicePlugin>('SuijiVoice');

export async function triggerHaptic(
  style: 'light' | 'medium' | 'selection' = 'light',
  enabled = true
): Promise<void> {
  if (!enabled) return;
  try {
    if (Capacitor.isNativePlatform()) {
      if (style === 'selection') {
        await Haptics.selectionStart();
        await Haptics.selectionEnd();
      } else {
        await Haptics.impact({
          style: style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light
        });
      }
    } else if ('vibrate' in navigator) {
      navigator.vibrate(style === 'medium' ? 14 : 7);
    }
  } catch {
    // Ignore haptic failures
  }
}

export async function compressImageDataUrl(
  rawDataUrl: string,
  maxDimension = 1680,
  quality = 0.86
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function fileToCompressedImage(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  return compressImageDataUrl(raw);
}

export async function captureCameraPhoto(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }
  try {
    const photo = await Camera.getPhoto({
      quality: 88,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source: CameraSource.Camera
    });
    if (photo.dataUrl) {
      return compressImageDataUrl(photo.dataUrl);
    }
    return null;
  } catch {
    return null;
  }
}

export async function requestMicPermissionIfNeeded(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await SuijiVoice.ensureAudioPermission();
      return res.granted;
    } catch {
      return true;
    }
  }
  return true;
}

export async function invokeNativeSpeechDictation(lang = 'zh-CN'): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await SuijiVoice.startSpeechDictation({ lang });
      return res?.text?.trim() || null;
    } catch (err) {
      throw err;
    }
  }
  return null;
}

export function syncNativeWidgetTodos(items: string[]): void {
  if (!Capacitor.isNativePlatform()) return;
  SuijiVoice.syncWidgetTodos({ items }).catch(() => {});
}

export function scheduleNativeReminder(
  id: string,
  text: string,
  triggerAt: number
): void {
  if (!Capacitor.isNativePlatform()) return;
  SuijiVoice.scheduleReminder({ id, text, triggerAt }).catch(() => {});
}
