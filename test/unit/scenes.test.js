import { beforeEach, describe, expect, test } from 'vitest';
import * as fc from 'fast-check';
import useStore from '../../src/store/useStore';
import { cameraFor, cardAt, cardsInView, formatElapsed, presentedCamera, reaches, visibleArea, wholeBoard } from '../../src/utils/camera';
import { parsePresentation, serializePresentation } from '../../src/utils/presentation';

const store = () => useStore.getState();
const area = (x = 0) => ({ x, y: 0, width: 1000, height: 500 });
const parse = (raw) => parsePresentation({ cards: [], ...raw }, useStore.getInitialState()).state;

beforeEach(() => useStore.setState({ ...useStore.getInitialState(), storagePaused: false }));

describe('camera', () => {
  const screen = fc.record({ width: fc.integer({ min: 200, max: 4000 }), height: fc.integer({ min: 200, max: 4000 }) });
  const view = fc.record({ zoomLevel: fc.double({ min: 0.5, max: 3, noNaN: true }), panX: fc.integer({ min: -5000, max: 5000 }), panY: fc.integer({ min: -5000, max: 5000 }) });

  test('a view that is kept and shown again on the same screen is the same view', () => {
    fc.assert(fc.property(view, screen, (camera, size) => {
      const again = cameraFor(visibleArea(camera, size), size);
      for (const key of ['zoomLevel', 'panX', 'panY']) expect(again[key]).toBeCloseTo(camera[key], 5);
    }));
  });

  test('on any other screen the whole view is visible, in the middle', () => {
    fc.assert(fc.property(view, screen, screen, (camera, size, other) => {
      const kept = visibleArea(camera, size);
      const shown = visibleArea(cameraFor(kept, other), other);
      expect(shown.x).toBeCloseTo(kept.x, 4);
      expect(shown.y).toBeCloseTo(kept.y, 4);
      expect(shown.width).toBeGreaterThanOrEqual(kept.width - 1e-6);
      expect(shown.height).toBeGreaterThanOrEqual(kept.height - 1e-6);
    }));
  });

  test('the zoom stays within the limits', () => {
    const size = { width: 1000, height: 1000 };
    expect(cameraFor({ x: 0, y: 0, width: 10, height: 10 }, size, { min: 0.5, max: 3 }).zoomLevel).toBe(3);
    expect(cameraFor({ x: 0, y: 0, width: 1e5, height: 10 }, size, { min: 0.5, max: 3 }).zoomLevel).toBe(0.5);
  });

  const card = (id, x, more) => ({ id, position: { x, y: 0 }, size: { width: 100, height: 100 }, ...more });

  test('a point on screen finds the card on top', () => {
    const size = { width: 1000, height: 500 };
    const cards = [card('below', 0), card('above', 50)];
    const at = (x, y, camera = { zoomLevel: 1, panX: 0, panY: 0 }) => cardAt({ x, y }, camera, size, cards)?.id;
    expect([at(10, 10), at(70, 10), at(140, 99), at(151, 10), at(10, 101)]).toEqual(['below', 'above', 'above', undefined, undefined]);
    const zoomed = cameraFor({ x: 50, y: 50, width: 200, height: 100 }, size);
    expect(at(500, 250, zoomed)).toBe('above');
    expect(at(260, 250, zoomed)).toBe('below');
  });

  test('cards in closed or hidden groups are not on the board', () => {
    const groups = [{ id: 'open', expanded: true }, { id: 'closed' }, { id: 'hidden', expanded: true, hidden: true }];
    const cards = [card('free', 0), ...groups.map((g) => card(g.id, 0, { groupId: g.id })), card('lost', 0, { groupId: 'gone' })];
    expect(cardsInView(cards, groups).map((c) => c.id)).toEqual(['free', 'open', 'lost']);
  });

  test('the whole board holds everything on it, and an empty one has none', () => {
    expect(wholeBoard({ cards: [], textFields: [], groups: [] })).toBeNull();
    const whole = wholeBoard({ cards: [card('a', -500), card('b', 900)], textFields: [{ position: { x: 0, y: 800 }, fontSize: 40 }], groups: [] });
    for (const x of [-500, 900]) expect(reaches(card('c', x), whole)).toBe(true);
    expect(whole.y + whole.height / 2).toBeGreaterThan(840);
    expect(reaches(card('far', 5000), whole)).toBe(false);
  });

  test('the whole board leaves room for every row of a long text', () => {
    const text = Array(10).fill('x'.repeat(300)).join('\n');
    const whole = wholeBoard({ cards: [], groups: [], textFields: [{ position: { x: 0, y: 0 }, fontSize: 32, text }] });
    expect(whole.height).toBeGreaterThan(2000);
  });

  test('elapsed time', () => {
    expect([0, 65, 3599, 3600, 36_061].map(formatElapsed)).toEqual(['00:00', '01:05', '59:59', '1:00:00', '10:01:01']);
  });
});

describe('scenes', () => {
  const three = () => [0, 1, 2].forEach((n) => store().addScene(area(n * 100)));
  const ids = () => store().scenes.map((scene) => scene.id);

  test('are added, renamed, moved and deleted, and an ID is never used twice', () => {
    three();
    store().updateScene('scene-1', { name: 'Middle' });
    store().moveScene('scene-1', -1);
    expect(ids()).toEqual(['scene-1', 'scene-0', 'scene-2']);
    store().moveScene('scene-1', -1);
    store().moveScene('scene-2', 1);
    store().moveScene('no such scene', 1);
    expect(ids()).toEqual(['scene-1', 'scene-0', 'scene-2']);
    store().deleteScene('scene-2');
    store().addScene(area());
    expect(ids()).toEqual(['scene-1', 'scene-0', 'scene-3']);
    expect(store().scenes[0].name).toBe('Middle');
  });

  test('presenting stays within the scenes and leaves the canvas view alone', () => {
    three();
    store().setPan(12, 34);
    store().startPresenting(1);
    const shown = [];
    for (const index of [2, 3, -5, Infinity]) {
      store().showScene(index);
      shown.push(store().presenting.index);
    }
    expect(shown).toEqual([2, 2, 0, 2]);
    store().toggleOverview();
    expect(store().presenting.overview).toBe(true);
    expect(presentedCamera(store())).toBeNull(); // an empty board
    store().showScene(0);
    expect(store().presenting.overview).toBe(false);
    store().stopPresenting();
    expect(store()).toMatchObject({ presenting: null, panX: 12, panY: 34 });
  });

  test('opening another presentation ends the show, as its scenes are gone', () => {
    store().addScene(area());
    store().addScene(area(100));
    store().startPresenting(1);
    store().applyPresentation(parse({}));
    expect(store().presenting).toBeNull();
  });

  test('showing the whole board closes an open card', () => {
    store().addScene(area());
    store().startPresenting(0);
    store().setMaximizedCard('card-0');
    store().toggleOverview();
    expect(store().presenting.overview).toBe(true);
    expect(store().maximizedCard).toBeNull();
  });

  test('without scenes there is nothing to present', () => {
    store().startPresenting(0);
    store().showScene(1);
    store().toggleOverview();
    expect(store().presenting).toBeNull();
  });

  test('survive a file, and a new presentation has none', () => {
    three();
    store().updateScene('scene-0', { notes: 'Say hello' });
    const { scenes, currentSceneId } = parse(JSON.parse(JSON.stringify(serializePresentation(store()))));
    expect(scenes).toEqual(store().scenes);
    expect(currentSceneId).toBe(3);
    store().newPresentation();
    expect(store()).toMatchObject({ scenes: [], currentSceneId: 0 });
  });

  test('from an old, damaged or hostile file are made safe', () => {
    expect(parse({}).scenes).toEqual([]);
    const { scenes } = parse({ scenes: [null, 'x', { id: 'scene-0', name: 5, area: { x: 'a', y: NaN, width: 0, height: -1 } }, { id: 'scene-0', name: ' ', notes: 'n'.repeat(30_000) }] });
    expect(scenes).toHaveLength(2);
    expect(new Set(scenes.map((s) => s.id)).size).toBe(2);
    expect(scenes.map((s) => s.name)).toEqual(['Scene 1', 'Scene 2']);
    expect(scenes[0].area).toEqual({ x: 0, y: 0, width: 20, height: 20 });
    expect(scenes[1].notes).toHaveLength(20_000);
  });
});
