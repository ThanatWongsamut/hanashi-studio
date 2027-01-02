import { expect, type Page } from '@playwright/test';
import { test, fits, picture, upload, openSheet, visitPhone } from './fixture.ts';

async function addAsset(page: Page, kind: string, text: string, name: string, file?: string) {
  await page.click('#addNode');
  await page.click('[data-add="' + kind + '"]');
  await page.fill('#prompt-' + kind, text);
  const node = page.locator('#adapter-' + kind);
  if (file) {
    await node.getByText('Text + image', { exact: true }).click();
    await page.setInputFiles('#file-' + kind, file);
    await expect(node.locator('img')).toBeVisible();
  }
  await node.getByRole('button', { name: 'Save asset' }).click();
  await page.fill('#presetName', name);
  await page.click('#confirmPreset');
  await expect(page.locator('#nodeLibrary')).toHaveCount(0);
  await expect(page.locator('#libraryNotice')).toContainText(name);
}
async function saveLook(page: Page, name: string, update = false) {
  await page.click('#saveLook');
  await page.fill('#lookName', name);
  await expect(page.locator('#confirmLook')).toHaveText(update ? 'Update look' : 'Save look');
  await page.click('#confirmLook');
  await expect(page.locator('#nodeLibrary')).toHaveCount(0);
  await expect(page.locator('#libraryNotice')).toContainText(name);
}
async function looks(page: Page) {
  await page.click('#showPresets');
  await page.getByRole('button', { name: 'Looks', exact: true }).click();
}
async function render(page: Page) {
  await expect(page.locator('#lookCanvas,#previewNode,#compare,#useLook')).toHaveCount(0);
  const request = page.waitForRequest((r) => r.url().endsWith('/api/jobs') && r.method() === 'POST');
  await page.click('#render');
  const input = (await request).postData();
  await expect(page.locator('#useLook')).toBeVisible();
  return input!;
}
async function erase(page: Page, name: string) {
  await page.getByRole('button', { name: 'Delete ' + name, exact: true }).click();
  await page.locator('.deleteChoice').getByText('Delete', { exact: true }).click();
  await expect(page.locator('.deleteChoice')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete ' + name, exact: true })).toHaveCount(0);
}

test('a saved café look renders identically from a fresh phone after its source assets are removed', async ({
  studio: page,
  browser,
}) => {
  await page.fill('#name', 'Aoi');
  await page.setInputFiles('#file', upload);
  await expect(page.locator('#toast')).toHaveText('Reference updated');
  // Saving a multi-photo look depends on the local library, even when
  // Studio cannot determine which rendering workflow to use yet.
  await page.route('**/api/renderer?guide=1', (route) => route.abort());
  await page.click('#workflowLink');
  await expect(page.locator('#saveLook')).toBeDisabled();
  await addAsset(page, 'clothing', 'White trim', 'Ringer tee', picture);
  await addAsset(page, 'hairstyle', 'Wispy fringe', 'Soft layers', upload);
  await addAsset(page, 'background', 'A white café with a wooden counter', 'Espresso bar');
  await page.selectOption('#framing', 'waist');
  await page.click('#performance summary');
  await page.selectOption('#angle', '0');
  await page.selectOption('#pose', '37');
  await page.click('#styling summary');
  await page.fill('#lighting', 'Window light');
  await page.fill('#details', 'Phone camera');
  await expect(page.locator('#recheck')).toBeVisible();
  await expect(page.locator('#render')).toBeDisabled();
  await expect(page.locator('#copyLook')).toBeDisabled();
  await expect(page.locator('#saveLook')).toBeEnabled();
  await saveLook(page, 'Morning café');
  await page.unroute('**/api/renderer?guide=1');
  await page.click('#recheck');
  const initial = await render(page);
  expect(JSON.parse(initial).guides).toHaveLength(2);
  expect(JSON.parse(initial).change).toContain('hairstyle from <Picture 2>');
  expect(JSON.parse(initial).change).toContain('clothing from <Picture 3>');
  await looks(page);
  await page.getByRole('button', { name: 'Open look Morning café' }).click();
  await expect(page.locator('#useLook,#previewNode')).toHaveCount(0);
  await page.click('#saveLook');
  await expect(page.locator('#lookName')).toHaveValue('Morning café');
  await expect(page.locator('#confirmLook')).toHaveText('Update look');
  await page.keyboard.press('Escape');
  await page.click('#clearLook');
  await page.click('#closeLook');

  const phone = await browser.newPage({ viewport: { width: 320, height: 660 } });
  try {
    await phone.goto(page.url());
    await expect(phone.locator('#name')).toHaveValue('Yui');
    await phone.click('#workflowLink');
    await fits(phone, '#appearance');
    await phone.click('#showPresets');
    await expect(phone.locator('.loadPreset')).toHaveCount(3);
    await fits(phone, '#nodeLibrary');
    const category = phone.getByLabel('Asset category');
    await category.selectOption('clothing');
    await expect(phone.locator('.loadPreset')).toHaveText(/Ringer tee/);
    await category.selectOption('background');
    await phone.getByLabel('Search library').fill('wooden');
    await phone.locator('.loadPreset').click();
    await expect(phone.locator('#prompt-background')).toHaveValue('A white café with a wooden counter');
    await phone.locator('.browseAssets').click();
    await expect(category).toHaveValue('background');
    await phone.getByRole('button', { name: 'Rename Espresso bar' }).click();
    await phone.getByLabel('New name').fill('Coffee shop');
    await phone.getByRole('button', { name: 'Save name' }).click();
    await erase(phone, 'Coffee shop');
    await category.selectOption('');
    await erase(phone, 'Ringer tee');
    await erase(phone, 'Soft layers');
    await phone.reload();
    await phone.click('#workflowLink');
    await looks(phone);
    await expect(phone.locator('.loadLook')).toHaveCount(1);
    await fits(phone, '#nodeLibrary');
    await phone.locator('.loadLook').click();
    await expect(phone.locator('#baseCaption')).toContainText('Aoi');
    await expect(phone.locator('#name')).toHaveValue('Yui');
    await expect(phone.locator('#angle')).toHaveValue('0');
    await expect(phone.locator('#pose')).toHaveValue('37');
    await expect(phone.locator('#lighting')).toHaveValue('Window light');
    await expect(phone.locator('#details')).toHaveValue('Phone camera');
    await fits(phone, '#appearance');
    expect((await render(phone)) === initial).toBe(true);
    await phone.click('#useLook');
    await expect(phone.locator('#name')).toHaveValue('Aoi');
    await phone.reload();
    await expect(phone.locator('#name')).toHaveValue('Aoi');
    await phone.click('#workflowLink');
    await expect(phone.locator('.adapterNode')).toHaveCount(3);
    await looks(phone);
    await erase(phone, 'Morning café');
  } finally {
    await phone.close();
  }
});

test('saving a draft never sends bypassed photos, hidden text or requests to generation', async ({
  studio: page,
}) => {
  let jobs = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/jobs')) jobs++;
  });
  await page.setViewportSize({ width: 520, height: 750 });
  await page.click('#workflowLink');
  const row = await page.locator('.workflowToolbar').evaluate((el) => {
    const title = el.querySelector('h2')!.getBoundingClientRect();
    const close = el.querySelector('#closeLook')!.getBoundingClientRect();
    return Math.abs(title.y + title.height / 2 - close.y - close.height / 2);
  });
  expect(row).toBeLessThan(2);
  for (const kind of ['clothing', 'hairstyle']) {
    await page.click('#addNode');
    await page.click('[data-add="' + kind + '"]');
    await page.fill('#prompt-' + kind, 'Dormant text');
    await page.click('#adapter-' + kind + ' .adapterModes button:nth-child(2)');
    await page.setInputFiles('#file-' + kind, upload);
    await expect(page.locator('#adapter-' + kind + ' img')).toBeVisible();
  }
  await page.click('#adapter-hairstyle .toggleAdapter');
  await expect(page.locator('#adapter-hairstyle .savePreset')).toBeDisabled();
  const request = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/library'));
  await saveLook(page, 'Studio draft');
  const { content } = (await request).postDataJSON();
  expect(content.adapters).toHaveLength(1);
  expect(content.adapters[0].kind).toBe('clothing');
  expect(content.adapters[0].text).toBe('');
  await looks(page);
  await page.getByRole('button', { name: 'Open look Studio draft' }).click();
  await expect(page.locator('.adapterNode')).toHaveCount(1);
  await expect(page.locator('#previewNode')).toHaveCount(0);
  await looks(page);
  await erase(page, 'Studio draft');
  expect(jobs).toBe(0);
});

test('saved looks retain the master and selected reference separately and can reuse the current base', async ({
  studio: page,
}) => {
  await openSheet(page);
  await page.click('#useRef');
  await expect(page.locator('#baseCaption')).toHaveText('Neutral master');
  await page.click('#chooseGuide');
  await page.click('[data-set="3"]');
  await page.click('#useRef');
  await page.fill('#background', 'Quiet park');
  await saveLook(page, 'Afternoon');
  await page.fill('#background', 'White terrace');
  await saveLook(page, 'Afternoon', true);
  const first = await render(page);
  await page.click('#closeLook');
  await page.setInputFiles('#file', picture);
  await expect(page.locator('#toast')).toHaveText('Reference updated');
  await page.fill('#name', 'Mina');
  await visitPhone(page);
  await page.click('#workflowLink');
  const current = await page.locator('#baseThumb').getAttribute('src');
  await looks(page);
  await page.locator('.keepBase').click();
  expect((await page.locator('#baseThumb').getAttribute('src')) === current).toBe(true);
  await expect(page.locator('#background')).toHaveValue('White terrace');
  await expect(page.locator('#guideThumb')).toBeVisible();
  await looks(page);
  await page.locator('.loadLook').click();
  await expect(page.locator('#baseCaption')).toHaveText('Yui · Neutral master');
  expect((await render(page)) === first).toBe(true);
  await page.click('#resetMaster');
  await expect(page.locator('#baseThumb')).toHaveAttribute('src', /\/yui.png$/);
  await expect(page.locator('#previewNode')).toHaveCount(0);
  await page.click('#clearLook');
  expect((await page.locator('#baseThumb').getAttribute('src')) === current).toBe(true);
  await expect(page.locator('#name')).toHaveValue('Mina');
  await looks(page);
  await erase(page, 'Afternoon');
});

test('a different saved character cannot replace the current neutral master just by opening a draft', async ({
  studio: page,
}) => {
  await page.fill('#name', 'Aoi');
  await page.setInputFiles('#file', upload);
  await expect(page.locator('#toast')).toHaveText('Reference updated');
  await page.click('#workflowLink');
  await page.fill('#background', 'Garden');
  await saveLook(page, 'Garden visit');
  await page.click('#closeLook');
  await page.click('#adjust');
  await page.click('#sample');
  await page.click('#apply');
  await expect(page.locator('#editor')).toHaveCount(0);
  await page.fill('#name', 'Yui');
  await expect(page.locator('#name')).toHaveValue('Yui');
  await openSheet(page);
  await page.click('#useRef');
  await expect(page.locator('#baseCaption')).toHaveText('Neutral master');
  const master = await page.locator('#baseThumb').getAttribute('src');
  await looks(page);
  await page.getByRole('button', { name: 'Open look Garden visit' }).click();
  await expect(page.locator('#baseCaption')).toHaveText('Aoi · Original');
  await page.click('#clearLook');
  await expect(page.locator('#baseCaption')).toHaveText('Neutral master');
  expect((await page.locator('#baseThumb').getAttribute('src')) === master).toBe(true);
  await looks(page);
  await page.getByRole('button', { name: 'Open look Garden visit' }).click();
  await page.click('#closeLook');
  await openSheet(page);
  await page.click('[data-set="3"]');
  await page.click('#useRef');
  await expect(page.locator('#baseCaption')).toHaveText('Neutral master');
  await expect(page.locator('#guideThumb')).toBeVisible();
  await expect(page.locator('#name')).toHaveValue('Yui');
  await looks(page);
  await erase(page, 'Garden visit');
});

test('a stale draft stays editable as a separate look after another window updates the original', async ({
  studio: page,
  browser,
}) => {
  await page.click('#workflowLink');
  await page.fill('#background', 'Window seat');
  await saveLook(page, 'Morning');
  await page.fill('#background', 'My edits');
  await page.click('#closeLook');
  const other = await browser.newPage();
  try {
    await other.goto(page.url());
    await other.click('#workflowLink');
    await looks(other);
    await other.getByRole('button', { name: 'Open look Morning' }).click();
    await expect(other.locator('#nodeLibrary')).toHaveCount(0);
    await expect(other.locator('#background')).toHaveValue('Window seat');
    await other.fill('#background', 'Outdoor terrace');
    await expect(other.locator('#background')).toHaveValue('Outdoor terrace');
    await saveLook(other, 'Morning', true);
  } finally {
    await other.close();
  }
  await page.click('#workflowLink');
  await page.click('#saveLook');
  await expect(page.locator('#lookName')).toHaveValue('Morning');
  await expect(page.locator('.libraryNote')).toContainText('changed since you opened it');
  await expect(page.locator('#confirmLook')).toBeDisabled();
  await page.fill('#lookName', 'Afternoon');
  await page.click('#confirmLook');
  await expect(page.locator('#nodeLibrary')).toHaveCount(0);
  await looks(page);
  await page.getByRole('button', { name: 'Open look Morning' }).click();
  await expect(page.locator('#background')).toHaveValue('Outdoor terrace');
  await looks(page);
  await page.getByRole('button', { name: 'Open look Afternoon' }).click();
  await expect(page.locator('#background')).toHaveValue('My edits');
  await looks(page);
  await erase(page, 'Morning');
  await erase(page, 'Afternoon');
});

test('legacy presets stay in this browser until explicitly copied and remain independent', async ({
  studio: page,
}) => {
  const id = 'clothing:early coat';
  await page.evaluate(
    (id) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('hanashi', 1);
        request.onsuccess = () => {
          const tx = request.result.transaction('portraits', 'readwrite');
          tx.objectStore('portraits').put(
            {
              id,
              name: 'Early coat',
              adapter: { kind: 'clothing', enabled: true, mode: 'text', text: 'An old navy coat' },
            },
            'look-preset-v1:' + id
          );
          tx.oncomplete = () => {
            request.result.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    id
  );
  await page.reload();
  await page.click('#workflowLink');
  await page.click('#showPresets');
  await page.locator('.legacyPresets summary').click();
  await expect(page.locator('.loadPreset')).toHaveCount(0);
  await page.getByRole('button', { name: 'Copy to library' }).click();
  await expect(page.locator('#presetName')).toHaveValue('Early coat');
  await page.fill('#presetName', 'Library coat');
  await page.click('#confirmPreset');
  await page.click('#showPresets');
  await erase(page, 'Library coat');
  await page.locator('.legacyPresets summary').click();
  await page.locator('.useLegacy').click();
  await expect(page.locator('#prompt-clothing')).toHaveValue('An old navy coat');
  await page.click('#showPresets');
  await page.locator('.legacyPresets summary').click();
  await erase(page, 'Early coat');
  await page.reload();
  await page.click('#workflowLink');
  await page.click('#showPresets');
  await expect(page.getByText('No assets here yet')).toBeVisible();
  await expect(page.locator('.legacyPresets')).toHaveCount(0);
});
