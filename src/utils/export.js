import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import useStore from '../store/useStore';
import { FILE_VERSION, parsePresentation, serializePresentation, MAX_SCENES } from './presentation';

const MB = 1024 * 1024;
const MAX_JSON = 450 * MB; // A browser cannot hold much more in one piece of text
const MAX_UNPACKED = 1024 * MB; // A small ZIP can hold a huge file, on purpose or not
const MAX_ITEMS = 5000;

const KINDS = {
  json: { description: 'JSON Files', mime: 'application/json' },
  zip: { description: 'ZIP Archives', mime: 'application/zip' },
};

/** Only Chrome, Edge and Opera let the user choose where a file goes; elsewhere it lands in the downloads folder. */
export const canPickFile = () => 'showSaveFilePicker' in window;

/** showcase-<name>-YYYY-MM-DD-hh-mm-ss, in local time */
const defaultFileName = (projectName) => {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  const stamp = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate()), two(now.getHours()), two(now.getMinutes()), two(now.getSeconds())].join('-');
  const name = (projectName || '').toLowerCase().replace(/\s+/g, '-').replace(/[^\p{L}\p{M}\p{N}-]/gu, '').slice(0, 50);
  return ['showcase', name, stamp].filter(Boolean).join('-');
};

/** What a file system accepts in a name; a picker refuses the rest with an error. */
const safeFileName = (name) => name.replace(/[\\/:*?"<>|]/g, '-').replace(/^\.+|[.\s]+$/g, '') || 'showcase';

/**
 * Saves what build(name) returns, where name is the one the file finally gets.
 * @returns {Promise<string|null>} the name it was saved under, or null when the user cancelled
 */
const saveFile = async (kind, { name, pick = false }, build) => {
  const { description, mime } = KINDS[kind];
  const fileName = `${safeFileName(name || defaultFileName(useStore.getState().projectName))}.${kind}`;
  const withoutExtension = (full) => full.replace(new RegExp(`\\.${kind}$`, 'i'), '');

  if (!pick || !canPickFile()) {
    saveAs(new Blob([await build(name)], { type: mime }), fileName);
    return withoutExtension(fileName);
  }

  let handle;
  try {
    // Asked before the file is built: a browser opens the picker only shortly after a click
    handle = await window.showSaveFilePicker({ suggestedName: fileName, types: [{ description, accept: { [mime]: [`.${kind}`] } }] });
  } catch (error) {
    if (error.name === 'AbortError') return null;
    throw error;
  }
  const chosen = withoutExtension(handle.name);
  const content = new Blob([await build(chosen)], { type: mime });
  const writable = await handle.createWritable();
  try {
    await writable.write(content);
    await writable.close();
  } catch (error) {
    await Promise.resolve(writable.abort?.()).catch(() => {});
    throw error;
  }
  return chosen;
};

/** The board as it is now. A name the user gave the file becomes the presentation's own. */
const currentPresentation = (name) => {
  const state = useStore.getState();
  return serializePresentation({ ...state, projectName: name || state.projectName });
};

/** One file with everything in it, videos included. */
export const exportToJSON = async (options = {}) => {
  // Before the file is chosen: choosing an existing file already empties it
  const size = useStore.getState().cards.reduce((sum, card) => sum + (card.mediaSrc?.length ?? 0), 0);
  if (size > MAX_JSON) throw new Error('The videos are too large for a single file. Use Export as ZIP instead.');
  return saveFile('json', options, (name) => JSON.stringify(currentPresentation(name), null, 2));
};

const buildZip = (name) => {
  const zip = new JSZip();
  const data = currentPresentation(name);
  const cards = data.cards.map((card) => {
    if (card.mediaType !== 'video' || !card.mediaSrc) return card;
    const { mediaSrc, ...rest } = card;
    const comma = mediaSrc.indexOf(',');
    // The card ID keeps two videos with the same file name apart
    const mediaPath = `media/${card.id}-${safeFileName(card.videoFilename || 'video')}`;
    zip.file(mediaPath, mediaSrc.slice(comma + 1), { base64: true });
    return { ...rest, mediaPath, mediaMime: mediaSrc.slice('data:'.length, comma).split(';')[0] };
  });
  zip.file('presentation.json', JSON.stringify({ ...data, cards }, null, 2));
  zip.file('README.txt', `Showcase presentation: ${data.projectName}
File format ${FILE_VERSION}

To open it, choose File > Load in Showcase and pick this ZIP file. There is no need to unpack it.

presentation.json holds the board, its settings and the images.
media/ holds the videos.
`);
  return zip.generateAsync({ type: 'blob' });
};

/** A folder with the videos as ordinary files next to presentation.json. */
export const exportToZip = async ({ maxUnpacked = MAX_UNPACKED, ...options } = {}) => {
  // As for JSON, before the file is chosen. Videos are stored as bytes, which take 3/4 of their text
  const size = useStore.getState().cards.reduce((sum, card) => sum + (card.mediaSrc?.length ?? 0) * (card.mediaType === 'video' ? 0.75 : 1), 0);
  if (size > maxUnpacked * 0.98) throw new Error('The presentation is too large for one file: it could not be opened again. Split it, or use smaller videos.');
  return saveFile('zip', options, buildZip);
};

const asDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Unpacks files from a ZIP. A file used by several cards counts for each, as each keeps a copy. Stops past the limit. */
const unpacker = (zip, limit) => {
  let total = 0;
  return (path) => new Promise((resolve, reject) => {
    const chunks = [];
    const stream = zip.file(path).internalStream('uint8array');
    stream
      .on('data', (chunk) => {
        total += chunk.length;
        if (total > limit) {
          stream.pause();
          reject(new Error('The ZIP file is too large to open.'));
        } else {
          chunks.push(chunk);
        }
      })
      .on('error', reject)
      .on('end', () => resolve(chunks))
      .resume();
  });
};

const checkCount = (data) => {
  for (const [key, most] of Object.entries({ cards: MAX_ITEMS, textFields: MAX_ITEMS, groups: MAX_ITEMS, scenes: MAX_SCENES })) {
    if (data?.[key]?.length > most) throw new Error('The presentation holds more than this app can show.');
  }
};

const readZip = async (file, limit) => {
  const zip = await JSZip.loadAsync(file);
  if (!zip.file('presentation.json')) throw new Error('There is no presentation.json in this ZIP file.');
  const unpack = unpacker(zip, limit);
  const data = JSON.parse(await new Blob(await unpack('presentation.json')).text());
  if (!Array.isArray(data?.cards)) return data;
  checkCount(data); // before any media is unpacked

  const withMedia = async (card) => {
    const video = card?.mediaType === 'video' && typeof card.mediaPath === 'string' && zip.file(card.mediaPath);
    if (!video) return card;
    const mime = /^video\/[\w.+-]+$/.test(card.mediaMime) ? card.mediaMime : 'video/mp4';
    return {
      ...card,
      videoFilename: card.videoFilename ?? card.mediaPath.replace(/^media\//, ''),
      mediaSrc: await asDataUrl(new Blob(await unpack(card.mediaPath), { type: mime })),
    };
  };
  const cards = [];
  for (const card of data.cards) cards.push(await withMedia(card)); // one by one, so that the limit stops all of it
  return { ...data, cards };
};

/**
 * Reads and checks a presentation file. The board is not touched, so a bad file costs nothing.
 * Hand the state it returns to applyPresentation.
 */
export const readPresentationFile = async (file, { maxUnpacked = MAX_UNPACKED } = {}) => {
  const kind = file.name.split('.').pop().toLowerCase();
  if (!Object.hasOwn(KINDS, kind)) throw new Error('Please choose a .json or .zip file saved by Showcase.');
  let data;
  try {
    data = kind === 'zip' ? await readZip(file, maxUnpacked) : JSON.parse(await file.text());
  } catch (cause) {
    if (cause instanceof SyntaxError) throw new Error('The file is damaged or is not a Showcase presentation.', { cause });
    throw cause;
  }
  checkCount(data);
  return parsePresentation(data, useStore.getInitialState());
};
