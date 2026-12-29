/** A 1x1 PNG, enough for a real image card. */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

export const image = (name) => ({ name, mimeType: 'image/png', buffer: PNG });

/** Adds media through the real file input and the orientation dialog. */
export async function addMedia(page, files, orientation = 'Landscape') {
  await page.locator('input[type=file][accept="image/*,video/*"]').setInputFiles(files);
  await page.getByRole('button', { name: orientation }).click();
  await page.locator('.modal').waitFor({ state: 'detached' });
}

export const cards = (page) => page.locator('.card');

export async function savedToStorage(page) {
  await page.locator('.last-saved').waitFor({ state: 'attached' });
}

/** The smallest thing a video card accepts: the tests check that it is kept, not that it plays. */
export const video = (name) => ({ name, mimeType: 'video/webm', buffer: Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibQ==', 'base64') });

/** Opens File and chooses an entry. */
export async function fileMenu(page, entry) {
  await page.getByTitle('File Menu').click();
  await page.locator('.file-menu-item', { hasText: entry }).first().click();
}

export const loadFile = (page, file) => page.locator('input[type=file][accept=".json,.zip"]').setInputFiles(file);
