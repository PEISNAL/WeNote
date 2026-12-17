import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  Image as ImageIcon,
  Mic,
  Plus,
  Search,
  Settings,
  X
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  TAG_TONE_META,
  deleteNoteById,
  deleteTagById,
  importFullDataset,
  loadInitialData,
  saveAppSettings,
  saveNote,
  saveTag
} from './lib/db';
import {
  scheduleNativeReminder,
  syncNativeWidgetTodos,
  triggerHaptic
} from './lib/nativeBridge';
import {
  AppMode,
  AppSettings,
  BubbleTag,
  MediaAttachment,
  NoteEntry
} from './types';
import { ComposerSheet } from './components/ComposerSheet';
import { DesktopWidgetCard } from './components/DesktopWidgetCard';
import { FloatingModal } from './components/FloatingModal';
import { NoteCard } from './components/NoteCard';
import { ReminderAlertModal } from './components/ReminderAlertModal';
import { SettingsSheet } from './components/SettingsSheet';
import { TagManagerSheet } from './components/TagManagerSheet';

export const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>('daily');
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const [tags, setTags] = useState<BubbleTag[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  const [selectedFilterTag, setSelectedFilterTag] = useState<string>('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<AppMode>('daily');
  const [composerInitialVoice, setComposerInitialVoice] = useState(false);
  const [composerInitialTodo, setComposerInitialTodo] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteEntry | null>(null);

  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openMenuNoteId, setOpenMenuNoteId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<MediaAttachment | null>(null);
  const [activeReminder, setActiveReminder] = useState<NoteEntry | null>(null);
  const [toastState, setToastState] = useState<{
    msg: string;
    undoNote?: NoteEntry;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const addTagBtnRef = useRef<HTMLButtonElement | null>(null);
  const feedRef = useRef<HTMLElement | null>(null);

  // Pointer-based Drag-to-Reorder state (with FLIP weighted animation)
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const dragRef = useRef<{
    id: string;
    lastY: number;
    offsetY: number;
    lastSwapAt: number;
  } | null>(null);
  const flipRectsRef = useRef<Map<string, number>>(new Map());

  const [isDesktopPreview, setIsDesktopPreview] = useState<boolean>(
    () => !Capacitor.isNativePlatform() && window.innerWidth >= 900
  );

  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const onResize = () => setIsDesktopPreview(window.innerWidth >= 900);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const showToast = (msg: string, undoNote?: NoteEntry) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastState({ msg, undoNote });
    toastTimerRef.current = window.setTimeout(
      () => {
        setToastState(null);
      },
      undoNote ? 5000 : 2000
    );
  };

  const handleUndoDelete = async () => {
    const target = toastState?.undoNote;
    if (!target) return;
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastState(null);
    await saveNote(target);
    setNotes((prev) => {
      if (prev.some((n) => n.id === target.id)) return prev;
      return [target, ...prev];
    });
    showToast('已撤回');
  };

  useEffect(() => {
    loadInitialData().then((data) => {
      setNotes(data.notes);
      setTags(data.tags);
      setSettings(data.settings);
      setMode(data.settings.defaultMode || 'daily');
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    const prefersDark =
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark =
      settings.theme === 'dark' ||
      (settings.theme === 'system' && prefersDark);

    document.documentElement.setAttribute(
      'data-theme',
      isDark ? 'dark' : 'light'
    );
    document.documentElement.setAttribute('data-mode', mode);
    document.documentElement.setAttribute(
      'data-layout',
      settings.layoutMode || 'regular'
    );

    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({
        style: isDark ? Style.Dark : Style.Light
      }).catch(() => {});
    }
  }, [settings.theme, settings.layoutMode, mode]);

  // Reminder Polling Timer (checks due todos every 5s)
  useEffect(() => {
    if (!loaded) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const due = notes.find(
        (n) =>
          n.isTodo &&
          !n.todoDone &&
          n.remindAt &&
          !n.reminded &&
          n.remindAt <= now
      );
      if (due && !activeReminder) {
        setActiveReminder(due);
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [loaded, notes, activeReminder]);

  // Android Back Handler
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (activeReminder) setActiveReminder(null);
      else if (previewImage) setPreviewImage(null);
      else if (composerOpen) {
        setComposerOpen(false);
        setEditingNote(null);
      } else if (tagManagerOpen) setTagManagerOpen(false);
      else if (settingsOpen) setSettingsOpen(false);
      else if (searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
      } else if (!canGoBack) {
        CapApp.exitApp();
      }
    });
    return () => {
      listener.then((l) => l.remove());
    };
  }, [
    activeReminder,
    previewImage,
    composerOpen,
    tagManagerOpen,
    settingsOpen,
    searchOpen
  ]);

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const modeTags = useMemo(
    () => tags.filter((t) => t.mode === mode || t.mode === 'both'),
    [tags, mode]
  );

  const allTodos = useMemo(
    () =>
      notes
        .filter((n) => n.mode === 'daily' || n.isTodo)
        .sort((a, b) => {
          if (Boolean(a.todoDone) !== Boolean(b.todoDone)) {
            return a.todoDone ? 1 : -1;
          }
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          const ah = typeof a.sortOrder === 'number';
          const bh = typeof b.sortOrder === 'number';
          if (ah && bh && a.sortOrder !== b.sortOrder) {
            return (a.sortOrder as number) - (b.sortOrder as number);
          }
          if (ah !== bh) return ah ? -1 : 1;
          return b.createdAt - a.createdAt;
        }),
    [notes]
  );

  // Sync ALL unfinished daily / todo items to Android Home Screen Widget
  useEffect(() => {
    if (!loaded) return;
    const pendingTexts = allTodos
      .filter((t) => !t.todoDone)
      .slice(0, 4)
      .map((t) => t.content || '待办事项');
    syncNativeWidgetTodos(pendingTexts);
  }, [loaded, allTodos]);

  // Also refresh widget whenever Android app returns to foreground/background
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !loaded) return;
    const sub = CapApp.addListener('appStateChange', () => {
      const pendingTexts = allTodos
        .filter((t) => !t.todoDone)
        .slice(0, 4)
        .map((t) => t.content || '待办事项');
      syncNativeWidgetTodos(pendingTexts);
    });
    return () => {
      sub.then((l) => l.remove());
    };
  }, [loaded, allTodos]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (n.mode !== mode) return false;
        if (
          selectedFilterTag !== 'all' &&
          !n.tagIds.includes(selectedFilterTag)
        ) {
          return false;
        }
        if (!q) return true;
        if (n.content.toLowerCase().includes(q)) return true;
        if (n.experimentCode && n.experimentCode.toLowerCase().includes(q)) {
          return true;
        }
        for (const tid of n.tagIds) {
          if (tagMap.get(tid)?.name.toLowerCase().includes(q)) return true;
        }
        for (const p of n.labParams) {
          if (
            p.key.toLowerCase().includes(q) ||
            p.value.toLowerCase().includes(q)
          ) {
            return true;
          }
        }
        return false;
      })
      .sort((a, b) => {
        // In Daily mode, unfinished items always stay above completed items
        if (mode === 'daily') {
          const aDone = Boolean(a.todoDone);
          const bDone = Boolean(b.todoDone);
          if (aDone !== bDone) return aDone ? 1 : -1;
          if (!aDone) {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            const aHasOrder = typeof a.sortOrder === 'number';
            const bHasOrder = typeof b.sortOrder === 'number';
            if (aHasOrder && bHasOrder && a.sortOrder !== b.sortOrder) {
              return (a.sortOrder as number) - (b.sortOrder as number);
            }
            if (aHasOrder !== bHasOrder) return aHasOrder ? -1 : 1;
            return b.createdAt - a.createdAt;
          }
          return b.updatedAt - a.updatedAt;
        }
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const aHasOrder = typeof a.sortOrder === 'number';
        const bHasOrder = typeof b.sortOrder === 'number';
        if (aHasOrder && bHasOrder && a.sortOrder !== b.sortOrder) {
          return (a.sortOrder as number) - (b.sortOrder as number);
        }
        if (aHasOrder !== bHasOrder) return aHasOrder ? -1 : 1;
        return b.createdAt - a.createdAt;
      });
  }, [notes, mode, selectedFilterTag, searchQuery, tagMap]);

  const activeDailyNotes = useMemo(
    () => (mode === 'daily' ? filteredNotes.filter((n) => !n.todoDone) : filteredNotes),
    [filteredNotes, mode]
  );

  const doneDailyNotes = useMemo(
    () => (mode === 'daily' ? filteredNotes.filter((n) => Boolean(n.todoDone)) : []),
    [filteredNotes, mode]
  );

  const captureFlipPositions = () => {
    if (!feedRef.current) return;
    const map = new Map<string, number>();
    feedRef.current
      .querySelectorAll<HTMLElement>('[data-reorderable="true"]')
      .forEach((el) => {
        if (el.dataset.noteId) {
          map.set(el.dataset.noteId, el.getBoundingClientRect().top);
        }
      });
    flipRectsRef.current = map;
  };

  // Close card menu when clicking anywhere outside
  useEffect(() => {
    if (!openMenuNoteId) return;
    const close = () => setOpenMenuNoteId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuNoteId]);

  // Smooth weighted FLIP glide whenever reorderable cards change order
  useLayoutEffect(() => {
    const prevMap = flipRectsRef.current;
    if (prevMap.size === 0 || !feedRef.current) return;

    const currentDragging = dragRef.current?.id;
    const els = feedRef.current.querySelectorAll<HTMLElement>(
      '[data-reorderable="true"]'
    );
    els.forEach((el) => {
      const id = el.dataset.noteId;
      if (!id || id === currentDragging) return;
      const prevTop = prevMap.get(id);
      if (prevTop === undefined) return;
      const newTop = el.getBoundingClientRect().top;
      const dy = prevTop - newTop;
      if (Math.abs(dy) > 1) {
        el.style.transition = 'none';
        el.style.transform = `translate3d(0, ${dy}px, 0)`;
        void el.getBoundingClientRect();
        el.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
        window.setTimeout(() => {
          el.style.transition = '';
          el.style.transform = '';
        }, 360);
      }
    });
    flipRectsRef.current = new Map();
  }, [activeDailyNotes]);

  const handleDragPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    noteId: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    triggerHaptic('light', settings.hapticsEnabled);

    const activeMode = mode;
    setOpenMenuNoteId(null);
    setSettlingId(null);
    dragRef.current = { id: noteId, lastY: e.clientY, offsetY: 0, lastSwapAt: 0 };
    setDraggingId(noteId);
    setDragOffsetY(0);

    const onMove = (ev: PointerEvent) => {
      const state = dragRef.current;
      if (!state || !feedRef.current) return;

      const delta = ev.clientY - state.lastY;
      state.lastY = ev.clientY;
      state.offsetY += delta;
      setDragOffsetY(state.offsetY);

      if (Date.now() - state.lastSwapAt < 110) return;

      const cards = Array.from(
        feedRef.current.querySelectorAll<HTMLElement>('[data-reorderable="true"]')
      );
      const currentIdx = cards.findIndex(
        (el) => el.dataset.noteId === state.id
      );
      if (currentIdx === -1) return;

      const currentRect = cards[currentIdx].getBoundingClientRect();
      const liveCenterY =
        currentRect.top + currentRect.height / 2 + state.offsetY;

      let swapTargetIdx = -1;
      if (currentIdx > 0) {
        const prevRect = cards[currentIdx - 1].getBoundingClientRect();
        if (liveCenterY < prevRect.top + prevRect.height * 0.62) {
          swapTargetIdx = currentIdx - 1;
        }
      }
      if (swapTargetIdx === -1 && currentIdx < cards.length - 1) {
        const nextRect = cards[currentIdx + 1].getBoundingClientRect();
        if (liveCenterY > nextRect.top + nextRect.height * 0.38) {
          swapTargetIdx = currentIdx + 1;
        }
      }

      if (swapTargetIdx !== -1) {
        const targetId = cards[swapTargetIdx].dataset.noteId;
        if (!targetId) return;

        captureFlipPositions();
        state.lastSwapAt = Date.now();
        const targetRect = cards[swapTargetIdx].getBoundingClientRect();
        const deltaSlot = targetRect.top - currentRect.top;
        state.offsetY -= deltaSlot;
        setDragOffsetY(state.offsetY);

        triggerHaptic('selection', settings.hapticsEnabled);
        setNotes((prev) => {
          const orderedActive = prev
            .filter(
              (n) =>
                n.mode === activeMode &&
                (activeMode === 'daily' ? !n.todoDone : true)
            )
            .sort((a, b) => {
              if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
              const ah = typeof a.sortOrder === 'number';
              const bh = typeof b.sortOrder === 'number';
              if (ah && bh && a.sortOrder !== b.sortOrder) {
                return (a.sortOrder as number) - (b.sortOrder as number);
              }
              if (ah !== bh) return ah ? -1 : 1;
              return b.createdAt - a.createdAt;
            });

          const from = orderedActive.findIndex((n) => n.id === state.id);
          const to = orderedActive.findIndex((n) => n.id === targetId);
          if (from === -1 || to === -1) return prev;

          const reordered = [...orderedActive];
          const [moved] = reordered.splice(from, 1);
          reordered.splice(to, 0, moved);

          const orderMap = new Map<string, number>();
          reordered.forEach((item, idx) => orderMap.set(item.id, idx));

          return prev.map((n) =>
            orderMap.has(n.id) ? { ...n, sortOrder: orderMap.get(n.id) } : n
          );
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      const releasedId = dragRef.current?.id || null;
      dragRef.current = null;
      setDraggingId(null);
      setSettlingId(releasedId);
      setDragOffsetY(0);

      if (releasedId) {
        window.setTimeout(() => {
          setSettlingId((curr) => (curr === releasedId ? null : curr));
        }, 320);
      }

      // Persist updated sortOrder to IndexedDB
      setNotes((latest) => {
        latest
          .filter(
            (n) =>
              n.mode === activeMode &&
              (activeMode === 'daily' ? !n.todoDone : true) &&
              typeof n.sortOrder === 'number'
          )
          .forEach((n) => {
            saveNote(n);
          });
        return latest;
      });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleModeChange = (nextMode: AppMode) => {
    if (nextMode === mode) return;
    triggerHaptic('selection', settings.hapticsEnabled);
    setMode(nextMode);
    setSelectedFilterTag('all');
  };

  const handleSaveNote = async (entry: NoteEntry) => {
    const exists = notes.some((n) => n.id === entry.id);
    let finalEntry = entry;
    if (!exists) {
      const existingOrders = notes
        .filter((n) => n.mode === entry.mode && typeof n.sortOrder === 'number')
        .map((n) => n.sortOrder as number);
      if (existingOrders.length > 0) {
        finalEntry = { ...entry, sortOrder: Math.min(...existingOrders) - 1 };
      }
    }
    await saveNote(finalEntry);
    if (finalEntry.isTodo && !finalEntry.todoDone && finalEntry.remindAt) {
      scheduleNativeReminder(
        finalEntry.id,
        finalEntry.content || '待办提醒',
        finalEntry.remindAt
      );
    }
    setNotes((prev) => {
      return exists
        ? prev.map((n) => (n.id === finalEntry.id ? finalEntry : n))
        : [finalEntry, ...prev];
    });
    if (finalEntry.mode !== mode) setMode(finalEntry.mode);
    setComposerOpen(false);
    setEditingNote(null);
    setComposerInitialVoice(false);
    setComposerInitialTodo(false);
    showToast('已保存');
  };

  const handleToggleTodo = async (note: NoteEntry) => {
    triggerHaptic('light', settings.hapticsEnabled);
    captureFlipPositions();
    const updated: NoteEntry = {
      ...note,
      todoDone: !note.todoDone,
      reminded: !note.todoDone ? true : note.reminded,
      updatedAt: Date.now()
    };
    await saveNote(updated);
    setNotes((prev) => prev.map((n) => (n.id === note.id ? updated : n)));
  };

  const handleToggleLabStep = async (note: NoteEntry, stepId: string) => {
    if (!note.labSteps) return;
    triggerHaptic('light', settings.hapticsEnabled);
    const updated: NoteEntry = {
      ...note,
      labSteps: note.labSteps.map((s) =>
        s.id === stepId ? { ...s, done: !s.done } : s
      ),
      updatedAt: Date.now()
    };
    await saveNote(updated);
    setNotes((prev) => prev.map((n) => (n.id === note.id ? updated : n)));
  };

  const handleTogglePin = async (note: NoteEntry) => {
    triggerHaptic('light', settings.hapticsEnabled);
    const updated = { ...note, pinned: !note.pinned, updatedAt: Date.now() };
    await saveNote(updated);
    setNotes((prev) => prev.map((n) => (n.id === note.id ? updated : n)));
  };

  const handleDeleteNote = async (note: NoteEntry) => {
    await deleteNoteById(note.id);
    setNotes((prev) => prev.filter((n) => n.id !== note.id));
    showToast('已删除', note);
  };

  const handleSaveTag = async (tag: BubbleTag) => {
    await saveTag(tag);
    setTags((prev) => {
      const exists = prev.some((t) => t.id === tag.id);
      return exists
        ? prev.map((t) => (t.id === tag.id ? tag : t))
        : [...prev, tag];
    });
  };

  const handleCreateQuickTag = (name: string, tagMode: AppMode): BubbleTag => {
    const newTag: BubbleTag = {
      id: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      mode: tagMode,
      tone: tagMode === 'lab' ? 'cobalt' : 'sand',
      order: tags.length + 1
    };
    handleSaveTag(newTag);
    return newTag;
  };

  const handleDeleteTag = async (id: string) => {
    await deleteTagById(id);
    setTags((prev) => prev.filter((t) => t.id !== id));
    if (selectedFilterTag === id) setSelectedFilterTag('all');
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    setSettings(next);
    await saveAppSettings(next);
  };

  const handleImportData = async (payload: {
    notes: NoteEntry[];
    tags: BubbleTag[];
  }) => {
    await importFullDataset(payload);
    const fresh = await loadInitialData();
    setNotes(fresh.notes);
    setTags(fresh.tags);
  };

  const openComposer = (opts?: {
    targetMode?: AppMode;
    voice?: boolean;
    todo?: boolean;
  }) => {
    triggerHaptic('light', settings.hapticsEnabled);
    const targetMode = opts?.targetMode || mode;
    setMode(targetMode);
    setComposerMode(targetMode);
    setEditingNote(null);
    setComposerInitialVoice(Boolean(opts?.voice));
    setComposerInitialTodo(Boolean(opts?.todo));
    setComposerOpen(true);
  };

  const handleReminderComplete = async () => {
    if (!activeReminder) return;
    const updated: NoteEntry = {
      ...activeReminder,
      todoDone: true,
      reminded: true,
      updatedAt: Date.now()
    };
    await saveNote(updated);
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    setActiveReminder(null);
  };

  const handleReminderSnooze = async () => {
    if (!activeReminder) return;
    const updated: NoteEntry = {
      ...activeReminder,
      remindAt: Date.now() + 10 * 60 * 1000,
      reminded: false,
      updatedAt: Date.now()
    };
    await saveNote(updated);
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    setActiveReminder(null);
    showToast('10 分钟后再次提醒');
  };

  const handleReminderDismiss = async () => {
    if (!activeReminder) return;
    const updated: NoteEntry = {
      ...activeReminder,
      reminded: true
    };
    await saveNote(updated);
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    setActiveReminder(null);
  };

  if (!loaded) return null;

  const appContent = (
    <div className="app-shell">
      {toastState && (
        <div className="apple-toast">
          <span>{toastState.msg}</span>
          {toastState.undoNote && (
            <button
              type="button"
              className="toast-undo-btn"
              onClick={handleUndoDelete}
            >
              撤回
            </button>
          )}
        </div>
      )}

      {/* Archival Folder Divider Header */}
      <header className="top-header">
        <div className="folder-tray">
          <div className="folder-tabs-group" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'daily'}
              className={`folder-ear ${mode === 'daily' ? 'active' : ''}`}
              onClick={() => handleModeChange('daily')}
            >
              日常
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'lab'}
              className={`folder-ear ${mode === 'lab' ? 'active' : ''}`}
              onClick={() => handleModeChange('lab')}
            >
              实验室
            </button>
          </div>

          <div className="folder-tray-actions">
            <button
              type="button"
              className={`icon-btn ${searchOpen ? 'active' : ''}`}
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQuery('');
              }}
              aria-label="搜索"
            >
              <Search size={18} strokeWidth={1.8} />
            </button>
            <button
              ref={settingsBtnRef}
              type="button"
              className="icon-btn"
              onClick={() => setSettingsOpen(true)}
              aria-label="设置"
            >
              <Settings size={18} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        <div className="folder-sheet-head">
          {searchOpen && (
            <div className="search-wrap">
              <div className="search-box">
                <Search size={15} color="var(--ink-tertiary)" />
                <input
                  autoFocus
                  placeholder="搜索"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    style={{ color: 'var(--ink-tertiary)', display: 'flex' }}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Bubble Tag Rail */}
          <div className="bubble-rail">
            <button
              type="button"
              className={`bubble-pill all-pill ${
                selectedFilterTag === 'all' ? 'selected' : ''
              }`}
              onClick={() => setSelectedFilterTag('all')}
            >
              全部
            </button>

            {modeTags.map((tag) => {
              const active = selectedFilterTag === tag.id;
              return (
                <button
                  key={tag.id}
                  type="button"
                  className={`bubble-pill tone-${tag.tone} ${
                    active ? 'selected' : ''
                  }`}
                  onClick={() => setSelectedFilterTag(active ? 'all' : tag.id)}
                >
                  {tag.name}
                </button>
              );
            })}

            <button
              ref={addTagBtnRef}
              type="button"
              className="bubble-add-circle"
              onClick={() => setTagManagerOpen(true)}
              aria-label="添加标签"
            >
              <Plus size={15} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Feed */}
      <main className="feed-container" ref={feedRef}>
        {filteredNotes.length > 0 ? (
          <>
            {activeDailyNotes.map((note) => {
              const elevated =
                draggingId === note.id ||
                settlingId === note.id ||
                openMenuNoteId === note.id;
              return (
                <div
                  key={note.id}
                  data-note-id={note.id}
                  data-reorderable="true"
                  style={{
                    position: 'relative',
                    zIndex: elevated ? 50 : 1
                  }}
                >
                  <NoteCard
                    note={note}
                    tagMap={tagMap}
                    draggable={!searchQuery}
                    isDragging={draggingId === note.id}
                    isSettling={settlingId === note.id}
                    dragOffsetY={draggingId === note.id ? dragOffsetY : 0}
                    menuOpen={openMenuNoteId === note.id}
                    onToggleMenu={setOpenMenuNoteId}
                    onDragHandlePointerDown={handleDragPointerDown}
                    onEdit={(n) => {
                      setEditingNote(n);
                      setComposerMode(n.mode);
                      setComposerInitialVoice(false);
                      setComposerInitialTodo(false);
                      setComposerOpen(true);
                    }}
                    onToggleTodo={handleToggleTodo}
                    onToggleLabStep={handleToggleLabStep}
                    onTogglePin={handleTogglePin}
                    onDelete={handleDeleteNote}
                    onPreviewImage={(att) => setPreviewImage(att)}
                  />
                </div>
              );
            })}

            {mode === 'daily' && doneDailyNotes.length > 0 && (
              <>
                <div className="done-section-divider">
                  <span>已完成 · {doneDailyNotes.length}</span>
                </div>
                {doneDailyNotes.map((note) => (
                  <div
                    key={note.id}
                    style={{
                      position: 'relative',
                      zIndex: openMenuNoteId === note.id ? 50 : 1
                    }}
                  >
                    <NoteCard
                      note={note}
                      tagMap={tagMap}
                      menuOpen={openMenuNoteId === note.id}
                      onToggleMenu={setOpenMenuNoteId}
                      onEdit={(n) => {
                        setEditingNote(n);
                        setComposerMode(n.mode);
                        setComposerInitialVoice(false);
                        setComposerInitialTodo(false);
                        setComposerOpen(true);
                      }}
                      onToggleTodo={handleToggleTodo}
                      onTogglePin={handleTogglePin}
                      onDelete={handleDeleteNote}
                      onPreviewImage={(att) => setPreviewImage(att)}
                    />
                  </div>
                ))}
              </>
            )}
          </>
        ) : (
          <div className="empty-state">暂无记录</div>
        )}
      </main>

      {/* Floating Bottom Bar */}
      <div className="floating-dock">
        <div className="floating-dock-inner">
          <div
            className="quick-trigger-bar"
            role="button"
            tabIndex={0}
            onClick={() => openComposer()}
          >
            <span>{mode === 'lab' ? '记实验…' : '记一条…'}</span>
            <div
              className="quick-trigger-icons"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => openComposer({ voice: true })}
                aria-label="语音"
                style={{ display: 'flex', color: 'inherit' }}
              >
                <Mic size={18} />
              </button>
              <button
                type="button"
                onClick={() => openComposer()}
                aria-label="图片"
                style={{ display: 'flex', color: 'inherit' }}
              >
                <ImageIcon size={18} />
              </button>
            </div>
          </div>

          <button
            type="button"
            className="fab-primary"
            onClick={() => openComposer()}
            aria-label="新建"
          >
            <Plus size={23} strokeWidth={2.3} />
          </button>
        </div>
      </div>

      {/* Animated Floating Cards */}
      <FloatingModal
        open={composerOpen}
        origin="bottom"
        bare
        onClose={() => {
          setComposerOpen(false);
          setComposerInitialVoice(false);
          setComposerInitialTodo(false);
        }}
      >
        <ComposerSheet
          initialMode={composerMode}
          editingNote={editingNote}
          tags={tags}
          speechLang={settings.speechLang}
          hapticsEnabled={settings.hapticsEnabled}
          initialOpenVoice={composerInitialVoice}
          initialTodo={composerInitialTodo}
          onSave={handleSaveNote}
          onCreateQuickTag={handleCreateQuickTag}
          onClose={() => {
            setComposerOpen(false);
            setComposerInitialVoice(false);
            setComposerInitialTodo(false);
          }}
        />
      </FloatingModal>

      <FloatingModal
        open={tagManagerOpen}
        origin="bottom"
        compact
        onClose={() => setTagManagerOpen(false)}
      >
        <TagManagerSheet
          tags={tags}
          currentMode={mode}
          onSaveTag={handleSaveTag}
          onDeleteTag={handleDeleteTag}
          onClose={() => setTagManagerOpen(false)}
        />
      </FloatingModal>

      <FloatingModal
        open={settingsOpen}
        origin="bottom"
        compact
        onClose={() => setSettingsOpen(false)}
      >
        <SettingsSheet
          notes={notes}
          tags={tags}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onOpenTagManager={() => setTagManagerOpen(true)}
          onImportData={handleImportData}
          onToast={showToast}
          onClose={() => setSettingsOpen(false)}
        />
      </FloatingModal>

      <FloatingModal
        open={Boolean(activeReminder)}
        origin="center"
        compact
        onClose={handleReminderDismiss}
      >
        {activeReminder && (
          <ReminderAlertModal
            note={activeReminder}
            onComplete={handleReminderComplete}
            onSnooze={handleReminderSnooze}
            onDismiss={handleReminderDismiss}
          />
        )}
      </FloatingModal>

      {previewImage && (
        <div
          className="lightbox-overlay"
          onClick={() => setPreviewImage(null)}
        >
          <img src={previewImage.dataUrl} alt="" />
        </div>
      )}
    </div>
  );

  // Desktop Browser Preview: Phone Frame + Live Home Screen Widget side-by-side
  if (isDesktopPreview) {
    return (
      <div className="desktop-stage">
        <div className="phone-frame">
          <div className="phone-scroll-root">{appContent}</div>
        </div>

        <DesktopWidgetCard
          todos={allTodos}
          onToggleTodo={handleToggleTodo}
          onQuickDaily={() => openComposer({ targetMode: 'daily' })}
          onQuickTodo={() => openComposer({ targetMode: 'daily', todo: true })}
          onQuickLab={() => openComposer({ targetMode: 'lab' })}
          onQuickVoice={() => openComposer({ voice: true })}
          onTestReminder={() => {
            const target =
              allTodos.find((t) => !t.todoDone) || {
                id: 'demo-remind',
                mode: 'daily' as AppMode,
                content: '下午取离心管，核对明天样品编号',
                tagIds: [],
                attachments: [],
                labParams: [],
                isTodo: true,
                todoDone: false,
                pinned: false,
                createdAt: Date.now(),
                updatedAt: Date.now()
              };
            setActiveReminder(target);
          }}
        />
      </div>
    );
  }

  return appContent;
};
