import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { addMedia, cards, image, PNG } from '../helpers.js';

const panel = (page) => page.getByRole('complementary', { name: 'Scenes' });
const status = (page) => page.locator('p[aria-live]');
const transform = (page) => page.locator('.playfield').evaluate((el) => el.style.transform);

/** A card and two scenes: the view as it is, and a closer one. */
const prepare = async (page) => {
  await page.goto('/');
  await addMedia(page, [image('a.png')]);
  await expect(cards(page)).toHaveCount(1);
  await page.getByTitle('Scenes and presenting').click();
  await page.getByRole('button', { name: '+ Add this view' }).click();
  await panel(page).getByRole('button', { name: 'Close scenes' }).click();
  await page.getByTitle('Zoom In').click();
  await page.getByTitle('Zoom In').click();
  await page.getByTitle('Scenes and presenting').click();
  await page.getByRole('button', { name: '+ Add this view' }).click();
  await page.getByLabel('Name of scene 2').fill('Close up');
  await page.getByLabel('Notes for scene 1').fill('Welcome everyone');
};
const present = async (page) => {
  await page.getByRole('button', { name: '▶ Present', exact: true }).click();
  await expect(status(page)).toHaveText('Scene 1 of 2: Scene 1');
};

test('a path of scenes is presented with the keyboard, and the canvas is untouched after', async ({ page }) => {
  await prepare(page);
  const before = await transform(page);
  await present(page);
  await expect(page.locator('.toolbar, .vertical-toolbar')).toHaveCount(0);
  const first = await transform(page);

  await page.keyboard.press('ArrowRight');
  await expect(status(page)).toHaveText('Scene 2 of 2: Close up');
  expect(await transform(page)).not.toBe(first);
  await page.keyboard.press('ArrowRight'); // the last one stays
  await expect(status(page)).toHaveText('Scene 2 of 2: Close up');
  await page.keyboard.press('o');
  await expect(status(page)).toHaveText('Whole board');
  await page.keyboard.press('Home');
  await expect(status(page)).toHaveText('Scene 1 of 2: Scene 1');
  await expect.poll(() => transform(page)).toBe(first);

  await page.getByRole('button', { name: 'End presentation' }).click();
  await expect(page.locator('.toolbar')).toBeVisible();
  await expect.poll(() => transform(page)).toBe(before);
});

test('a click opens the card under it and nothing can be moved; a click beside it goes on', async ({ page }) => {
  await prepare(page);
  await present(page);
  await page.waitForTimeout(1000); // the camera has arrived
  const box = await cards(page).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 20, { steps: 5 });
  await page.mouse.up();
  const after = await cards(page).boundingBox();
  expect([after.x, after.y]).toEqual([box.x, box.y]);
  await expect(page.locator('.maximized-view')).toBeVisible();
  await page.locator('.maximized-view .close-btn').click();
  await expect(page.locator('.maximized-view')).toHaveCount(0);

  await page.mouse.click(5, 5);
  await expect(status(page)).toHaveText('Scene 2 of 2: Close up');
});

test('the presenter window shows notes, the next scene and the time, and moves the show', async ({ page }) => {
  await prepare(page);
  await present(page);
  const [presenter] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('n')]);
  await expect(presenter.getByText('Welcome everyone')).toHaveCount(0); // it may have opened on the projector
  await presenter.getByRole('button', { name: 'Show notes' }).click();
  await expect(presenter.getByTestId('notes')).toHaveText('Welcome everyone');
  await expect(presenter.locator('aside img')).toBeVisible(); // the picture of the next scene
  await expect(presenter.getByRole('heading', { name: 'Next: Close up' })).toBeVisible();
  await expect(presenter.getByRole('timer')).toHaveText(/^00:0[1-9]$/);
  expect((await new AxeBuilder({ page: presenter }).setLegacyMode().analyze()).violations.map((v) => v.id)).toEqual([]);

  await presenter.getByRole('button', { name: 'Next' }).click();
  await expect(status(page)).toHaveText('Scene 2 of 2: Close up');
  await presenter.keyboard.press('ArrowLeft');
  await expect(status(page)).toHaveText('Scene 1 of 2: Scene 1');

  await page.getByRole('button', { name: 'End presentation' }).click();
  await expect.poll(() => presenter.isClosed()).toBe(true);
});

test('scenes and notes survive a reload', async ({ page }) => {
  await prepare(page);
  await page.waitForTimeout(1200); // the autosave
  await page.reload();
  await page.getByTitle('Scenes and presenting').click();
  await expect(page.getByLabel('Name of scene 2')).toHaveValue('Close up');
  await expect(page.getByLabel('Notes for scene 1')).toHaveValue('Welcome everyone');
});

test('the scenes panel and the presentation are accessible', async ({ page }) => {
  await prepare(page);
  await page.waitForTimeout(400);
  const check = async () => (await new AxeBuilder({ page }).analyze()).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`);
  expect(await check()).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('panel.png') });
  await present(page);
  await page.waitForTimeout(1000);
  expect(await check()).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('presenting.png') });
});

test('a text wraps the same on every screen', async ({ page }) => {
  await page.goto('/');
  const text = 'A sentence that is long enough to reach the edge of a phone';
  await page.locator('input[accept=".json,.zip"]').setInputFiles({ name: 'g.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ cards: [], textFields: [{ id: 'text-0', text, fontSize: 24, position: { x: 100, y: 100 } }] })) });
  const height = await page.getByText(text).evaluate((el) => el.offsetHeight);
  expect(height).toBeLessThan(24 * 2 + 18); // one line
});

for (const [button, menu] of [['Elements', '.elements-submenu'], ['Expression', '.expression-menu'], ['File', '.file-menu']]) {
  test(`with the Present button in the toolbar, the ${button} menu still fits on the screen`, async ({ page }) => {
    await page.goto('/');
    await page.locator('.toolbar .btn', { hasText: button }).click();
    await page.waitForTimeout(400);
    const { width } = page.viewportSize();
    for (const part of [page.locator(menu), ...await page.locator(`${menu} button`).all()]) {
      const box = await part.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  });
}

test('a list of many scenes over a full board opens at once', async ({ page }) => {
  await page.goto('/');
  const textFields = Array.from({ length: 400 }, (_, n) => ({ id: `text-${n}`, text: `Text ${n}`, fontSize: 20, position: { x: 100, y: 100 } }));
  const scenes = Array.from({ length: 200 }, (_, n) => ({ id: `scene-${n}`, area: { x: 300, y: 200, width: n ? 800 : 20, height: n ? 450 : 20_000 } }));
  await page.locator('input[accept=".json,.zip"]').setInputFiles({ name: 'g.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ cards: [], textFields, scenes, background: { mode: 'image', image: `data:image/png;base64,${PNG.toString('base64')}` } })) });
  await expect(page.getByText('Presentation loaded')).toBeVisible();
  await page.getByTitle('Scenes and presenting').click();
  await expect(page.getByLabel('Name of scene 200')).toBeAttached();
  await page.waitForTimeout(500);
  expect(await panel(page).locator('*').count()).toBeLessThan(5000); // 80,000 when all are drawn
  const withBackground = await panel(page).locator('li [aria-hidden]').evaluateAll((all) => all.filter((el) => el.style.background.includes('url(')).length);
  expect(withBackground).toBeGreaterThan(0);
  expect(withBackground).toBeLessThan(20); // each holds a copy of the image
  expect((await panel(page).locator('li').first().boundingBox()).height).toBeLessThan(450);
  await expect(page.getByRole('button', { name: '+ Add this view' })).toBeDisabled();
});

test('asking for the presenter window again keeps it, and the show ends well', async ({ page }) => {
  await prepare(page);
  await present(page);
  const [presenter] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('n')]);
  await presenter.getByRole('button', { name: 'Show notes' }).click();
  await page.getByRole('button', { name: 'Presenter view' }).click();
  await expect(presenter.getByTestId('notes')).toHaveText('Welcome everyone');
  await page.getByRole('button', { name: 'End presentation' }).click();
  await expect(page.locator('.toolbar')).toBeVisible();
  await expect(page.getByTitle('Scenes and presenting')).toBeFocused();
});

test('from the presenter window an open card can be closed, or left for the next scene', async ({ page }) => {
  await prepare(page);
  await present(page);
  const [presenter] = await Promise.all([page.waitForEvent('popup'), page.keyboard.press('n')]);
  const card = page.locator('.maximized-view');
  const openCard = async () => {
    await page.waitForTimeout(1000); // the camera has arrived
    const box = await cards(page).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(card).toBeVisible();
  };
  await openCard();
  await presenter.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(status(page)).toHaveText('Scene 1 of 2: Scene 1');
  await openCard();
  await presenter.getByRole('button', { name: 'Next' }).click();
  await expect(card).toHaveCount(0);
  await expect(status(page)).toHaveText('Scene 2 of 2: Close up');
});

test('leaving fullscreen closes an open card first, then ends the show', async ({ page }) => {
  await prepare(page);
  await present(page);
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await page.waitForTimeout(1000);
  const box = await cards(page).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.maximized-view')).toBeVisible();
  await page.evaluate(() => document.exitFullscreen()); // what Escape does in fullscreen
  await expect(page.locator('.maximized-view')).toHaveCount(0);
  await expect(status(page)).toHaveText('Scene 1 of 2: Scene 1');
  await page.keyboard.press('Escape');
  await expect(page.locator('.toolbar')).toBeVisible();
});

test('a board with only texts shows no editing hint to the audience', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[accept=".json,.zip"]').setInputFiles({ name: 'g.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ cards: [], textFields: [{ id: 'text-0', text: 'Hello', fontSize: 24, position: { x: 100, y: 100 } }], scenes: [{ id: 'scene-0', name: 'Only', area: { x: 300, y: 200, width: 800, height: 450 } }] })) });
  await page.getByTitle('Scenes and presenting').click();
  await page.getByRole('button', { name: '▶ Present', exact: true }).click();
  await expect(status(page)).toHaveText('Scene 1 of 1: Only');
  await expect(page.getByText('to get started')).toHaveCount(0);
});
