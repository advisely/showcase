import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import useStore from '../store/useStore';
import { FILE_VERSION, parsePresentation, serializePresentation } from './presentation';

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
  const writable = await handle.createWritable();
  const chosen = withoutExtension(handle.name);
  await writable.write(new Blob([await build(chosen)], { type: mime }));
  await writable.close();
  return chosen;
};

/** The board as it is now. A name the user gave the file becomes the presentation's own. */
const currentPresentation = (name) => {
  const state = useStore.getState();
  return serializePresentation({ ...state, projectName: name || state.projectName });
};

/** One file with everything in it, videos included. */
export const exportToJSON = (options = {}) => saveFile('json', options, (name) => JSON.stringify(currentPresentation(name), null, 2));

/** A folder with the videos as ordinary files next to presentation.json. */
export const exportToZip = (options = {}) => saveFile('zip', options, (name) => {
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
});

const readZip = async (file) => {
  const zip = await JSZip.loadAsync(file);
  const json = zip.file('presentation.json');
  if (!json) throw new Error('There is no presentation.json in this ZIP file.');
  const data = JSON.parse(await json.async('text'));
  if (!Array.isArray(data?.cards)) return data;

  const cards = await Promise.all(data.cards.map(async (card) => {
    const video = card?.mediaType === 'video' && typeof card.mediaPath === 'string' && zip.file(card.mediaPath);
    if (!video) return card;
    const mime = /^video\/[\w.+-]+$/.test(card.mediaMime) ? card.mediaMime : 'video/mp4';
    return {
      ...card,
      videoFilename: card.videoFilename ?? card.mediaPath.replace(/^media\//, ''),
      mediaSrc: `data:${mime};base64,${await video.async('base64')}`,
    };
  }));
  return { ...data, cards };
};

/**
 * Reads and checks a presentation file. The board is not touched, so a bad file costs nothing.
 * Hand the state it returns to applyPresentation.
 */
export const readPresentationFile = async (file) => {
  const kind = file.name.split('.').pop().toLowerCase();
  if (!Object.hasOwn(KINDS, kind)) throw new Error('Please choose a .json or .zip file saved by Showcase.');
  let data;
  try {
    data = kind === 'zip' ? await readZip(file) : JSON.parse(await file.text());
  } catch (cause) {
    if (cause instanceof SyntaxError) throw new Error('The file is damaged or is not a Showcase presentation.', { cause });
    throw cause;
  }
  return parsePresentation(data, useStore.getState());
};
