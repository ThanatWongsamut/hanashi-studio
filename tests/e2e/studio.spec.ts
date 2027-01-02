import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { episode } from '../helpers.ts';
import { test, openSheet, visitPhone, fits, picture, upload } from './fixture.ts';

test('sample, adjustment, drag and drop, export and per-view undo survive a reload', async ({
  studio: page,
}) => {
  await openSheet(page);
  await expect(page.locator('#countRefs')).toHaveText('10 / 32 ready');
  await expect(page.locator('#generateRefs')).toHaveText('Generate 22');
  const [overview] = await Promise.all([page.waitForEvent('download'), page.click('#exportSheet')]);
  expect(overview.suggestedFilename()).toBe('Yui-reference.png');
  expect((await readFile(await overview.path())).readUInt32BE(16)).toBe(1440);
  const [plan] = await Promise.all([page.waitForEvent('download'), page.click('#exportPrompts')]);
  expect(JSON.parse(await readFile(await plan.path(), 'utf8'))).toHaveLength(32);
  const [photo] = await Promise.all([page.waitForEvent('download'), page.click('#saveRef')]);
  expect(photo.suggestedFilename()).toMatch(/Neutral-master/);
  await page.click('#promptRef');
  await expect(page.locator('#refStatus')).toContainText('Copied');
  await page.click('#closeSheet');
  const initial = await page
    .locator('#preview')
    .evaluate((c: HTMLCanvasElement) => c.toDataURL().length);
  await page.click('#adjust');
  await page.locator('#controls input').first().fill('160');
  await page.locator('#controls input').nth(1).fill('80');
  await page.check('#fitPhoto');
  await page.click('#apply');
  expect(
    await page.locator('#preview').evaluate((c: HTMLCanvasElement) => c.toDataURL().length)
  ).not.toEqual(initial);
  await page.click('#expand');
  await expect(page.locator('#full')).toBeVisible();
  await page.click('#closeLarge');
  await page.click('#adjust');
  await page.click('#base');
  await page.click('#apply');
  await page.evaluate(async () => {
    const dto = new DataTransfer();
    const blob = await (await fetch('/yui.png')).blob();
    dto.items.add(new File([blob], 'photo.png', { type: 'image/png' }));
    document
      .getElementById('drop')
      ?.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: dto }));
  });
  await expect(page.locator('#toast')).toContainText('Reference updated');
  await openSheet(page);
  await expect(page.locator('#countRefs')).toHaveText('0 / 32 ready');
  await page.setInputFiles('#refFile', upload);
  await expect(page.locator('#refStatus')).toContainText('Saved');
  await page.click('#removeRef');
  await page.click('#undoRef');
  await expect(page.locator('#refStatus')).toContainText('restored');
  await page.reload();
  await openSheet(page);
  await expect(page.locator('#countRefs')).toHaveText('1 / 32 ready');
  await visitPhone(page);
  await fits(page, '#sheet');
});

test('one source fills 32 slots even after a tab closes, then proposals and manual overrides remain independent', async ({
  studio: page,
}) => {
  await page.setInputFiles('#file', picture);
  await expect(page.locator('#toast')).toContainText('Reference updated');
  await openSheet(page);
  await expect(page.locator('#generateRefs')).toHaveText('Generate 32');
  await page.click('#generateRefs');
  await expect(page.locator('#pauseBatch')).toBeVisible();
  await page.click('#pauseBatch');
  await expect(page.locator('#pauseBatch')).toHaveText('Resume');
  await page.click('#pauseBatch');
  await expect(page.locator('#pauseBatch')).toHaveText('Pause');
  const context = page.context();
  await page.close();
  const tab = await context.newPage();
  await tab.goto('/');
  await tab.click('#openSheet');
  await expect(tab.locator('#countRefs')).toHaveText('32 / 32 ready', { timeout: 20000 });
  await expect(tab.locator('#generateRefs')).toHaveText('Complete');
  await tab.click('[data-set="4"]');
  await expect(tab.locator('#slots img')).toHaveCount(12);
  const tile = async (id: number) => tab.locator('[data-slot="' + id + '"] img').getAttribute('src');
  const old = await tile(22),
    untouched = await tile(23);
  await tab.click('#makeRef');
  await expect(tab.locator('#useRef')).toHaveText('Save this view');
  expect(await tile(22)).toBe(old);
  await tab.click('#removeRef');
  expect(await tile(22)).toBe(old);
  await tab.click('#makeRef');
  await expect(tab.locator('#useRef')).toHaveText('Save this view');
  await tab.click('#useRef');
  await expect(tab.locator('#undoRef')).toBeVisible();
  expect(await tile(22)).not.toBe(old);
  expect(await tile(23)).toBe(untouched);
  await tab.click('#undoRef');
  await expect(tab.locator('#refStatus')).toContainText('restored');
  expect(await tile(22)).toBe(old);
  await tab.setInputFiles('#refFile', upload);
  await expect(tab.locator('#refStatus')).toContainText('Saved');
  await tab.reload();
  await openSheet(tab);
  await tab.click('[data-set="4"]');
  expect(await tile(22)).not.toBe(old);
  expect(await tile(23)).toBe(untouched);
  await tab.click('#removeRef');
  await expect(tab.locator('#generateRefs')).toHaveText('Generate 1');
  await tab.selectOption('#batchMode', 'all');
  await expect(tab.locator('#generateRefs')).toHaveText('Regenerate 32');
});

test('the visual editor supports dragging, connecting, guide priority, previews, importing and a stacked phone layout', async ({
  studio: page,
}) => {
  await openSheet(page);
  await page.click('#useRef');
  await expect(page.locator('#baseCaption')).toContainText('Neutral master');
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
  await expect(page.locator('#previewNode, #lookCanvas, #compare, #useLook')).toHaveCount(0);
  await page.click('#chooseGuide');
  await page.click('[data-set="3"]');
  await page.click('#useRef');
  await expect(page.locator('#framing')).toHaveValue('waist');
  await expect(page.locator('#guideHint')).toContainText('Connected');
  await page.click('#connectGuide');
  await expect(page.locator('#guideHint')).toContainText('Bypassed');
  await page.click('#refIn');
  await expect(page.locator('#guideHint')).toContainText('Connected');
  await page.locator('#refOut').press('Enter');
  await expect(page.locator('#guideHint')).toContainText('Bypassed');
  await page.dragAndDrop('#refOut', '#refIn', { timeout: 5000 });
  await expect(page.locator('#board')).toHaveClass(/linked/);
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  const head = page.locator('#identityNode .nodeHead');
  const pos = (await head.boundingBox())!;
  await page.mouse.move(pos.x + 22, pos.y + 16);
  await page.mouse.down();
  await page.mouse.move(pos.x + 67, pos.y + 30, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await head.boundingBox())!.x).toBeGreaterThan(pos.x + 30);
  await page.click('#resetNodes');
  await expect.poll(async () => Math.abs((await head.boundingBox())!.x - pos.x)).toBeLessThan(1);
  await page.click('#performance summary');
  await page.selectOption('#expression', '24');
  await page.selectOption('#pose', '34');
  await page.click('#styling summary');
  await page.fill('#season', 'winter');
  await page.fill('#hairstyle', 'short bob');
  await page.click('#clothing');
  await page.keyboard.type('red jacket');
  await expect(page.locator('#clothing')).toBeFocused();
  await expect(page.locator('#clothing')).toHaveValue('red jacket');
  await page.click('#copyLook');
  await expect(page.locator('#copyLook')).toHaveText('Copied');
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  for (const part of ['Picture 2', 'ceramic cup', 'red jacket', 'short bob', 'winter', 'thinking'])
    expect(prompt).toContain(part);
  const post = page.waitForRequest((r) => r.url().endsWith('/api/jobs') && r.method() === 'POST');
  await page.click('#render');
  expect((await post).postDataJSON().guide).toMatch(/^data:image\/png/);
  await expect(page.locator('#useLook')).toBeVisible();
  await expect(page.locator('#lookCanvas')).toBeVisible();
  await expect(page.locator('.react-flow__node')).toHaveCount(4);
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);
  await page.click('#compare');
  await expect(page.locator('#useLook')).toBeDisabled();
  await page.click('#compare');
  await page.click('#useLook');
  await expect(page.locator('#toast')).toHaveText('Character look updated');
  await visitPhone(page);
  await page.click('#workflowLink');
  await fits(page, '#appearance');
  await page.click('#clearGuide');
  await page.click('#resetMaster');
  await page.setInputFiles('#lookFile', picture);
  await expect(page.locator('#useLook')).toBeVisible();
  await page.click('#useLook');
  const [image] = await Promise.all([page.waitForEvent('download'), page.click('#downloadLook')]);
  expect(image.suggestedFilename()).toBe('Yui-episode.png');
  await page.reload();
  await page.click('#workflowLink');
  await expect(page.locator('#framing')).toHaveValue('waist');
  await expect(page.locator('#clothing')).toHaveValue('red jacket');
});

test('a Thai brief and Surprise me produce exact previews, subtitles and reusable scripts', async ({
  studio: page,
}) => {
  const existing = (await (await page.request.get('/api/scripts')).json()).length;
  await page.click('#connect');
  await expect(page.locator('#status')).toContainText('Signed in');
  await page.fill('#model', 'test-model');
  await page.click('#saveModel');
  await page.click('#generate');
  await expect(page.locator('#error')).toContainText('Add a story');
  await page.fill('#story', 'แวะซื้อขนมปังที่ร้านประจำแล้วกินหมดทั้งสองชิ้น');
  await page.selectOption('#level', 'N4');
  await page.selectOption('#length', '30');
  await page.fill('#name', 'Yui');
  const preview = await page
    .locator('#preview')
    .evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL().split(',')[1]);
  const request = page.waitForRequest((r) => r.url().endsWith('/api/jobs'));
  await page.click('#generate');
  const body = (await request).postDataJSON();
  expect(body).toMatchObject({
    action: 'script',
    level: 'N4',
    seconds: 30,
    name: 'Yui',
    mode: 'brief',
    model: 'test-model',
  });
  expect(body.story).toContain('แวะซื้อ');
  await expect(page.locator('#reader .th')).toHaveText(episode.lines.map((line) => line.thai));
  await expect(page.locator('#reader .jp')).toHaveText(episode.lines.map((line) => line.display));
  expect(page.url()).toMatch(/#scripts\/ep-/);
  const image = await page.locator('#reader img').getAttribute('src');
  const saved = await page.request.get(image!);
  expect((await saved.body()).equals(Buffer.from(preview, 'base64'))).toBe(true);
  await page.getByText('Copy Japanese', { exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    episode.lines.map((line) => line.display).join('\n')
  );
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('Save JSON', { exact: true }).click(),
  ]);
  const data = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(data.lines).toEqual(episode.lines);
  expect(data.episode_id + '.json').toBe(download.suggestedFilename());
  await page.getByText('All scripts', { exact: true }).click();
  await page.locator('#library .scriptItem').first().click();
  await visitPhone(page);
  await page.getByText('Use portrait', { exact: true }).click();
  await expect(page.locator('#story')).toHaveValue('');
  await expect(page.locator('#level')).toHaveValue('N4');
  await page.click('#reset');
  await page.click('#random');
  const twist = await page.textContent('#twist');
  await page.click('#shuffle');
  await expect(page.locator('#twist')).not.toHaveText(twist!);
  await page.click('#generate');
  await expect(page.locator('#stop')).toBeEnabled();
  await page.reload();
  await expect(page.locator('#reader .line')).toHaveCount(4);
  await expect(page.locator('#reader strong')).toContainText('N5');
  await page.click('#studioLink');
  await page.click('#generate');
  await page.click('#stop');
  await expect(page.locator('#progress')).not.toBeVisible();
  await expect(page.locator('#error')).toHaveText('Cancelled.');
  await page.click('#libraryLink');
  await expect(page.locator('.scriptItem')).toHaveCount(existing + 2);
});

test('an existing v1 portrait, settings, sheet and a removed sample view survive the migration', async ({
  studio: page,
}) => {
  await page.evaluate(async () => {
    localStorage.setItem(
      'hanashi.settings.v1',
      JSON.stringify({
        name: 'Previous',
        story: 'Old story',
        length: '180',
        model: '',
        level: 'N4',
        mode: 'brief',
        twist: 'Old twist',
      })
    );
    const src = new URL('/yui.png', location.href).href;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(src));
    const key = 'sheet-v1-' + Array.from(new Uint8Array(bytes)).join('-');
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('hanashi', 1);
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction('portraits', 'readwrite');
        const store = transaction.objectStore('portraits');
        store.put(
          {
            base: src,
            source: null,
            adjustments: { zoom: 130, brightness: 90, warmth: 5, x: 0, y: 0 },
            look: { clothing: 'old jacket' },
          },
          'current'
        );
        const views = Array(15).fill(null);
        views[0] = src;
        views[12] = src;
        store.put(views, key);
        store.put({ src: null, previous: src }, key + ':0');
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onabort = () => reject(Error('Cannot seed test library.'));
      };
    });
  });
  await page.reload();
  await expect(page.locator('#name')).toHaveValue('Previous');
  await expect(page.locator('#story')).toHaveValue('Old story');
  await expect(page.locator('#level')).toHaveValue('N4');
  await page.click('#adjust');
  await expect(page.locator('#controls input').first()).toHaveValue('130');
  await page.click('#cancelEdit');
  await openSheet(page);
  await expect(page.locator('#countRefs')).toHaveText('2 / 32 ready');
  await page.click('[data-slot="0"]');
  await expect(page.locator('#noPhoto')).toBeVisible();
  await page.click('#undoRef');
  await expect(page.locator('#countRefs')).toHaveText('3 / 32 ready');
  await page.click('#closeSheet');
  await page.click('[data-look="clothing"]');
  await expect(page.locator('#clothing')).toHaveValue('old jacket');
});

test('without either provider, setup, manual looks, and exports stay available', async ({ page }) => {
  const jobs: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith('/api/jobs')) jobs.push(r.url());
  });
  await page.route('**/api/status', (route) => route.fulfill({ json: { account: 'missing' } }));
  await page.route('**/api/renderer*', (route) => route.fulfill({ json: { state: 'missing' } }));
  await page.goto('/');
  await page.fill('#story', 'An afternoon at a café');
  await page.click('#generate');
  await expect(page.locator('#status')).toContainText('was not found');
  await page.keyboard.press('Escape');
  await openSheet(page);
  await expect(page.locator('#generateRefs')).toBeDisabled();
  await expect(page.locator('#addRef')).toBeEnabled();
  await expect(page.locator('#exportPrompts')).toBeEnabled();
  await page.click('#closeSheet');
  await page.click('[data-look="clothing"]');
  await page.getByRole('button', { name: 'Wool coat' }).click();
  await expect(page.locator('#clothing')).toHaveValue('Wool coat');
  await expect(page.locator('#h3Help')).toContainText('needs a workflow');
  await expect(page.locator('#render')).toBeDisabled();
  await page.click('#copyLook');
  await expect(page.locator('#copyLook')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Wool coat');
  await page.setInputFiles('#lookFile', upload);
  await page.click('#useLook');
  await expect(page.locator('#toast')).toHaveText('Character look updated');
  await page.reload();
  await page.click('[data-look="hairstyle"]');
  await expect(page.locator('#clothing')).toHaveValue('Wool coat');
  expect(jobs).toEqual([]);
});

test('bypassing an unavailable paired graph retains the guide and uses one picture', async ({
  studio: page,
}) => {
  await page.route('**/api/renderer?guide=1', (route) => route.fulfill({ json: { state: 'missing' } }));
  await openSheet(page);
  await page.click('[data-set="3"]');
  await page.click('#useRef');
  await expect(page.locator('#h3Help')).toContainText('needs a workflow');
  await expect(page.locator('#render')).toBeDisabled();
  await page.click('#connectGuide');
  await expect(page.locator('#render')).toBeEnabled();
  await expect(page.locator('#guideThumb')).toBeVisible();
  const posted = page.waitForRequest((r) => r.url().endsWith('/api/jobs') && r.method() === 'POST');
  await page.click('#render');
  expect((await posted).postDataJSON()).not.toHaveProperty('guide');
  await expect(page.locator('#useLook')).toBeVisible();
  await page.click('#connectGuide');
  await expect(page.locator('#render')).toBeDisabled();
  await expect(page.locator('#useLook')).not.toBeVisible();
  await expect(page.locator('#previewNode, #lookCanvas, #compare')).toHaveCount(0);
});

test('the reader and JSON download accept an early saved episode without restoring retired controls', async ({
  studio: page,
}) => {
  const id = 'ep-1700000000000-12345678';
  const saved = { ...episode, episode_id: id, relationship: 'legacy' };
  await page.click('#libraryLink');
  await page.locator('a[href="#scripts/' + id + '"]').click();
  await expect(page.locator('#reader .jp')).toHaveText(episode.lines.map((line) => line.display));
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('Save JSON', { exact: true }).click(),
  ]);
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(saved);
  await page.click('#studioLink');
  await expect(page.getByText('Relationship', { exact: true })).toHaveCount(0);
});

test('a library portrait starts with a separate sheet and a saved sample still wins on reload', async ({
  page,
}) => {
  const body = await readFile(upload);
  let requests = 0;
  await page.route('**/api/default-portrait', (route) => {
    requests++;
    return route.fulfill({ contentType: 'image/png', body });
  });
  await page.goto('/');
  await openSheet(page);
  await expect(page.locator('#countRefs')).toHaveText('0 / 32 ready');
  await page.click('#closeSheet');
  await visitPhone(page);
  await page.click('#adjust');
  await page.click('#sample');
  await page.click('#apply');
  await expect(page.locator('#editor')).toBeHidden();
  const beforeReload = requests;
  await page.reload();
  await openSheet(page);
  await expect(page.locator('#countRefs')).toHaveText('10 / 32 ready');
  expect(requests).toBe(beforeReload);
});

test('an unreadable library PNG falls back to Yui without saving over the next startup', async ({
  page,
}) => {
  const body = await readFile(upload);
  let damaged = true;
  await page.route('**/api/default-portrait', (route) =>
    route.fulfill({ contentType: 'image/png', body: damaged ? body.subarray(0, 33) : body })
  );
  await page.goto('/');
  await openSheet(page);
  await expect(page.locator('#countRefs')).toHaveText('10 / 32 ready');
  damaged = false;
  await page.reload();
  await openSheet(page);
  await expect(page.locator('#countRefs')).toHaveText('0 / 32 ready');
});
