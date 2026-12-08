import type { DjSettings, TrackItem } from '../types/dj';
import { DEFAULT_EQ_BANDS } from '../audio/audioControlLogic';

const DB_NAME = 'minieventdj-mobile-audio-db';
const DB_VERSION = 1;
const STORE_NAME = 'audio_blobs';
const STATE_STORAGE_KEY = 'minieventdj-mobile-state-v1';

export interface PersistedAppState {
  library: TrackItem[];
  queueIds: string[];
  settings: DjSettings;
  seededDemo: boolean;
}

export const DEFAULT_SETTINGS: DjSettings = {
  autoTrim: true,
  fadeDuration: 0.65,
  tempo: 100,
  masterVolume: 90,
  toneBoost: false,
  eqEnabled: true,
  eqBands: DEFAULT_EQ_BANDS,
  librarySort: 'date',
  librarySortDirection: 'desc',
};

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB không khả dụng trên trình duyệt này'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Không mở được kho nhạc cục bộ'));
  });
}

export async function saveAudioBlob(trackId: string, blob: Blob): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful fallback to in-memory blob map when IndexedDB is restricted
  }
}

export async function getAudioBlob(trackId: string): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    const result = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(trackId);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteAudioBlob(trackId: string): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function clearAudioBlobs(): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export function loadPersistedState(): PersistedAppState | null {
  try {
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    if (!Array.isArray(parsed.library)) return null;
    return {
      library: parsed.library,
      queueIds: Array.isArray(parsed.queueIds) ? parsed.queueIds : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        eqBands:
          Array.isArray(parsed.settings?.eqBands) && parsed.settings.eqBands.length === 5
            ? parsed.settings.eqBands
            : DEFAULT_EQ_BANDS,
      },
      seededDemo: Boolean(parsed.seededDemo),
    };
  } catch {
    return null;
  }
}

export function savePersistedState(state: PersistedAppState): void {
  try {
    localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota exceeded - ignore silently
  }
}
