import { openDB } from 'idb';

const DB_NAME = 'ShowcaseDB';
const DB_VERSION = 2;
const STORE_NAME = 'presentations';
const MEDIA_STORE = 'media'; // Videos, each written once instead of with every autosave

let connection = null;

/** One shared connection. It gives way when a newer version of the app, open in another tab, needs to upgrade. */
export const initDB = () => {
  connection ??= new Promise((resolve, reject) => {
    openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('timestamp', 'timestamp');
        }
        if (!db.objectStoreNames.contains(MEDIA_STORE)) db.createObjectStore(MEDIA_STORE);
      },
      blocked() {
        reject(new Error('Showcase is open in another tab. Close that tab, then reload this one.'));
      },
      blocking(_current, _blocked, event) {
        connection = null;
        event.target.close();
      },
      terminated() {
        connection = null;
      },
    }).then(resolve, (cause) => reject(new Error('Storage not available. Please check browser settings.', { cause })));
  }).catch((error) => {
    connection = null; // so that the next attempt starts afresh
    throw error;
  });
  return connection;
};

/** Tells this tab's writes from those of another. */
const WRITER = `${Date.now()}-${Math.random()}`;
const revisionOf = (saved) => (saved ? `${saved.writer}/${saved.timestamp}` : null);
/** The saved version this tab's board started from. Undefined: whatever is saved may be replaced. */
let startedFrom;
/** After the user agreed to replace what is saved. */
export const forgetSavedVersion = () => { startedFrom = undefined; };

const LEAVING_NOTE = 'showcase_leaving';
const NOTE_LIMIT = 2_000_000; // Characters of media. localStorage holds about 5 million in all.

const readNote = () => {
  try {
    const note = JSON.parse(localStorage.getItem(LEAVING_NOTE));
    return Array.isArray(note?.data?.cards) ? note : null;
  } catch {
    return null;
  }
};
/** Recognises a picture without keeping it. */
const fingerprint = (image) => (image ? `${image.length}:${image.slice(-64)}` : null);

/**
 * Notes the board while the page is closing. The browser drops IndexedDB writes at that moment but keeps localStorage.
 * That is small: where the media do not fit they stay out, and loadPresentation takes them from the last save.
 */
export const noteBeforeLeaving = (data) => {
  const size = data.cards.reduce((sum, card) => sum + (card.mediaSrc?.length ?? 0), data.background?.image?.length ?? 0);
  const write = (board) => localStorage.setItem(LEAVING_NOTE, JSON.stringify({ timestamp: data.timestamp, writer: WRITER, startedFrom, image: fingerprint(data.background?.image), data: board }));
  const writeLight = () => write({ ...data, background: { ...data.background, image: null }, cards: data.cards.map((card) => ({ ...card, mediaSrc: null })) });
  try {
    if (size > NOTE_LIMIT) return writeLight();
    try {
      write(data);
    } catch {
      writeLight(); // something else takes up the room
    }
  } catch (error) {
    console.warn('The last change may not have been saved:', error);
  }
};

/** The note, when it continues what is saved: it is newer, and no other tab has saved in between. */
const withLeavingNote = (saved) => {
  const note = readNote();
  if (!note) return saved;
  const continues = !saved || (note.timestamp > saved.timestamp && (note.writer === saved.writer || note.startedFrom === revisionOf(saved)));
  if (!continues) return saved;
  const key = (card) => `${card?.id}:${card?.timestamp}`;
  const mediaOf = new Map((Array.isArray(saved?.data?.cards) ? saved.data.cards : []).map((card) => [key(card), card?.mediaSrc]));
  const savedImage = saved?.data?.background?.image ?? null;
  return {
    ...saved,
    data: {
      ...note.data,
      background: { ...note.data.background, image: note.data.background?.image ?? (fingerprint(savedImage) === note.image ? savedImage : null) },
      cards: note.data.cards.map((card) => ({ ...card, mediaSrc: card?.mediaSrc ?? mediaOf.get(key(card)) ?? null })),
    },
  };
};

const mediaKey = (id, card) => `${id}/${card.id}:${card.timestamp}`;

/** Saves a presentation and its videos together: either all of it is stored or none. */
export const savePresentation = async (id = 'current', data) => {
  try {
    const db = await initDB();
    const tx = db.transaction([STORE_NAME, MEDIA_STORE], 'readwrite');
    const boards = tx.objectStore(STORE_NAME);
    const media = tx.objectStore(MEDIA_STORE);
    const videos = new Map(data.cards.filter((card) => card.mediaType === 'video' && card.mediaSrc).map((card) => [mediaKey(id, card), card.mediaSrc]));
    const work = async () => {
      const [saved, keys] = await Promise.all([boards.get(id), media.getAllKeys()]);
      if (saved && startedFrom !== undefined && saved.writer !== WRITER && revisionOf(saved) !== startedFrom) {
        throw Object.assign(new Error('This presentation was changed in another tab, so saving here is paused. Save this version to a file if you need it, then reload.'), { name: 'ConflictError' });
      }
      const stored = keys.filter((key) => key.startsWith(`${id}/`));
      await Promise.all([
        // First, because it is the one that can be refused outright
        boards.put({
          id,
          timestamp: data.timestamp,
          writer: WRITER,
          data: { ...data, cards: data.cards.map((card) => (card.mediaType === 'video' ? { ...card, mediaSrc: null } : card)) },
        }),
        ...stored.filter((key) => !videos.has(key)).map((key) => media.delete(key)),
        ...[...videos].filter(([key]) => !stored.includes(key)).map(([key, src]) => media.put(src, key)),
      ]);
    };
    const written = work().catch((error) => {
      try { tx.abort(); } catch { /* it has already stopped by itself */ }
      throw error;
    });
    const stopped = tx.done.catch((error) => written.then(() => { throw error; })); // The first reason is the real one
    await Promise.all([written, stopped]);
    startedFrom = `${WRITER}/${data.timestamp}`;
    const note = readNote();
    if (!note || note.timestamp <= data.timestamp) localStorage.removeItem(LEAVING_NOTE);
    return true;
  } catch (error) {
    console.error('Failed to save presentation:', error);
    if (error.name === 'QuotaExceededError') {
      throw new Error('Storage full. Please export your presentation to save it.', { cause: error });
    }
    throw error;
  }
};

/** The saved presentation, or null when there is none. Throws when it cannot be read: that is not the same as none. */
export const loadPresentation = async (id = 'current') => {
  const db = await initDB();
  const tx = db.transaction([STORE_NAME, MEDIA_STORE]);
  const stored = await tx.objectStore(STORE_NAME).get(id);
  const saved = withLeavingNote(stored);
  startedFrom = revisionOf(stored);
  if (!saved) return null;
  const { data } = saved;
  if (!Array.isArray(data?.cards)) return data;
  const cards = await Promise.all(data.cards.map(async (card) => (
    card?.mediaType === 'video' && !card.mediaSrc
      ? { ...card, mediaSrc: (await tx.objectStore(MEDIA_STORE).get(mediaKey(id, card))) ?? null }
      : card
  )));
  return { ...data, cards };
};

// Get all presentations
export const getAllPresentations = async () => {
  try {
    const db = await initDB();
    const presentations = await db.getAll(STORE_NAME);
    return presentations.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    console.error('Failed to get presentations:', error);
    return [];
  }
};

// Delete presentation
export const deletePresentation = async (id) => {
  try {
    const db = await initDB();
    await db.delete(STORE_NAME, id);
    console.log('✅ Presentation deleted');
    return true;
  } catch (error) {
    console.error('Failed to delete presentation:', error);
    return false;
  }
};

// Clear all presentations
export const clearAllPresentations = async () => {
  try {
    const db = await initDB();
    await db.clear(STORE_NAME);
    console.log('✅ All presentations cleared');
    return true;
  } catch (error) {
    console.error('Failed to clear presentations:', error);
    return false;
  }
};

// Get storage usage estimate
export const getStorageInfo = async () => {
  if ('storage' in navigator && 'estimate' in navigator.storage) {
    try {
      const estimate = await navigator.storage.estimate();
      const usage = estimate.usage || 0;
      const quota = estimate.quota || 0;
      const percentUsed = quota > 0 ? (usage / quota * 100).toFixed(2) : 0;

      return {
        usage,
        quota,
        percentUsed,
        available: quota - usage,
        usageFormatted: formatBytes(usage),
        quotaFormatted: formatBytes(quota),
        availableFormatted: formatBytes(quota - usage)
      };
    } catch (error) {
      console.error('Failed to get storage info:', error);
    }
  }

  return null;
};

// Format bytes to human readable
const formatBytes = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
};

/**
 * Moves work saved by the first versions, which used localStorage. It never replaces newer work.
 * Throws when the work is there but could not be moved, so that nobody starts afresh over it.
 */
export const migrateFromLocalStorage = async () => {
  let data;
  try {
    data = JSON.parse(localStorage.getItem('showcase_presentation'));
  } catch { /* damaged beyond reading */ }
  if (!Array.isArray(data?.cards) || await loadPresentation('current')) return false;
  await savePresentation('current', { timestamp: Date.now(), ...data });
  localStorage.removeItem('showcase_presentation');
  return true;
};
