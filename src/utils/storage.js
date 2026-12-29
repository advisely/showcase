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

const mediaKey = (id, card) => `${id}/${card.id}:${card.timestamp}`;

/** What goes in the presentations store: everything but the videos, which have a store of their own. */
const toRecord = (id, data) => ({
  id,
  timestamp: Date.now(),
  data: { ...data, cards: data.cards.map((card) => (card.mediaType === 'video' ? { ...card, mediaSrc: null } : card)) },
});

const LEAVING_NOTE = 'showcase_leaving';

/**
 * Notes the board while the page is closing. The browser drops IndexedDB writes at that moment but keeps localStorage.
 * That is small, so the media stay out: they were stored when they were added, and loadPresentation puts them back.
 */
export const noteBeforeLeaving = (data) => {
  try {
    localStorage.setItem(LEAVING_NOTE, JSON.stringify({
      timestamp: Date.now(),
      data: { ...data, background: { ...data.background, image: null }, hasBackgroundImage: Boolean(data.background?.image), cards: data.cards.map((card) => ({ ...card, mediaSrc: null })) },
    }));
  } catch (error) {
    console.warn('The last change may not have been saved:', error);
  }
};

/** The note, when it is newer than what is saved, with the media of the saved cards. */
const withLeavingNote = (saved) => {
  let note = null;
  try {
    note = JSON.parse(localStorage.getItem(LEAVING_NOTE));
  } catch { /* unreadable, so there is no note */ }
  if (!Array.isArray(note?.data?.cards) || (saved && !(note.timestamp > saved.timestamp))) return saved;
  const { hasBackgroundImage, ...data } = note.data;
  const key = (card) => `${card?.id}:${card?.timestamp}`;
  const mediaOf = new Map((Array.isArray(saved?.data?.cards) ? saved.data.cards : []).map((card) => [key(card), card.mediaSrc]));
  return {
    ...note,
    data: {
      ...data,
      background: { ...data.background, image: hasBackgroundImage ? saved?.data?.background?.image ?? null : null },
      cards: data.cards.map((card) => ({ ...card, mediaSrc: mediaOf.get(key(card)) ?? null })),
    },
  };
};

/** Saves a presentation and its videos together: either all of it is stored or none. */
export const savePresentation = async (id = 'current', data) => {
  try {
    const db = await initDB();
    const tx = db.transaction([STORE_NAME, MEDIA_STORE], 'readwrite');
    const media = tx.objectStore(MEDIA_STORE);
    const videos = new Map(data.cards.filter((card) => card.mediaType === 'video' && card.mediaSrc).map((card) => [mediaKey(id, card), card.mediaSrc]));
    const work = async () => {
      const stored = (await media.getAllKeys()).filter((key) => key.startsWith(`${id}/`));
      await Promise.all([
        // First, because it is the one that can be refused outright
        tx.objectStore(STORE_NAME).put(toRecord(id, data)),
        ...stored.filter((key) => !videos.has(key)).map((key) => media.delete(key)),
        ...[...videos].filter(([key]) => !stored.includes(key)).map(([key, src]) => media.put(src, key)),
      ]);
    };
    const written = work().catch((error) => {
      try { tx.abort(); } catch { /* it has already stopped by itself */ }
      throw error;
    });
    await Promise.all([written, tx.done]);
    localStorage.removeItem(LEAVING_NOTE);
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
  const saved = withLeavingNote(await tx.objectStore(STORE_NAME).get(id));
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

/** Moves work saved by the first versions, which used localStorage. It never replaces newer work. */
export const migrateFromLocalStorage = async () => {
  try {
    const oldData = localStorage.getItem('showcase_presentation');
    if (!oldData) return false;
    const data = JSON.parse(oldData);
    if (!Array.isArray(data?.cards) || await loadPresentation('current')) return false;
    await savePresentation('current', data);
    localStorage.removeItem('showcase_presentation');
    return true;
  } catch (error) {
    console.error('Migration failed:', error);
    return false;
  }
};
