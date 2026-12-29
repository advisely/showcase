import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import useStore from '../../src/store/useStore';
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

  test('flush writes a waiting autosave at once', async () => {
    store().addCard(image);
    store().saveToStorage();
    await store().saveToStorage.flush();
    expect((await stored()).cards).toHaveLength(1);
  });

  test('a change made while the page closes is there next time, with its media', async () => {
    store().addCard(image);
    store().addCard(video);
    store().setBackground({ ...store().background, mode: 'image', image: 'data:image/png;base64,BB' });
    await store().saveToStorage('before');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10);
    store().updateCard('card-0', { position: { x: 77, y: 0 } });
    storage.noteBeforeLeaving(store()); // what is left when the browser drops the real save
    expect(localStorage.getItem('showcase_leaving')).not.toContain('data:');

    store().newPresentation();
    await store().loadFromStorage();
    expect(store().cards.map((c) => c.mediaSrc)).toEqual([image.mediaSrc, video.mediaSrc]);
    expect(store().cards[0].position.x).toBe(77);
    expect(store().background.image).toBe('data:image/png;base64,BB');
  });

  test('an old or damaged note never replaces newer work, and a save clears it', async () => {
    store().addCard(image);
    localStorage.setItem('showcase_leaving', JSON.stringify({ timestamp: 1, data: { cards: [] } }));
    await (await storage.initDB()).put('presentations', { id: 'current', timestamp: 2, data: { cards: [{ ...image, id: 'card-0' }] } });
    expect((await stored()).cards).toHaveLength(1);
    localStorage.setItem('showcase_leaving', '{broken');
    expect((await stored()).cards).toHaveLength(1);
    await store().saveToStorage('one');
    expect(localStorage.getItem('showcase_leaving')).toBeNull();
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
    expect(useStore.getInitialState().storagePaused).toBe(true);
    await store().loadFromStorage();
    expect(store().storagePaused).toBe(false);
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
    expect(store().notification.message).toMatch(/no media/);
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
});
