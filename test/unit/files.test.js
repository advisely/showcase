import { saveAs } from 'file-saver';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import useStore from '../../src/store/useStore';
import { exportToJSON, exportToZip, readPresentationFile } from '../../src/utils/export';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

const store = () => useStore.getState();
const base = { orientation: 'landscape', position: { x: 10, y: 20 }, size: { width: 300, height: 200 } };
const image = { ...base, mediaType: 'image', mediaSrc: 'data:image/png;base64,AAAA' };
const video = (bytes) => ({ ...base, mediaType: 'video', mediaSrc: `data:video/webm;base64,${bytes}`, videoFilename: 'clip.webm' });
const file = (content, name) => Object.assign(new Blob([content]), { name });
const lastSaved = () => { const [blob, name] = saveAs.mock.lastCall; return Object.assign(blob, { name }); };
const board = () => ({ cards: store().cards, textFields: store().textFields, groups: store().groups, name: store().projectName });

beforeEach(() => {
  saveAs.mockClear();
  store().newPresentation();
});
afterEach(() => { delete window.showSaveFilePicker; });

function fillBoard() {
  store().setProjectName('Démo 2026');
  store().addGroup({ name: 'Unused' });
  store().addGroup({ name: 'Part' });
  store().deleteGroup('group-0'); // leaves IDs that do not start at 0
  store().addCard(image);
  store().addCard({ ...video('AAAA'), videoFilename: 'clip.webm' });
  store().addCard({ ...video('BBBB'), videoFilename: 'clip.webm' });
  store().deleteCard('card-0');
  store().assignCardToGroup('card-1', 'group-1');
  store().assignCardToGroup('card-2', 'group-1');
  store().reorderCardsInGroup('group-1', 0, 1);
  store().updateGroup('group-1', { hidden: true });
  store().addTextField({ text: 'Hello', font: 'Impact, fantasy', fontSize: 72, color: '#ff0000', position: { x: 1, y: 1 } });
}
/** Without the two marks the groups use to redraw, which are not part of the presentation. */
const comparable = ({ groups, ...rest }) => ({ ...rest, groups: groups.map((group) => ({ ...group, lastCardAdded: undefined, cardOrderUpdatedAt: undefined })) });

describe('files', () => {
  test.each([['json', exportToJSON], ['zip', exportToZip]])('a board saved as %s opens the same', async (kind, exporter) => {
    fillBoard();
    const before = comparable(board());
    expect(await exporter()).toMatch(/^showcase-démo-2026-\d{4}(-\d\d){5}$/);
    const saved = lastSaved();
    expect(saved.name.endsWith(`.${kind}`)).toBe(true);
    store().newPresentation();
    const { state, missingMedia } = await readPresentationFile(saved);
    store().applyPresentation(state);
    expect(comparable(board())).toEqual(before);
    expect(missingMedia).toBe(0);
    expect(store().addCard(image).id).toBe('card-3');
  });

  test.each([
    ['not json at all', 'a.json', /damaged/],
    ['{"projectName":"x"}', 'a.json', /not a Showcase/],
    ['not a zip', 'a.zip', /./],
    ['{}', 'a.txt', /\.json or \.zip/],
  ])('%s in %s is refused and the board stays', async (content, name, message) => {
    store().addCard(image);
    const before = board();
    await expect(readPresentationFile(file(content, name))).rejects.toThrow(message);
    expect(board()).toEqual(before);
  });

  test('a ZIP without one of its videos opens and says so', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    zip.file('presentation.json', JSON.stringify({ cards: [{ id: 'card-0', mediaType: 'video', mediaPath: 'media/gone.mp4' }, { id: 'card-1', ...image }] }));
    const { state, missingMedia } = await readPresentationFile(file(await zip.generateAsync({ type: 'arraybuffer' }), 'A.ZIP'));
    expect(state.cards).toHaveLength(2);
    expect(missingMedia).toBe(1);
  });

  test('a v2.4 ZIP, which names videos by their file name alone, still opens', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    zip.file('presentation.json', JSON.stringify({ version: '2.1', zoomLevel: 1, cards: [{ id: 'card-0', mediaType: 'video', mediaPath: 'media/v.mp4', embedded: false }] }));
    zip.file('media/v.mp4', 'AAA');
    const { state } = await readPresentationFile(file(await zip.generateAsync({ type: 'arraybuffer' }), 'a.zip'));
    expect(state.cards[0]).toMatchObject({ mediaSrc: 'data:video/mp4;base64,QUFB', videoFilename: 'v.mp4' });
  });

  test('the system dialog is asked for a name it accepts, and cancelling saves nothing', async () => {
    window.showSaveFilePicker = vi.fn().mockRejectedValue(Object.assign(new Error('no'), { name: 'AbortError' }));
    expect(await exportToJSON({ name: 'Q1/Q2: plan?', pick: true })).toBeNull();
    expect(window.showSaveFilePicker.mock.calls[0][0].suggestedName).toBe('Q1-Q2- plan-.json');
    expect(saveAs).not.toHaveBeenCalled();
  });

  test('the name given to the file is the name of the presentation in it', async () => {
    await exportToJSON({ name: 'My talk' });
    expect(JSON.parse(await lastSaved().text()).projectName).toBe('My talk');

    const write = vi.fn();
    window.showSaveFilePicker = vi.fn().mockResolvedValue({ name: 'Chosen.json', createWritable: async () => ({ write, close: vi.fn() }) });
    expect(await exportToJSON({ name: 'My talk', pick: true })).toBe('Chosen');
    expect(JSON.parse(await write.mock.calls[0][0].text()).projectName).toBe('Chosen');
  });

  test('a write that breaks off is given up, so the chosen file is not half written', async () => {
    const abort = vi.fn().mockResolvedValue();
    window.showSaveFilePicker = vi.fn().mockResolvedValue({ name: 'a.json', createWritable: async () => ({ write: () => Promise.reject(new Error('disk full')), abort }) });
    await expect(exportToJSON({ name: 'a', pick: true })).rejects.toThrow('disk full');
    expect(abort).toHaveBeenCalled();
  });

  test('cards that share one video in a ZIP get it, and a ZIP that unpacks too large is refused', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const mediaPath = 'media/v.mp4';
    zip.file('presentation.json', JSON.stringify({ cards: [0, 1].map((n) => ({ id: `card-${n}`, mediaType: 'video', mediaPath })) }));
    zip.file(mediaPath, 'AAA');
    const bytes = await zip.generateAsync({ type: 'arraybuffer' });
    const { state } = await readPresentationFile(file(bytes, 'a.zip'));
    expect(state.cards.map((c) => c.mediaSrc)).toEqual(Array(2).fill('data:video/mp4;base64,QUFB'));

    await expect(readPresentationFile(file(bytes, 'a.zip'), { maxUnpacked: 100 })).rejects.toThrow('too large to open');
  });

  test('a ZIP that could not be opened again is refused before a file is chosen', async () => {
    window.showSaveFilePicker = vi.fn();
    store().addCard({ mediaType: 'video', mediaSrc: `data:video/mp4;base64,${'A'.repeat(4000)}`, videoFilename: 'v.mp4' });
    await expect(exportToZip({ name: 'a', pick: true, maxUnpacked: 2000 })).rejects.toThrow('too large');
    expect(window.showSaveFilePicker).not.toHaveBeenCalled();
  });

  test('every card counts towards the limit, and too many cards are refused before any media is unpacked', async () => {
    const { default: JSZip } = await import('jszip');
    const zipOf = async (count) => {
      const zip = new JSZip();
      const json = JSON.stringify({ cards: Array(count).fill({ mediaType: 'video', mediaPath: 'media/v.mp4' }) });
      zip.file('presentation.json', json);
      zip.file('media/v.mp4', 'A'.repeat(1000));
      return [file(await zip.generateAsync({ type: 'arraybuffer' }), 'a.zip'), json.length];
    };
    const [two, size] = await zipOf(2);
    await expect(readPresentationFile(two, { maxUnpacked: size + 1500 })).rejects.toThrow('too large to open');
    expect((await readPresentationFile(two, { maxUnpacked: size + 2000 })).state.cards).toHaveLength(2);
    const [many, manySize] = await zipOf(5001);
    await expect(readPresentationFile(many, { maxUnpacked: manySize })).rejects.toThrow('more than this app can show');
  });

  test('nothing more is unpacked once the limit is passed', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const json = JSON.stringify({ cards: Array(50).fill({ mediaType: 'video', mediaPath: 'media/v.mp4' }) });
    zip.file('presentation.json', json);
    zip.file('media/v.mp4', 'A'.repeat(1000));
    const unpacked = vi.spyOn(Object.getPrototypeOf(zip.file('media/v.mp4')), 'internalStream');
    const bytes = await zip.generateAsync({ type: 'arraybuffer' });
    unpacked.mockClear();
    await expect(readPresentationFile(file(bytes, 'a.zip'), { maxUnpacked: json.length + 1500 })).rejects.toThrow('too large to open');
    expect(unpacked).toHaveBeenCalledTimes(3); // presentation.json, one video that fits and one that does not
  });

  test('a file with far too many cards is refused', async () => {
    await expect(readPresentationFile(file(JSON.stringify({ cards: Array(5001).fill({}) }), 'a.json'))).rejects.toThrow('more than this app can show');
  });

  test('a file with too many scenes is refused', async () => {
    await expect(readPresentationFile(file(JSON.stringify({ cards: [], scenes: Array(201).fill({}) }), 'a.json'))).rejects.toThrow('more than this app can show');
  });

  test('settings missing from a file are the defaults, not those of the board before it', async () => {
    store().setGroupSettings({ thumbnailSize: 99 });
    const { state } = await readPresentationFile(file('{"cards":[]}', 'a.json'));
    expect(state.groupSettings.thumbnailSize).toBe(60);
  });

  test('a file that cannot be written is an error, not a success', async () => {
    window.showSaveFilePicker = vi.fn().mockResolvedValue({ name: 'a.json', createWritable: () => Promise.reject(new Error('disk full')) });
    await expect(exportToJSON({ name: 'a', pick: true })).rejects.toThrow('disk full');
  });
});
