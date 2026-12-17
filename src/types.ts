export type AppMode = 'daily' | 'lab';

export type TagTone =
  | 'stone'
  | 'sand'
  | 'sage'
  | 'slate'
  | 'plum'
  | 'amber'
  | 'rose'
  | 'cobalt';

export interface BubbleTag {
  id: string;
  name: string;
  mode: AppMode | 'both';
  tone: TagTone;
  order: number;
}

export interface MediaAttachment {
  id: string;
  type: 'image' | 'audio';
  mimeType: string;
  dataUrl: string;
  name: string;
  createdAt: number;
  durationSec?: number;
  transcript?: string;
  caption?: string;
  waveform?: number[];
}

export interface LabParamItem {
  id: string;
  key: string;
  value: string;
  unit: string;
}

export interface LabTableData {
  id: string;
  title: string;
  columns: string[];
  rows: string[][];
}

export type StepColor = 'ink' | 'blue' | 'green' | 'amber' | 'red' | 'purple';

export interface LabStepItem {
  id: string;
  text: string;
  color: StepColor;
  done?: boolean;
}

export interface NoteEntry {
  id: string;
  mode: AppMode;
  title?: string;
  experimentCode?: string;
  content: string;
  tagIds: string[];
  attachments: MediaAttachment[];
  labParams: LabParamItem[];
  labTable?: LabTableData;
  labSteps?: LabStepItem[];
  isTodo?: boolean;
  todoDone?: boolean;
  remindAt?: number;
  reminded?: boolean;
  sortOrder?: number;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LabPreset {
  id: string;
  name: string;
  params: Array<{ key: string; unit: string; defaultValue?: string }>;
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  layoutMode?: 'regular' | 'se';
  defaultMode: AppMode;
  hapticsEnabled: boolean;
  speechLang: string;
}
