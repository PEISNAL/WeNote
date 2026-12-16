import JSZip from 'jszip';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { BubbleTag, LabPreset, NoteEntry } from '../types';

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatDateTimeFull(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatStampForFilename(ts = Date.now()): string {
  const d = new Date(ts);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(
    d.getHours()
  )}${pad(d.getMinutes())}`;
}

function dataUrlToBase64(dataUrl: string): { base64: string; ext: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return { base64: '', ext: 'bin' };
  }
  const mime = match[1];
  const base64 = match[2];
  let ext = 'bin';
  if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
  else if (mime.includes('png')) ext = 'png';
  else if (mime.includes('webp')) ext = 'webp';
  else if (mime.includes('webm')) ext = 'webm';
  else if (mime.includes('mp4') || mime.includes('m4a')) ext = 'm4a';
  else if (mime.includes('ogg')) ext = 'ogg';
  else if (mime.includes('wav')) ext = 'wav';
  return { base64, ext };
}

export function noteToMarkdown(
  note: NoteEntry,
  tagMap: Map<string, BubbleTag>,
  mediaRelPaths?: Map<string, string>
): string {
  const lines: string[] = [];
  const modeLabel = note.mode === 'lab' ? '实验室记录' : '日常随记';
  const tags = note.tagIds
    .map((id) => tagMap.get(id)?.name)
    .filter(Boolean)
    .map((t) => `#${t}`)
    .join(' ');

  const heading = note.title
    ? `# ${note.title}`
    : `# ${modeLabel} · ${formatDateTimeFull(note.createdAt)}`;
  lines.push(heading);
  lines.push('');
  lines.push(`- **时间**：${formatDateTimeFull(note.createdAt)}`);
  lines.push(`- **模式**：${modeLabel}`);
  if (note.experimentCode) {
    lines.push(`- **实验编号**：\`${note.experimentCode}\``);
  }
  if (tags) {
    lines.push(`- **标签**：${tags}`);
  }
  lines.push('');

  if (note.labParams && note.labParams.length > 0) {
    lines.push('## 实验参数');
    lines.push('');
    lines.push('| 参数 | 数值 | 单位 |');
    lines.push('| --- | --- | --- |');
    for (const p of note.labParams) {
      lines.push(`| ${p.key || '-'} | ${p.value || '-'} | ${p.unit || '-'} |`);
    }
    lines.push('');
  }

  if (note.content.trim()) {
    lines.push('## 记录内容');
    lines.push('');
    lines.push(note.content.trim());
    lines.push('');
  }

  if (note.labTable && note.labTable.rows.length > 0) {
    lines.push(`## ${note.labTable.title || '实验数据表'}`);
    lines.push('');
    const cols = note.labTable.columns;
    lines.push(`| ${cols.join(' | ')} |`);
    lines.push(`| ${cols.map(() => '---').join(' | ')} |`);
    for (const row of note.labTable.rows) {
      lines.push(`| ${cols.map((_, idx) => row[idx] || '').join(' | ')} |`);
    }
    lines.push('');
  }

  if (note.attachments && note.attachments.length > 0) {
    lines.push('## 附件与语音');
    lines.push('');
    for (const att of note.attachments) {
      const rel = mediaRelPaths?.get(att.id);
      if (att.type === 'image') {
        if (rel) {
          lines.push(`![${att.caption || att.name}](${rel})`);
        } else {
          lines.push(`- [图片] ${att.name}${att.caption ? `：${att.caption}` : ''}`);
        }
      } else {
        lines.push(
          `- [语音 ${att.durationSec ? `${Math.round(att.durationSec)}s` : ''}] ${
            rel ? `(${rel})` : att.name
          }${att.transcript ? `\n  > 转写：${att.transcript}` : ''}`
        );
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

async function deliverExportBlob(
  blob: Blob,
  filename: string,
  mimeType: string
): Promise<string> {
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
        title: filename,
        text: '随记本地备份导出',
        url: written.uri,
        dialogTitle: '保存或发送备份文件'
      });
    } catch {
      // User dismissed share sheet; file is still written
    }
    return filename;
  } else {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    return filename;
  }
}

export async function exportZipArchive(
  notes: NoteEntry[],
  tags: BubbleTag[],
  presets: LabPreset[]
): Promise<string> {
  const zip = new JSZip();
  const tagMap = new Map(tags.map((t) => [t.id, t]));

  const backupPayload = {
    app: 'suiji',
    version: 1,
    exportedAt: Date.now(),
    tags,
    presets,
    notes
  };
  zip.file('backup.json', JSON.stringify(backupPayload, null, 2));

  const mdFolder = zip.folder('markdown');
  const mediaFolder = zip.folder('media');

  const combinedMd: string[] = [
    `# 随记 · 全量记录导出`,
    ``,
    `导出时间：${formatDateTimeFull(Date.now())}  |  共 ${notes.length} 条记录`,
    ``,
    `---`,
    ``
  ];

  notes.forEach((note, idx) => {
    const mediaRelPaths = new Map<string, string>();
    note.attachments.forEach((att, attIdx) => {
      const { base64, ext } = dataUrlToBase64(att.dataUrl);
      if (base64 && mediaFolder) {
        const fname = `${note.id}_${attIdx + 1}.${ext}`;
        mediaFolder.file(fname, base64, { base64: true });
        mediaRelPaths.set(att.id, `../media/${fname}`);
      }
    });

    const md = noteToMarkdown(note, tagMap, mediaRelPaths);
    const prefix = note.mode === 'lab' ? 'LAB' : 'DAILY';
    const safeTitle = (note.title || note.experimentCode || `${idx + 1}`)
      .replace(/[\\/:*?"<>|]/g, '_')
      .slice(0, 28);
    mdFolder?.file(
      `${formatStampForFilename(note.createdAt)}_${prefix}_${safeTitle}.md`,
      md
    );
    combinedMd.push(md);
    combinedMd.push('\n---\n');
  });

  zip.file('全部记录汇总.md', combinedMd.join('\n'));

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const filename = `随记备份_${formatStampForFilename()}.zip`;
  return deliverExportBlob(blob, filename, 'application/zip');
}

export async function exportJsonBackup(
  notes: NoteEntry[],
  tags: BubbleTag[],
  presets: LabPreset[]
): Promise<string> {
  const payload = {
    app: 'suiji',
    version: 1,
    exportedAt: Date.now(),
    tags,
    presets,
    notes
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8'
  });
  const filename = `随记数据_${formatStampForFilename()}.json`;
  return deliverExportBlob(blob, filename, 'application/json');
}

export async function exportMarkdownSummary(
  notes: NoteEntry[],
  tags: BubbleTag[]
): Promise<string> {
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const sections = notes.map((n) => noteToMarkdown(n, tagMap));
  const content = `# 随记导出 (${formatDateTimeFull(Date.now())})\n\n${sections.join(
    '\n---\n\n'
  )}`;
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const filename = `随记文稿_${formatStampForFilename()}.md`;
  return deliverExportBlob(blob, filename, 'text/markdown');
}

export async function parseImportedBackupFile(file: File): Promise<{
  notes: NoteEntry[];
  tags: BubbleTag[];
  presets?: LabPreset[];
}> {
  if (file.name.toLowerCase().endsWith('.zip')) {
    const zip = await JSZip.loadAsync(file);
    const jsonEntry = zip.file('backup.json');
    if (!jsonEntry) {
      throw new Error('ZIP 包中未找到 backup.json 备份文件');
    }
    const text = await jsonEntry.async('string');
    const data = JSON.parse(text);
    if (!Array.isArray(data.notes) || !Array.isArray(data.tags)) {
      throw new Error('备份文件结构无效');
    }
    return {
      notes: data.notes,
      tags: data.tags,
      presets: data.presets
    };
  } else {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data.notes) || !Array.isArray(data.tags)) {
      throw new Error('JSON 备份格式无效');
    }
    return {
      notes: data.notes,
      tags: data.tags,
      presets: data.presets
    };
  }
}
