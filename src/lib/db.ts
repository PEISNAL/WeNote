import { AppSettings, BubbleTag, LabPreset, NoteEntry, TagTone } from '../types';

const DB_NAME = 'suiji_local_db';
const DB_VERSION = 1;

export const DEFAULT_TAGS: BubbleTag[] = [
  { id: 'tag-idea', name: '想法', mode: 'daily', tone: 'sand', order: 1 },
  { id: 'tag-todo', name: '待办', mode: 'daily', tone: 'slate', order: 2 },
  { id: 'tag-life', name: '日常', mode: 'daily', tone: 'stone', order: 3 },
  { id: 'tag-lab-obs', name: '观测', mode: 'lab', tone: 'cobalt', order: 10 },
  { id: 'tag-lab-data', name: '数据', mode: 'lab', tone: 'slate', order: 11 },
  { id: 'tag-lab-anom', name: '异常', mode: 'lab', tone: 'rose', order: 12 }
];

export const DEFAULT_LAB_PRESETS: LabPreset[] = [];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  layoutMode: 'regular',
  defaultMode: 'daily',
  hapticsEnabled: true,
  speechLang: 'zh-CN'
};

export const TAG_TONE_META: Record<TagTone, { label: string; dot: string }> = {
  stone: { label: '岩灰', dot: '#9E9C98' },
  sand: { label: '燕麦', dot: '#B6A08A' },
  sage: { label: '灰绿', dot: '#8BA393' },
  slate: { label: '雾蓝', dot: '#849BB0' },
  plum: { label: '藕荷', dot: '#A391A6' },
  amber: { label: '陶土', dot: '#C09F78' },
  rose: { label: '灰粉', dot: '#BF9294' },
  cobalt: { label: '靛灰', dot: '#738FA8' }
};

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('notes')) {
        const store = db.createObjectStore('notes', { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('mode', 'mode', { unique: false });
      }
      if (!db.objectStoreNames.contains('tags')) {
        db.createObjectStore('tags', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function txGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function txPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function txDelete(storeName: string, key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly');
    const req = tx.objectStore('meta').get(key);
    req.onsuccess = () => resolve(req.result?.value as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function setMeta<T>(key: string, value: T): Promise<void> {
  return txPut('meta', { key, value });
}

export async function loadInitialData(): Promise<{
  notes: NoteEntry[];
  tags: BubbleTag[];
  presets: LabPreset[];
  settings: AppSettings;
}> {
  const seeded = await getMeta<boolean>('seeded_v2');
  let tags = await txGetAll<BubbleTag>('tags');
  let notes = await txGetAll<NoteEntry>('notes');

  if (!seeded && notes.length === 0) {
    for (const tag of DEFAULT_TAGS) {
      await txPut('tags', tag);
    }
    tags = [...DEFAULT_TAGS];

    const now = Date.now();
    const sampleIdea: NoteEntry = {
      id: 'sample-idea-1',
      mode: 'daily',
      content: '把实验照片和参数记录放在一起，复盘会省很多事。',
      tagIds: ['tag-idea'],
      attachments: [],
      labParams: [],
      pinned: false,
      createdAt: now - 180000,
      updatedAt: now - 180000
    };
    const sampleTodo: NoteEntry = {
      id: 'sample-todo-1',
      mode: 'daily',
      content: '下午取离心管，核对明天样品编号',
      tagIds: ['tag-todo'],
      attachments: [],
      labParams: [],
      isTodo: true,
      todoDone: false,
      remindAt: now + 30 * 60 * 1000,
      reminded: false,
      pinned: false,
      createdAt: now - 60000,
      updatedAt: now - 60000
    };
    const sampleLab: NoteEntry = {
      id: 'sample-lab-1',
      mode: 'lab',
      experimentCode: 'EXP-01',
      content: '恒温搅拌 30 min，溶液澄清无挂壁。',
      tagIds: ['tag-lab-obs'],
      attachments: [],
      labParams: [
        { id: 'lp-1', key: '温度', value: '37.0', unit: '°C' },
        { id: 'lp-2', key: '转速', value: '1200', unit: 'rpm' }
      ],
      pinned: false,
      createdAt: now,
      updatedAt: now
    };

    await txPut('notes', sampleIdea);
    await txPut('notes', sampleTodo);
    await txPut('notes', sampleLab);
    notes = [sampleLab, sampleTodo, sampleIdea];
    await setMeta('seeded_v2', true);
  }

  tags.sort((a, b) => a.order - b.order);
  notes.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt - a.createdAt;
  });

  const savedSettings = await getMeta<AppSettings>('app_settings');
  const settings = { ...DEFAULT_SETTINGS, ...(savedSettings || {}) };

  return { notes, tags, presets: DEFAULT_LAB_PRESETS, settings };
}

export async function saveNote(note: NoteEntry): Promise<void> {
  await txPut('notes', note);
}

export async function deleteNoteById(id: string): Promise<void> {
  await txDelete('notes', id);
}

export async function saveTag(tag: BubbleTag): Promise<void> {
  await txPut('tags', tag);
}

export async function deleteTagById(id: string): Promise<void> {
  await txDelete('tags', id);
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  await setMeta('app_settings', settings);
}

export async function importFullDataset(payload: {
  notes: NoteEntry[];
  tags: BubbleTag[];
}): Promise<void> {
  for (const tag of payload.tags) {
    await txPut('tags', tag);
  }
  for (const note of payload.notes) {
    await txPut('notes', note);
  }
}
