import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { BubbleTag, NoteEntry } from '../types';
import { formatDateTimeFull, formatStampForFilename, noteToMarkdown } from './backup';

async function deliverFile(blob: Blob, filename: string, title: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = reader.result as string;
        resolve(res.split(',')[1] || '');
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const written = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache
    });
    try {
      await Share.share({
        title,
        url: written.uri,
        dialogTitle: '分享或保存'
      });
    } catch {
      // User cancelled share sheet
    }
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
}

export async function shareNoteAsMarkdown(
  note: NoteEntry,
  tags: BubbleTag[]
): Promise<void> {
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const md = noteToMarkdown(note, tagMap);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const prefix = note.experimentCode || (note.mode === 'lab' ? '实验记录' : '随记');
  const filename = `${prefix}_${formatStampForFilename(note.createdAt)}.md`;
  await deliverFile(blob, filename, prefix);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const ch of para) {
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function shareNoteAsCardImage(
  note: NoteEntry,
  tags: BubbleTag[]
): Promise<void> {
  const scale = 2;
  const width = 420;
  const outerPad = 24;
  const cardW = width - outerPad * 2;
  const innerPad = 26;
  const contentW = cardW - innerPad * 2;

  const fontSans =
    '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Inter", "Noto Sans SC", sans-serif';
  const fontMono = '"SF Mono", ui-monospace, Menlo, Consolas, monospace';

  // Measure canvas
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  mCtx.font = `400 16px ${fontSans}`;
  const bodyLines = note.content.trim()
    ? wrapTextLines(mCtx, note.content.trim(), contentW)
    : [];

  const firstImageAtt = note.attachments.find((a) => a.type === 'image');
  const loadedImg = firstImageAtt ? await loadImg(firstImageAtt.dataUrl) : null;
  let imgDrawH = 0;
  if (loadedImg) {
    const ratio = loadedImg.height / loadedImg.width;
    imgDrawH = Math.min(220, Math.round(contentW * ratio));
  }

  const hasParams = note.labParams && note.labParams.length > 0;
  const hasTable = note.labTable && note.labTable.rows.length > 0;
  const tagNames = note.tagIds
    .map((id) => tags.find((t) => t.id === id)?.name)
    .filter(Boolean) as string[];

  // Calculate dynamic card height
  let yCursor = innerPad;
  yCursor += 22; // meta line
  if (bodyLines.length > 0) {
    yCursor += 14 + bodyLines.length * 27;
  }
  if (hasParams) {
    const rows = Math.ceil(note.labParams.length / 3);
    yCursor += 20 + rows * 52 + 12;
  }
  if (hasTable && note.labTable) {
    yCursor += 20 + (note.labTable.rows.length + 1) * 30;
  }
  if (loadedImg && imgDrawH > 0) {
    yCursor += 18 + imgDrawH;
  }
  if (tagNames.length > 0) {
    yCursor += 22 + 20;
  }
  yCursor += 38; // footer brand mark
  const cardH = Math.max(200, yCursor + innerPad - 8);
  const totalH = cardH + outerPad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Subtle Paper Backdrop
  ctx.fillStyle = note.mode === 'lab' ? '#EFEFF2' : '#F3F3F0';
  ctx.fillRect(0, 0, width, totalH);

  // Floating White Card with Soft Shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, outerPad, outerPad, cardW, cardH, 22);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.06)';
  ctx.lineWidth = 0.75;
  roundRectPath(ctx, outerPad, outerPad, cardW, cardH, 22);
  ctx.stroke();

  let y = outerPad + innerPad;
  const x = outerPad + innerPad;

  // Meta Header (EXP code + Date Time)
  const d = new Date(note.createdAt);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const timeStr = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(
    d.getDate()
  )} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const metaText = note.experimentCode
    ? `${note.experimentCode}  ·  ${timeStr}`
    : timeStr;

  ctx.fillStyle = '#8E8E93';
  ctx.font = `500 12.5px ${fontMono}`;
  ctx.textBaseline = 'top';
  ctx.fillText(metaText, x, y);
  y += 22;

  // Body Text
  if (bodyLines.length > 0) {
    y += 12;
    ctx.fillStyle = '#18181A';
    ctx.font = `400 16px ${fontSans}`;
    for (const line of bodyLines) {
      ctx.fillText(line, x, y);
      y += 27;
    }
  }

  // Lab Parameters (Swiss Hairline Spec Strip)
  if (hasParams) {
    y += 16;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + contentW, y);
    ctx.stroke();
    y += 10;

    const colW = contentW / Math.min(3, note.labParams.length);
    note.labParams.forEach((p, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const px = x + col * colW;
      const py = y + row * 50;

      ctx.fillStyle = '#8E8E93';
      ctx.font = `400 11.5px ${fontSans}`;
      ctx.fillText(p.key || '-', px, py);

      ctx.fillStyle = '#18181A';
      ctx.font = `600 16px ${fontMono}`;
      const valTxt = `${p.value || '—'}${p.unit ? ` ${p.unit}` : ''}`;
      ctx.fillText(valTxt, px, py + 18);
    });

    const rows = Math.ceil(note.labParams.length / 3);
    y += rows * 50 + 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + contentW, y);
    ctx.stroke();
  }

  // Lab Table
  if (hasTable && note.labTable) {
    y += 16;
    const cols = note.labTable.columns;
    const cw = contentW / cols.length;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 0.75;

    ctx.fillStyle = '#8E8E93';
    ctx.font = `500 11.5px ${fontSans}`;
    cols.forEach((c, i) => ctx.fillText(c, x + i * cw, y + 6));
    y += 28;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + contentW, y);
    ctx.stroke();

    ctx.fillStyle = '#18181A';
    ctx.font = `400 12.5px ${fontMono}`;
    for (const r of note.labTable.rows) {
      cols.forEach((_, i) => ctx.fillText(r[i] || '—', x + i * cw, y + 7));
      y += 28;
    }
  }

  // First Attached Image
  if (loadedImg && imgDrawH > 0) {
    y += 16;
    ctx.save();
    roundRectPath(ctx, x, y, contentW, imgDrawH, 12);
    ctx.clip();
    ctx.drawImage(loadedImg, x, y, contentW, imgDrawH);
    ctx.restore();
    y += imgDrawH;
  }

  // Tags
  if (tagNames.length > 0) {
    y += 20;
    ctx.fillStyle = '#8E8E93';
    ctx.font = `500 12.5px ${fontSans}`;
    ctx.fillText(tagNames.map((t) => `# ${t}`).join('   '), x, y);
    y += 20;
  }

  // Subtle Footer
  const footerY = outerPad + cardH - innerPad - 8;
  ctx.fillStyle = '#AEAEB2';
  ctx.font = `500 11.5px ${fontSans}`;
  ctx.fillText(note.mode === 'lab' ? 'WeNote · 实验室' : 'WeNote', x, footerY);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 0.96)
  );
  if (!blob) return;

  const prefix = note.experimentCode || (note.mode === 'lab' ? '实验卡片' : '随记卡片');
  const filename = `${prefix}_${formatStampForFilename(note.createdAt)}.png`;
  await deliverFile(blob, filename, prefix);
}
