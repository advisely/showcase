import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { addMedia, cards, fileMenu, image, loadFile, savedToStorage, video } from '../helpers.js';

test.beforeEach(async ({ page }) => {
  // The system's save dialog cannot be driven from a test: use the path every other browser takes
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.goto('/');
});

const mediaSources = (page) => cards(page).locator('img, video').evaluateAll((all) => all.map((el) => el.getAttribute('src').slice(0, 40)));

test('a video survives a reload', async ({ page }) => {
  await addMedia(page, [image('a.png'), video('v.webm')]);
  await expect(cards(page)).toHaveCount(2);
  await savedToStorage(page);
  const before = await mediaSources(page);
  await page.reload();
  await expect(cards(page)).toHaveCount(2);
  expect(await mediaSources(page)).toEqual(before);
});

test('export as ZIP, start afresh, load it again', async ({ page }) => {
  await addMedia(page, [image('a.png'), video('v.webm')]);
  await expect(cards(page)).toHaveCount(2);
  const before = await mediaSources(page);

  await fileMenu(page, 'Export');
  await page.getByRole('textbox').last().fill('My talk');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('textbox').last().press('Enter')]);
  expect(download.suggestedFilename()).toBe('My talk.zip');
  const buffer = await readFile(await download.path());

  page.once('dialog', (dialog) => dialog.accept());
  await fileMenu(page, 'New');
  await expect(cards(page)).toHaveCount(0);

  await loadFile(page, { name: 'My talk.zip', mimeType: 'application/zip', buffer });
  await expect(cards(page)).toHaveCount(2);
  expect(await mediaSources(page)).toEqual(before);
  await expect(page.getByPlaceholder('Untitled Presentation')).toHaveValue('My talk');
});

test('a damaged file, and changing your mind, leave the board alone', async ({ page }) => {
  await addMedia(page, [image('a.png')]);
  await expect(cards(page)).toHaveCount(1);

  const messages = [];
  page.on('dialog', async (dialog) => { messages.push(dialog.message()); await dialog.dismiss(); });
  await loadFile(page, { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"projectName":"x"}') });
  await expect.poll(() => messages.length).toBe(1);
  expect(messages[0]).toContain('Your current presentation is unchanged');
  await expect(cards(page)).toHaveCount(1);

  await loadFile(page, { name: 'good.json', mimeType: 'application/json', buffer: Buffer.from('{"projectName":"Other","cards":[]}') });
  await expect.poll(() => messages.length).toBe(2);
  expect(messages[1]).toContain('Replace the current presentation');
  await expect(cards(page)).toHaveCount(1);
});

test('a file that is not media is named, and the others are added', async ({ page }) => {
  await addMedia(page, [image('a.png'), { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }]);
  await expect(cards(page)).toHaveCount(1);
  await expect(page.getByText('Could not add notes.pdf')).toBeVisible();
});

test('a change made just before leaving is kept', async ({ page }) => {
  await addMedia(page, [image('a.png')]);
  await expect(cards(page)).toHaveCount(1);
  await savedToStorage(page);
  const name = page.getByPlaceholder('Untitled Presentation');
  for (const value of ['First', 'Second', 'Third']) {
    await name.fill(value);
    await name.press('Enter');
  }
  await page.goto('about:blank');
  await page.goto('/');
  await expect(name).toHaveValue('Third');
  await expect(cards(page)).toHaveCount(1);
  expect((await mediaSources(page))[0]).toContain('data:image/png');
});
