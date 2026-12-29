import { beforeEach, describe, expect, test, vi } from 'vitest';
import useStore from '../../src/store/useStore';
import { cardsInGroup, formatDuration, parseDuration } from '../../src/utils/groups';

const store = () => useStore.getState();
const ids = (cards) => cards.map((card) => card.id);

describe('groups', () => {
  beforeEach(() => useStore.setState({
    ...useStore.getInitialState(),
    cards: ['a', 'b', 'c', 'x'].map((id) => ({ id, groupId: id === 'x' ? null : 'g' })),
    groups: [{ id: 'g', cardOrder: ['c', 'gone', 'a'], position: { x: 0, y: 0 }, size: { width: 300, height: 200 }, style: {} }],
  }));

  test('cards follow the group order, those without a place come last', () => {
    expect(ids(cardsInGroup(store().cards, store().groups[0]))).toEqual(['c', 'a', 'b']);
    expect(cardsInGroup(store().cards, undefined)).toEqual([]);
    expect(ids(cardsInGroup(store().cards, { id: 'g' }))).toEqual(['a', 'b', 'c']);
  });

  test.each([[0, 2, ['a', 'b', 'c']], [2, 0, ['b', 'c', 'a']], [1, 1, ['c', 'a', 'b']]])('moving %i to %i', (from, to, expected) => {
    store().reorderCardsInGroup('g', from, to);
    expect(store().groups[0].cardOrder).toEqual(expected);
  });

  test.each([[-1, 0], [0, 3], [undefined, 0]])('moving %s to %s, which is no place, changes nothing', (from, to) => {
    const before = store().groups;
    store().reorderCardsInGroup('g', from, to);
    store().reorderCardsInGroup('no such group', 0, 1);
    expect(store().groups).toBe(before);
  });

  test('an opened group lays its cards out in the group order', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    store().toggleGroupExpanded('g');
    const at = (id) => store().cards.find((card) => card.id === id).position;
    expect(at('c').x).toBeLessThan(at('a').x);
    expect(at('c').y).toBeLessThan(at('b').y);
  });

  test.each(['circle', 'line'])('a %s layout is still there when the group is closed and opened again', (layout) => {
    store().toggleGroupExpanded('g');
    store().arrangeCardsInGroup('g', layout);
    const before = store().cards;
    store().toggleGroupExpanded('g');
    store().toggleGroupExpanded('g');
    expect(store().cards).toEqual(before);
  });

  test.each(['circle', 'line', 'grid'])('forty cards in a %s stay large enough to see', (layout) => {
    useStore.setState({ cards: Array.from({ length: 40 }, (_, n) => ({ id: `card-${n}`, groupId: 'g' })) });
    store().arrangeCardsInGroup('g', layout);
    for (const { size } of store().cards) expect(size.width).toBeGreaterThanOrEqual(40);
    const [group] = store().groups;
    if (layout !== 'circle') expect(Math.max(...store().cards.map((c) => c.position.x + c.size.width))).toBeLessThanOrEqual(group.position.x + group.size.width);
  });

  test('times are read and written as mm:ss, and nothing else is taken for a time', () => {
    expect([0, 5, 60, 754, 6000, 92.1].map(formatDuration)).toEqual(['00:00', '00:05', '01:00', '12:34', '100:00', '01:32']);
    expect(['1:30', ' 02:05 ', '0:09'].map(parseDuration)).toEqual([90, 125, 9]);
    expect(['', '90', '0:00', '1:75', 'a:b', '-1:00', '1:2:3'].map(parseDuration)).toEqual(Array(7).fill(null));
  });
});
