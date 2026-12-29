import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import useStore from '../../src/store/useStore';
import { serializePresentation } from '../../src/utils/presentation';
import * as storage from '../../src/utils/storage';

const store = () => useStore.getState();
const stored = () => storage.loadPresentation('current');
const image = { mediaType: 'image', mediaSrc: 'data:image/png;base64,AA', orientation: 'landscape', position: { x: 0, y: 0 }, size: { width: 300, height: 200 } };
const video = { ...image, mediaType: 'video', mediaSrc: 'data:video/mp4;base64,AAAA', videoFilename: 'v.mp4' };
const mediaKeys = async () => (await storage.initDB()).getAllKeys('media');

beforeEach(async () => {
  const db = await storage.initDB();
  await Promise.all([db.clear('presentations'), db.clear('media')]);
  store().newPresentation();
  store().setAutoSaveEnabled(true);
  localStorage.clear();
  store().saveToStorage.flush();
});
afterEach(() => store().saveToStorage.flush());

describe('saving in the browser', () => {
  test('a video is still there after a reload, and is stored once', async () => {
    store().addCard(video);
    await store().saveToStorage('one');
    store().updateCard('card-0', { position: { x: 9, y: 9 } });
    await store().saveToStorage('two');
    expect(await mediaKeys()).toHaveLength(1);
    store().newPresentation();
    expect(await store().loadFromStorage()).toBe(true);
    expect(store().cards[0]).toMatchObject({ mediaSrc: video.mediaSrc, position: { x: 9, y: 9 } });
  });

  test('the video of a deleted card does not stay behind', async () => {
    store().addCard(video);
    await store().saveToStorage('one');
    store().deleteCard('card-0');
    await store().saveToStorage('two');
    expect(await mediaKeys()).toEqual([]);
  });

  test('a manual save happens even when autosave is off and another change follows at once', async () => {
    store().setAutoSaveEnabled(false);
    store().addCard(image);
    const manual = store().saveToStorage('mine');
    store().saveToStorage();
    expect(await manual).toBe(true);
    expect((await stored()).cards).toHaveLength(1);
    expect(store().lastSavedFileName).toBe('mine');
  });

  test('the first change is written at once, a later one when flushed', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.advanceTimersByTime(5000); // whatever an earlier test left waiting is over
      store().addCard(image);
      await store().saveToStorage();
      expect((await stored()).cards).toHaveLength(1);
      store().addCard(image);
      store().saveToStorage();
      expect((await stored()).cards).toHaveLength(1);
      await store().saveToStorage.flush();
      expect((await stored()).cards).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('leaving the page', () => {
    /** The board after the browser dropped every write that was not finished. */
    const comeBack = async (boardThen) => {
      await (await storage.initDB()).put('presentations', boardThen);
      store().newPresentation();
      await store().loadFromStorage();
    };
    const boardInDb = async () => (await storage.initDB()).get('presentations', 'current');

    test('a change whose save is still under way is kept', async () => {
      store().addCard(image);
      await store().saveToStorage('before');
      const before = await boardInDb();
      await new Promise((done) => { setTimeout(done, 5); });
      store().updateCard('card-0', { position: { x: 77, y: 0 } });
      const saving = store().saveToStorage('under way');
      store().saveToStorage.beforeLeaving();
      const note = localStorage.getItem('showcase_leaving');
      await saving;
      localStorage.setItem('showcase_leaving', note);
      await comeBack(before);
      expect(store().cards[0].position.x).toBe(77);
    });

    test('no note is left when everything is stored', async () => {
      store().addCard(image);
      await store().saveToStorage('all');
      store().saveToStorage.beforeLeaving();
      expect(localStorage.getItem('showcase_leaving')).toBeNull();
    });

    test('media too large for the note come from the last save, and a replaced background does not return', async () => {
      const large = { ...image, mediaSrc: `data:image/png;base64,${'A'.repeat(2_000_000)}` };
      store().addCard(large);
      store().addCard(video);
      store().setBackground({ ...store().background, mode: 'image', image: 'data:image/png;base64,OLD0' });
      await store().saveToStorage('before');
      const same = { ...serializePresentation(store()), timestamp: Date.now() + 10 };
      storage.noteBeforeLeaving(same);
      expect(localStorage.getItem('showcase_leaving').length).toBeLessThan(10_000);
      const kept = await stored();
      expect(kept.cards.map((c) => c.mediaSrc)).toEqual([large.mediaSrc, video.mediaSrc]);
      expect(kept.background.image).toBe('data:image/png;base64,OLD0');

      storage.noteBeforeLeaving({ ...same, background: { ...same.background, image: 'data:image/png;base64,NEW0' } });
      expect((await stored()).background.image).toBeNull();
    });

    test('when the full note does not fit, it is kept without media', async () => {
      store().addCard(image);
      await store().saveToStorage('before');
      const setItem = Storage.prototype.setItem;
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function limited(key, value) {
        if (value.includes('data:image')) throw new DOMException('full', 'QuotaExceededError');
        setItem.call(this, key, value);
      });
      storage.noteBeforeLeaving({ ...serializePresentation(store()), projectName: 'Last change', timestamp: Date.now() + 10 });
      vi.restoreAllMocks();
      expect(await stored()).toMatchObject({ projectName: 'Last change', cards: [{ mediaSrc: image.mediaSrc }] });
    });

    test('an old or damaged note, or one another tab has overtaken, is ignored', async () => {
      store().addCard(image);
      await store().saveToStorage('mine');
      const board = await boardInDb();
      const note = (more) => localStorage.setItem('showcase_leaving', JSON.stringify({ writer: board.writer, timestamp: board.timestamp + 5, data: { cards: [] }, ...more }));
      note();
      expect((await stored()).cards).toHaveLength(0);
      note({ timestamp: board.timestamp - 5 });
      expect((await stored()).cards).toHaveLength(1);
      note({ writer: 'another tab', startedFrom: 'something older' });
      expect((await stored()).cards).toHaveLength(1);
      localStorage.setItem('showcase_leaving', '{broken');
      expect((await stored()).cards).toHaveLength(1);
      await store().saveToStorage('again');
      expect(localStorage.getItem('showcase_leaving')).toBeNull();
    });
  });

  describe('two tabs', () => {
    const saveInOtherTab = async (cards) => (await storage.initDB()).put('presentations', { id: 'current', timestamp: Date.now(), writer: 'other tab', data: { cards } });

    test('a tab does not overwrite what another saved since, until the user says so', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      store().addCard(image);
      await store().saveToStorage('mine');
      await saveInOtherTab([{ ...image, id: 'card-0' }, { ...image, id: 'card-1' }]);
      expect(await store().saveToStorage('stale')).toBe(false);
      expect(store().storageError).toMatch(/another tab/);
      expect(store().storagePaused).toBe(true);
      expect((await (await storage.initDB()).get('presentations', 'current')).data.cards).toHaveLength(2);

      store().newPresentation(); // the user was asked first
      expect(await store().saveToStorage('mine now')).toBe(true);
      await saveInOtherTab([]);
      expect(await store().saveToStorage('stale again')).toBe(false);
    });

    test('a tab that opened the latest version saves over it', async () => {
      await saveInOtherTab([{ ...image, id: 'card-0' }]);
      await store().loadFromStorage();
      store().addCard(image);
      expect(await store().saveToStorage('next')).toBe(true);
    });
  });

  test('a new card never takes the ID of a loaded one', async () => {
    store().addCard({ ...image, id: 'card-6' });
    await store().saveToStorage('one');
    await store().loadFromStorage();
    expect(store().addCard(image).id).toBe('card-7');
  });

  test('saved work that cannot be opened is not overwritten, until the user starts afresh', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = await storage.initDB();
    await db.put('presentations', { id: 'current', timestamp: 1, data: { precious: true } });
    expect(await store().loadFromStorage()).toBe(false);
    store().addCard(image);
    store().saveToStorage();
    await store().saveToStorage.flush();
    expect(await store().saveToStorage('manual')).toBe(false);
    expect(await stored()).toEqual({ precious: true });
    expect(store().storageError).toMatch(/saving is paused/);

    store().newPresentation();
    expect(await store().saveToStorage('fresh')).toBe(true);
  });

  test('nothing is written before the saved work was read', async () => {
    await (await storage.initDB()).put('presentations', { id: 'current', timestamp: 1, data: { cards: [{ ...image, id: 'card-0' }] } });
    useStore.setState({ ...useStore.getInitialState() });
    expect(await store().saveToStorage('too early')).toBe(false);
    expect((await stored()).cards).toHaveLength(1);
    await store().loadFromStorage();
    expect(await store().saveToStorage('now')).toBe(true);
  });

  test('a failed write leaves the earlier save whole and is reported', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    store().addCard(video);
    await store().saveToStorage('good');
    store().updateCard('card-0', { timestamp: 1 }); // another media key, so the old one would be deleted
    useStore.setState({ projectName: () => {} }); // a function cannot be stored
    expect(await store().saveToStorage('bad')).toBe(false);
    expect(store().storageError).toBeTruthy();
    expect((await stored()).cards[0].mediaSrc).toBe(video.mediaSrc);
  });

  test('a card saved by v2.4 without its video is kept and reported', async () => {
    const db = await storage.initDB();
    await db.put('presentations', { id: 'current', timestamp: 1, data: { cards: [{ ...video, id: 'card-0', mediaSrc: null, timestamp: 3 }] } });
    expect(await store().loadFromStorage()).toBe(true);
    expect(store().cards).toHaveLength(1);
    expect(store().notification.message).toMatch(/never saved/);
  });

  test('work from the first versions moves over, but never over newer work', async () => {
    const old = JSON.stringify({ cards: [{ ...image, id: 'card-0' }] });
    localStorage.setItem('showcase_presentation', old);
    expect(await storage.migrateFromLocalStorage()).toBe(true);
    expect((await stored()).cards).toHaveLength(1);

    localStorage.setItem('showcase_presentation', JSON.stringify({ cards: [] }));
    expect(await storage.migrateFromLocalStorage()).toBe(false);
    expect((await stored()).cards).toHaveLength(1);
    expect(localStorage.getItem('showcase_presentation')).not.toBeNull();
  });

  test('work from the first versions that cannot be moved pauses saving instead of being left behind', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.setItem('showcase_presentation', JSON.stringify({ cards: [{ ...image, id: 'card-0' }] }));
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(await store().loadFromStorage()).toBe(false);
    put.mockRestore();
    expect(store()).toMatchObject({ storagePaused: true, storageError: expect.stringContaining('Storage full') });
    expect(await store().loadFromStorage()).toBe(true);
    expect(store().cards).toHaveLength(1);
  });

  test('a board saved by v2.4 opens after the storage upgrade', async () => {
    vi.resetModules();
    const { IDBFactory } = await import('fake-indexeddb');
    vi.stubGlobal('indexedDB', new IDBFactory());
    const { openDB } = await import('idb');
    const old = await openDB('ShowcaseDB', 1, { upgrade: (db) => { db.createObjectStore('presentations', { keyPath: 'id' }).createIndex('timestamp', 'timestamp'); } });
    await old.put('presentations', { id: 'current', timestamp: 1, data: { cards: [{ ...image, id: 'card-0' }] } });
    const fresh = await import('../../src/utils/storage');
    await expect(fresh.loadPresentation()).rejects.toThrow('open in another tab');
    old.close();
    expect((await fresh.loadPresentation()).cards).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});
