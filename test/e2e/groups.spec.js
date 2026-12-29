import { test, expect } from '@playwright/test';

const COLOURS = ['red', 'green', 'blue'];
const picture = (colour) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9" fill="${colour}"/></svg>`).toString('base64')}`;
const group = (id, more) => ({ id, name: id, position: { x: 60, y: 60 }, size: { width: 280, height: 220 }, ...more });
const board = (groups) => ({
  projectName: 'Groups',
  cards: COLOURS.map((colour, n) => ({ id: `card-${n}`, mediaType: 'image', mediaSrc: picture(colour), groupId: 'group-0', timestamp: n, orientation: 'landscape' })),
  groups,
});

const open = async (page, groups) => {
  await page.goto('/');
  await page.locator('input[accept=".json,.zip"]').setInputFiles({ name: 'g.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(board(groups))) });
  await expect(page.getByText('Presentation loaded')).toBeVisible();
};
const colours = (images) => images.evaluateAll((all) => all.map((img) => atob(img.src.split(',')[1]).match(/fill="(\w+)"/)[1]));
const thumbs = (page) => page.locator('[data-thumbnail]');
const middle = async (locator) => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const drag = async (page, from, to) => {
  await expect(from).toBeVisible();
  await page.waitForTimeout(400); // the thumbnails have settled
  const a = await middle(from);
  const b = await middle(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 });
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
};

test('dragging a thumbnail changes the order, which lasts and leads the fullscreen view', async ({ page }) => {
  await open(page, [group('group-0')]);
  await drag(page, thumbs(page).nth(0), thumbs(page).nth(2));
  await expect.poll(() => colours(thumbs(page).locator('img'))).toEqual(['green', 'blue', 'red']);

  await page.waitForTimeout(1200); // the autosave
  await page.reload();
  await expect.poll(() => colours(thumbs(page).locator('img'))).toEqual(['green', 'blue', 'red']);

  await thumbs(page).first().click(); // opens the group
  await page.locator('.card').first().click(); // red, the first on the board and the last in the group
  const shown = page.locator('.maximized-media-container img');
  await expect.poll(() => colours(shown)).toEqual(['red']);
  await expect(page.getByText('3 / 3')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => colours(shown)).toEqual(['blue']);
});

test('a thumbnail dragged onto another group moves there', async ({ page }) => {
  await open(page, [group('group-0', { size: { width: 200, height: 150 } }), group('group-1', { position: { x: 60, y: 330 }, size: { width: 200, height: 150 }, order: 1 })]);
  await drag(page, thumbs(page).nth(0), page.getByText('Drop cards here'));
  await expect(page.getByText('Drop cards here')).toHaveCount(0);
  await expect(thumbs(page)).toHaveCount(3);
  for (const thumb of await thumbs(page).all()) await expect(thumb.locator('> div')).toHaveCSS('opacity', '1');
  await expect(page.getByText('2 cards', { exact: true }).first()).toBeVisible();
});

test('a hidden group is on neither the board nor the map', async ({ page }) => {
  await open(page, [group('group-0', { hidden: true, expanded: true }), group('group-1')]);
  await expect(page.locator('.card')).toHaveCount(0);
  await expect(page.locator('.playfield').getByText('group-0')).toHaveCount(0);
  await expect(page.getByText('1 groups')).toBeAttached();
});

test('the total time hides while the app is fullscreen', async ({ page }) => {
  await open(page, [group('group-0', { size: { width: 200, height: 150 } })]);
  await page.waitForTimeout(600);
  const total = page.getByText('Total: 03:00');
  await expect(total).toBeVisible();
  const label = await total.boundingBox();
  const last = await thumbs(page).last().boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(label.y); // it does not cover a card
  await page.evaluate(() => document.documentElement.requestFullscreen());
  await expect(page.getByText('Total: 03:00')).toHaveCount(0);
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.getByText('Total: 03:00')).toBeVisible();
});

test('a thumbnail stays visible while it is dragged out of its group', async ({ page }) => {
  await open(page, [group('group-0', { size: { width: 200, height: 150 } })]);
  await page.waitForTimeout(400);
  const from = await middle(thumbs(page).first());
  const below = (await page.getByText('Total: 03:00').boundingBox()).y + 90;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, below, { steps: 8 });
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest('[data-thumbnail]')?.dataset.thumbnail, [from.x, below])).toBe('card-0');
  await page.mouse.up();
  await expect.poll(() => colours(thumbs(page).locator('img'))).toEqual(COLOURS);
});

test('the layout buttons of a selected group can be used, and the cards take their new size', async ({ page }) => {
  await open(page, [group('group-0', { size: { width: 150, height: 150 } })]);
  await thumbs(page).first().click(); // opens and selects it
  const width = () => page.locator('.card').first().evaluate((el) => el.offsetWidth);
  await expect(page.locator('.card')).toHaveCount(3);
  const before = await width();
  await page.getByTitle('Circle').click();
  await expect.poll(width).toBeLessThan(before);
  await page.getByTitle('Line').click(); // the bar is still there
});

test('a click beside the groups closes the open one, though a hidden one is open too', async ({ page }) => {
  await open(page, [group('group-1', { hidden: true, expanded: true }), group('group-0', { expanded: true, order: 1, size: { width: 280, height: 260 } })]);
  await expect(page.locator('.card')).toHaveCount(3);
  await page.locator('.playfield').click({ position: { x: 380, y: 20 } });
  await expect(page.locator('.card')).toHaveCount(0);
  await expect(thumbs(page)).toHaveCount(3);
});

test('the time per card can be cleared and typed', async ({ page }) => {
  await open(page, [group('group-0')]);
  await page.getByTitle('Arrange Elements').click();
  await page.getByText('📑').click();
  const field = page.getByPlaceholder('mm:ss');
  await field.click();
  await field.press('ControlOrMeta+a');
  await field.press('Backspace');
  await expect(field).toHaveValue('');
  await field.pressSequentially('2:30');
  await field.press('Enter');
  await expect(field).toHaveValue('02:30');
  await expect(page.getByText('Total: 07:30')).toBeVisible();
});

test('a drop on a place in the own group stays there, though another group overlaps', async ({ page }) => {
  await open(page, [group('group-0', { size: { width: 280, height: 150 } }), group('group-1', { order: 1, position: { x: 200, y: 60 }, size: { width: 160, height: 150 } })]);
  await expect(thumbs(page)).toHaveCount(3);
  await drag(page, thumbs(page).nth(0), thumbs(page).nth(2)); // the third lies under group-1
  await page.waitForTimeout(300);
  await expect(page.getByText('Drop cards here')).toBeVisible(); // group-1 is still empty
  await expect.poll(() => colours(thumbs(page).locator('img'))).toEqual(['green', 'blue', 'red']);
});
