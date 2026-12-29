import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import useStore from '../../src/store/useStore';
import { parsePresentation, serializePresentation } from '../../src/utils/presentation';

const defaults = useStore.getInitialState();
const parse = (data) => parsePresentation(data, defaults).state;
const card = (id, more) => ({ id, mediaType: 'image', mediaSrc: 'data:image/png;base64,AA', ...more });

describe('reading a presentation', () => {
  test('what was written comes back the same', () => {
    const board = {
      ...defaults,
      projectName: 'Pitch',
      zoomLevel: 1.5,
      panX: -40,
      activeLayout: 'grid',
      cards: [
        { id: 'card-4', orientation: 'portrait', position: { x: 1, y: 2 }, size: { width: 200, height: 300 }, mediaType: 'video', mediaSrc: 'data:video/mp4;base64,AA', videoFilename: 'v.mp4', groupId: 'group-3', timestamp: 5 },
        { id: 'card-2', orientation: 'landscape', position: { x: 3, y: 4 }, size: { width: 300, height: 200 }, mediaType: 'image', mediaSrc: 'data:image/png;base64,AA', videoFilename: null, groupId: 'group-3', timestamp: 6 },
      ],
      textFields: [{ id: 'text-1', text: 'Hi', position: { x: 5, y: 6 }, font: 'Impact, fantasy', fontSize: 64, color: '#ff8800', timestamp: 7 }],
      groups: [{ id: 'group-3', name: 'Part', order: 0, position: { x: 0, y: 0 }, size: { width: 300, height: 250 }, style: { color: '#3498db', showHeader: false, showBoundary: true, boundaryStyle: 'dotted', backgroundColor: null, backgroundOpacity: 0.4, cardIndicator: 'tint' }, innerLayout: 'circle', collapsed: true, expanded: false, hidden: true, cardOrder: ['card-2', 'card-4'], timestamp: 8 }],
    };
    const state = parse(JSON.parse(JSON.stringify(serializePresentation(board))));
    for (const key of ['projectName', 'zoomLevel', 'panX', 'activeLayout', 'background', 'layoutSettings', 'groupSettings', 'cards', 'textFields', 'groups', 'cardAnimationSpeed', 'cardBackdropOpacity']) {
      expect(state[key], key).toEqual(board[key]);
    }
    expect([state.currentCardId, state.currentTextFieldId, state.currentGroupId]).toEqual([5, 2, 4]);
  });

  test('an old file without newer settings gets the defaults', () => {
    const state = parse({ cards: [card('card-0')], groupSettings: { thumbnailSize: 80 } });
    expect(state.groupSettings).toEqual({ ...defaults.groupSettings, thumbnailSize: 80 });
    expect(state.background).toEqual(defaults.background);
  });

  test('repeated and missing IDs are repaired without mixing cards up', () => {
    const state = parse({ cards: [card('card-1'), card('card-1'), card(undefined), card('oops')], groups: [{ id: 'g', cardOrder: ['card-1', 'card-9', 'card-1'] }] });
    expect(new Set(state.cards.map((c) => c.id)).size).toBe(4);
    expect(state.cards[0].id).toBe('card-1');
    expect(state.currentCardId).toBe(5);
    expect(state.groups[0].cardOrder).toEqual([]);
  });

  test('a card follows its group when the group gets a new ID, and leaves a group that does not exist', () => {
    const state = parse({ cards: [card('card-0', { groupId: 'old' }), card('card-1', { groupId: 'gone' })], groups: [{ id: 'group-7' }, { id: 'old' }] });
    expect(state.cards.map((c) => c.groupId)).toEqual(['group-8', null]);
    expect(state.groups[1].cardOrder).toEqual(['card-0']);
  });

  test('remote addresses are never kept', () => {
    const state = parse({
      cards: [card('card-0', { mediaSrc: 'https://evil.example/a.png' }), card('card-1', { mediaSrc: 'javascript:alert(1)' })],
      background: { mode: 'image', image: 'https://evil.example/b.png', color: 'red;background:url(//evil.example)' },
      groups: [{ id: 'group-0', style: { color: 'url(https://evil.example)' } }],
      layoutSettings: { color: 'url(#x)' },
    });
    expect(JSON.stringify(state)).not.toMatch(/evil|javascript|url\(/);
  });

  test.each([
    'data:image/png,x),url(https://evil.example/a',
    'data:image/png;base64,AA),url(https://evil.example/a',
    'data:image/png;base64,AA"),url("https://evil.example/a',
    'data:text/html;base64,AA',
  ])('a background that is not plain embedded media is dropped: %s', (image) => {
    expect(parse({ cards: [], background: { mode: 'image', image } }).background).toMatchObject({ image: null, mode: 'color' });
  });

  test.each(['red', 'hsl(120, 50%, 50%)', 'hsl(0.5turn 50% 50%)', '#abc', 'rgba(1, 2, 3, 0.8)'])('the colour %s is kept', (color) => {
    expect(parse({ cards: [], layoutSettings: { color } }).layoutSettings.color).toBe(color);
  });

  test('a very long card order does not freeze the app', () => {
    const cards = Array.from({ length: 20_000 }, (_, n) => card(`card-${n}`, { groupId: 'group-0' }));
    const cardOrder = cards.map((c) => c.id).reverse();
    const start = performance.now();
    expect(parse({ cards, groups: [{ id: 'group-0', cardOrder }] }).groups[0].cardOrder).toEqual(cardOrder);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  test('a large video is read whole', () => {
    const mediaSrc = `data:video/mp4;base64,${'A'.repeat(40_000_000)}`;
    expect(parse({ cards: [card('card-0', { mediaType: 'video', mediaSrc })] }).cards[0].mediaSrc).toHaveLength(mediaSrc.length);
  });

  test.each([[null], [[]], ['text'], [{}], [{ cards: 'none' }]])('%j is refused', (data) => {
    expect(() => parse(data)).toThrow('not a Showcase presentation');
  });

  test('whatever a file holds, the board stays usable', () => {
    const anything = fc.anything({ maxDepth: 2 });
    const item = fc.oneof(anything, fc.record({ id: fc.oneof(fc.constantFrom('card-0', 'card-1', 'group-0', 'group-1'), anything), groupId: fc.constantFrom('group-0', 'group-9'), position: anything, size: anything, cardOrder: anything, style: anything, mediaSrc: anything }, { requiredKeys: [] }));
    fc.assert(fc.property(fc.record({ cards: fc.array(item), groups: fc.oneof(fc.array(item), anything), textFields: anything, groupSettings: anything, background: anything, zoomLevel: anything, panX: anything }, { requiredKeys: ['cards'] }), (data) => {
      const state = parse(data);
      const ids = state.cards.map((c) => c.id);
      const groupIds = state.groups.map((g) => g.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(groupIds).size).toBe(groupIds.length);
      expect(ids).not.toContain(`card-${state.currentCardId}`);
      for (const c of state.cards) {
        expect(Number.isFinite(c.position.x + c.position.y + c.size.width + c.size.height)).toBe(true);
        expect(c.groupId === null || groupIds.includes(c.groupId)).toBe(true);
      }
      for (const g of state.groups) expect([...g.cardOrder].sort()).toEqual(state.cards.filter((c) => c.groupId === g.id).map((c) => c.id).sort());
      expect(state.zoomLevel).toBeGreaterThanOrEqual(0.5);
    }));
  });
});
