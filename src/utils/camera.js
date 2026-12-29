/**
 * Scenes and the camera. A scene remembers which part of the board was in view, in board coordinates, so it can be
 * shown on a screen of any size. The playfield is drawn with translate(pan) scale(zoom) around the middle of its
 * container; every function here follows from that.
 */
/** A text wraps at this width, whatever the screen, so that a scene looks the same everywhere. */
export const TEXT_WIDTH = 1000;

const middle = ({ width, height }) => ({ x: width / 2, y: height / 2 });

/** The part of the board that is in view now. */
export const visibleArea = ({ zoomLevel, panX, panY }, container) => {
  const c = middle(container);
  return {
    x: c.x - panX / zoomLevel,
    y: c.y - panY / zoomLevel,
    width: container.width / zoomLevel,
    height: container.height / zoomLevel,
  };
};

/** The camera that shows a whole area, as large as fits within the limits. x and y are the middle of the area. */
export const cameraFor = (area, container, { min = 0, max = Infinity } = {}) => {
  const c = middle(container);
  const zoom = Math.min(max, Math.max(min, Math.min(container.width / area.width, container.height / area.height)));
  return { zoomLevel: zoom, panX: zoom * (c.x - area.x), panY: zoom * (c.y - area.y) };
};

/** The cards drawn on the board itself: not those in a hidden group, or shown as thumbnails in a closed one. */
export const cardsInView = (cards, groups) => {
  const groupOf = new Map(groups.map((group) => [group.id, group]));
  return cards.filter((card) => {
    const group = groupOf.get(card.groupId);
    return !group || (group.expanded && !group.hidden);
  });
};

/** About the space a text takes: only the browser knows exactly. */
export const textBox = ({ position, fontSize, text = '' }) => {
  let widest = 0;
  let rows = 0;
  for (const line of text.split('\n')) {
    const width = line.length * fontSize * 0.6;
    widest = Math.max(widest, width);
    rows += Math.max(1, Math.ceil(width / TEXT_WIDTH));
  }
  return { ...position, width: Math.min(TEXT_WIDTH, widest) + 40, height: rows * fontSize * 1.5 + 32 };
};

/** The area around everything on the board, with some air, or null for an empty board. */
export const wholeBoard = ({ cards, textFields, groups }) => {
  const boxes = [...groups.filter((group) => !group.hidden), ...cardsInView(cards, groups)].map(({ position, size }) => ({ ...position, ...size })).concat(
    textFields.map(textBox),
  );
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  const air = 60;
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left + air * 2, height: bottom - top + air * 2 };
};

/** The camera of the presentation that runs: its scene, or everything. Null when there is nothing to show. */
export const presentedCamera = (state) => {
  const { index, overview } = state.presenting;
  const area = overview ? wholeBoard(state) : state.scenes[index]?.area;
  return area ? cameraFor(area, state.canvasSize) : null;
};

/** The card on top at a point of the canvas on screen, if there is one. */
export const cardAt = ({ x, y }, { zoomLevel, panX, panY }, container, cards) => {
  const c = middle(container);
  const board = { x: (x - c.x - panX) / zoomLevel + c.x, y: (y - c.y - panY) / zoomLevel + c.y };
  return cards.findLast(({ position, size }) => (
    board.x >= position.x && board.x <= position.x + size.width && board.y >= position.y && board.y <= position.y + size.height
  ));
};

/** Whether something with a place and a size on the board reaches into an area. */
export const reaches = ({ position, size }, area) => (
  Math.abs(position.x + size.width / 2 - area.x) < (size.width + area.width) / 2
  && Math.abs(position.y + size.height / 2 - area.y) < (size.height + area.height) / 2
);

/** Minutes and seconds, or hours too when there are any. */
export const formatElapsed = (seconds) => {
  const two = (n) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ''}${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
};
