/**
 * The one description of what a presentation holds. Autosave, export, import and load all use it, so a field added
 * here is kept by every one of them. Pure: no store, no browser storage.
 */
export const FILE_VERSION = '2.2';
export const DEFAULT_NAME = 'Untitled Presentation';
export const DEFAULT_BACKGROUND = {
  color: '#2c3e50',
  image: null,
  mode: 'color', // 'color', 'gradient', 'image'
  gradientColor: '#34495e',
  gradientAngle: 135,
  opacity: 0.3, // Overlay opacity for images
  blur: 0, // Blur amount in pixels (0-20)
};
const DEFAULT_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
export const DEFAULT_LAYOUT_SETTINGS = { strokeWidth: 4, color: 'rgba(0, 255, 255, 0.8)' };

const SETTINGS = ['projectName', 'background', 'zoomLevel', 'panX', 'panY', 'activeLayout', 'layoutSettings', 'cardAnimationSpeed', 'cardBackdropOpacity', 'groupSettings'];
const CARD = ['id', 'orientation', 'position', 'size', 'mediaType', 'mediaSrc', 'videoFilename', 'groupId', 'timestamp'];
const TEXT = ['id', 'text', 'position', 'font', 'fontSize', 'color', 'timestamp'];
const GROUP = ['id', 'name', 'order', 'position', 'size', 'style', 'innerLayout', 'collapsed', 'expanded', 'hidden', 'cardOrder', 'timestamp'];

/** More would make the list of scenes, each with its picture, too heavy to open. */
export const MAX_SCENES = 200;
const SCENE = ['id', 'name', 'notes', 'area'];

const pick = (source, keys) => Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));

/** Everything worth keeping from the store, as plain data. */
export const serializePresentation = (state) => ({
  version: FILE_VERSION,
  timestamp: Date.now(),
  ...pick(state, SETTINGS),
  cards: state.cards.map((card) => pick(card, CARD)),
  textFields: state.textFields.map((text) => pick(text, TEXT)),
  groups: state.groups.map((group) => pick(group, GROUP)),
  scenes: state.scenes.map((scene) => pick(scene, SCENE)),
});

// ---- reading: a file may be old, hand-edited or hostile, so nothing in it is trusted ----

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const object = (value) => (isObject(value) ? value : {});
const list = (value) => (Array.isArray(value) ? value.filter(isObject) : []);
const text = (value, fallback, max = 200) => (typeof value === 'string' ? value.slice(0, max) : fallback);
const number = (value, fallback, min = -1e6, max = 1e6) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);
const oneOf = (value, options, fallback) => (options.includes(value) ? value : fallback);
const point = (value, fallback = { x: 0, y: 0 }) => ({ x: number(value?.x, fallback.x), y: number(value?.y, fallback.y) });
const box = (value, fallback) => ({ width: number(value?.width, fallback.width, 20, 20_000), height: number(value?.height, fallback.height, 20, 20_000) });
/** Colours end up inside CSS, where anything else could make the page fetch a remote address. A name such as red is fine. */
const color = (value, fallback) => (typeof value === 'string' && /^(#[0-9a-f]{3,8}|[a-z]{3,30}|(rgb|hsl)a?\([\w\s.,%/+-]+\))$/i.test(value) ? value : fallback);
/**
 * Only embedded media: a remote address would tell its owner who opened the file. All of it is checked, because a
 * background image ends up inside CSS url(). In two steps, as one pattern over a large video could exhaust the engine.
 */
const media = (value, type) => {
  const start = typeof value === 'string' && new RegExp(`^data:${type}/[\\w.+-]+(;[\\w.+-]+=[\\w.+-]+)*;base64,`).exec(value.slice(0, 200))?.[0];
  return start && !/[^A-Za-z0-9+/=]/.test(value.slice(start.length)) ? value : null;
};

/** Keeps each usable ID and gives a fresh one to an item whose ID is missing, malformed or already taken. */
function withUniqueIds(items, prefix) {
  const shape = new RegExp(`^${prefix}-(\\d{1,9})$`);
  const numbers = items.map(({ id }) => Number((typeof id === 'string' && shape.exec(id)?.[1]) || -1));
  let next = Math.max(-1, ...numbers) + 1;
  const taken = new Set();
  const newIdOf = new Map();
  const result = items.map((item, index) => {
    const usable = numbers[index] >= 0 && !taken.has(numbers[index]);
    const n = usable ? numbers[index] : next++;
    taken.add(n);
    const id = `${prefix}-${n}`;
    if (!newIdOf.has(item.id)) newIdOf.set(item.id, id);
    return { ...item, id };
  });
  return { items: result, newIdOf, next };
}

function readCard(raw, groupIdOf) {
  const landscape = raw.orientation !== 'portrait';
  const mediaType = raw.mediaType === 'video' ? 'video' : 'image';
  return {
    id: raw.id,
    orientation: landscape ? 'landscape' : 'portrait',
    position: point(raw.position),
    size: box(raw.size, landscape ? { width: 300, height: 200 } : { width: 200, height: 300 }),
    mediaType,
    mediaSrc: media(raw.mediaSrc, mediaType),
    videoFilename: mediaType === 'video' ? text(raw.videoFilename, null) : null,
    groupId: groupIdOf.get(raw.groupId) ?? null,
    timestamp: number(raw.timestamp, Date.now(), 0, Number.MAX_SAFE_INTEGER),
  };
}

const readText = (raw) => ({
  id: raw.id,
  text: text(raw.text, '', 20_000),
  position: point(raw.position),
  font: text(raw.font, DEFAULT_FONT),
  fontSize: number(raw.fontSize, 32, 4, 1000),
  color: color(raw.color, '#ffffff'),
  timestamp: number(raw.timestamp, Date.now(), 0, Number.MAX_SAFE_INTEGER),
});

const BORDERS = ['solid', 'dashed', 'dotted', 'none'];

/** members: the IDs of the cards in this group */
function readGroup(raw, index, members, newCardIdOf, settings) {
  const style = object(raw.style);
  const unordered = new Set(members);
  // Taken out as they are placed, so that each card is there once; the rest follow in board order
  const ordered = (Array.isArray(raw.cardOrder) ? raw.cardOrder : []).map((id) => newCardIdOf.get(id)).filter((id) => unordered.delete(id));
  return {
    id: raw.id,
    name: text(raw.name, `Group ${index + 1}`),
    order: number(raw.order, index),
    position: point(raw.position, { x: 100 + index * 50, y: 100 }),
    size: box(raw.size, { width: settings.defaultWidth, height: settings.defaultHeight }),
    style: {
      color: color(style.color, settings.colorPalette[index % settings.colorPalette.length]),
      showHeader: style.showHeader !== false,
      showBoundary: style.showBoundary !== false,
      boundaryStyle: oneOf(style.boundaryStyle, BORDERS, settings.defaultBorderStyle),
      backgroundColor: color(style.backgroundColor, null),
      backgroundOpacity: number(style.backgroundOpacity, settings.defaultBackgroundOpacity, 0, 1),
      cardIndicator: oneOf(style.cardIndicator, ['dot', 'border', 'banner', 'tint', 'none'], 'dot'),
    },
    innerLayout: oneOf(raw.innerLayout, ['free', 'grid', 'line', 'circle'], 'free'),
    collapsed: raw.collapsed === true,
    expanded: raw.expanded === true,
    hidden: raw.hidden === true,
    cardOrder: [...ordered, ...unordered],
    timestamp: number(raw.timestamp, Date.now(), 0, Number.MAX_SAFE_INTEGER),
  };
}

/** Saved settings over the defaults, so a setting added later still gets a value. A value of the wrong kind is ignored. */
function readGroupSettings(raw, defaults) {
  const saved = object(raw);
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
    if (key === 'colorPalette') {
      const palette = (Array.isArray(saved[key]) ? saved[key] : []).filter((entry) => color(entry, null));
      return [key, palette.length ? palette : fallback];
    }
    if (key === 'defaultBorderStyle') return [key, oneOf(saved[key], BORDERS, fallback)];
    return [key, number(saved[key], fallback, 0, 100_000)];
  }));
}

function readBackground(raw) {
  const saved = object(raw);
  const image = media(saved.image, 'image');
  const mode = oneOf(saved.mode, ['color', 'gradient', 'image'], image ? 'image' : 'color');
  return {
    color: color(saved.color, DEFAULT_BACKGROUND.color),
    image,
    mode: mode === 'image' && !image ? 'color' : mode,
    gradientColor: color(saved.gradientColor, DEFAULT_BACKGROUND.gradientColor),
    gradientAngle: number(saved.gradientAngle, DEFAULT_BACKGROUND.gradientAngle, 0, 360),
    opacity: number(saved.opacity, DEFAULT_BACKGROUND.opacity, 0, 1),
    blur: number(saved.blur, DEFAULT_BACKGROUND.blur, 0, 20),
  };
}

/** The area is a part of the board; its x and y are the middle. */
const readScene = (raw, index) => ({
  id: raw.id,
  name: text(raw.name, '').trim() || `Scene ${index + 1}`,
  notes: text(raw.notes, '', 20_000),
  area: { ...point(raw.area), ...box(raw.area, { width: 1280, height: 720 }) },
});

/**
 * Turns saved data into store state, or throws before anything was changed.
 * @returns {{ state: object, missingMedia: number }} missingMedia counts the cards whose picture or video is gone
 */
export function parsePresentation(raw, { groupSettings: defaults }) {
  if (!isObject(raw) || !Array.isArray(raw.cards)) throw new Error('This is not a Showcase presentation.');

  const groupSettings = readGroupSettings(raw.groupSettings, defaults);
  const rawGroups = withUniqueIds(list(raw.groups), 'group');
  const rawCards = withUniqueIds(list(raw.cards), 'card');
  const rawTexts = withUniqueIds(list(raw.textFields), 'text');
  const rawScenes = withUniqueIds(list(raw.scenes), 'scene');
  const cards = rawCards.items.map((card) => readCard(card, rawGroups.newIdOf));
  const membersOf = new Map(rawGroups.items.map((group) => [group.id, []]));
  for (const card of cards) membersOf.get(card.groupId)?.push(card.id);

  return {
    missingMedia: cards.filter((card) => !card.mediaSrc).length,
    state: {
      projectName: text(raw.projectName, '').trim() || DEFAULT_NAME,
      background: readBackground(raw.background),
      zoomLevel: number(raw.zoomLevel, 1, 0.5, 3),
      panX: number(raw.panX, 0),
      panY: number(raw.panY, 0),
      activeLayout: oneOf(raw.activeLayout, ['circle', 'line', 'curve', 'grid', 'snake'], null),
      layoutSettings: {
        strokeWidth: number(raw.layoutSettings?.strokeWidth, DEFAULT_LAYOUT_SETTINGS.strokeWidth, 0, 100),
        color: color(raw.layoutSettings?.color, DEFAULT_LAYOUT_SETTINGS.color),
      },
      cardAnimationSpeed: number(raw.cardAnimationSpeed, 1, 0.1, 10),
      cardBackdropOpacity: number(raw.cardBackdropOpacity, 0.9, 0, 1),
      groupSettings,
      cards,
      textFields: rawTexts.items.map(readText),
      groups: rawGroups.items.map((group, index) => readGroup(group, index, membersOf.get(group.id), rawCards.newIdOf, groupSettings)),
      scenes: rawScenes.items.map(readScene),
      currentSceneId: rawScenes.next,
      currentCardId: rawCards.next,
      currentTextFieldId: rawTexts.next,
      currentGroupId: rawGroups.next,
    },
  };
}
