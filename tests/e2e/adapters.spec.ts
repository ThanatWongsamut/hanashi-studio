import { expect, type Page } from '@playwright/test';
import { adapterKinds, type AdapterKind } from '@hanashi/contracts';
import { portraitPrompt } from '@hanashi/domain';
import { test, picture, upload, visitPhone, fits } from './fixture.ts';

async function addNode(page: Page, kind: AdapterKind) {
  await page.click('#addNode');
  await expect(page.locator('.nodeOptions button')).toHaveCount(7);
  await page.click('[data-add="' + kind + '"]');
  await expect(page.locator('#adapter-' + kind + ' .adapterModes')).toBeVisible();
}
async function savePreset(page: Page, kind: AdapterKind, name: string, update = false) {
  await page.click('#adapter-' + kind + ' .savePreset');
  await page.fill('#presetName', name);
  await expect(page.locator('#confirmPreset')).toHaveText(update ? 'Update preset' : 'Save preset');
  await page.click('#confirmPreset');
  await expect(page.locator('#nodeLibrary')).not.toBeVisible();
}
async function alignInputs(page: Page) {
  await expect
    .poll(() =>
      page.locator('.sourceRow').evaluateAll((rows) =>
        rows.every((row) => {
          const port = row.querySelector('.adapterPort')!.getBoundingClientRect();
          const title = row.querySelector('button')!.getBoundingClientRect();
          return Math.abs(port.y + port.height / 2 - title.y - title.height / 2) < 2;
        })
      )
    )
    .toBe(true);
}

test('a clothing preset with text and a photo survives reload, can be reused and edited independently', async ({
  studio: page,
}) => {
  await page.click('[data-look="clothing"]');
  await page.fill('#clothing', 'Indigo yukata');
  await addNode(page, 'clothing');
  await expect(page.locator('#prompt-clothing')).toHaveValue('Indigo yukata');
  await expect(page.locator('#clothing')).toHaveCount(0);
  await page.click('#adapter-clothing .adapterModes button:last-child');
  await expect(page.locator('#render')).toBeDisabled();
  await page.setInputFiles('#file-clothing', upload);
  await expect(page.locator('#adapter-clothing img')).toBeVisible();
  await savePreset(page, 'clothing', 'Festival');
  await page.reload();
  await page.setInputFiles('#file', picture);
  await expect(page.locator('#toast')).toContainText('Reference updated');
  await page.click('#workflowLink');
  await expect(page.locator('.adapterNode')).toHaveCount(0);
  await addNode(page, 'hairstyle');
  await page.locator('#adapter-hairstyle .choices').getByText('Low bun', { exact: true }).click();
  await page.click('#showPresets');
  await expect(page.locator('.loadPreset')).toContainText('Festival');
  await page.click('.loadPreset');
  await expect(page.locator('#prompt-clothing')).toHaveValue('Indigo yukata');
  await expect(page.locator('#adapter-clothing img')).toBeVisible();
  await expect(page.locator('#adapter-hairstyle')).toContainText('Low bun');
  await page.fill('#prompt-clothing', 'Cotton yukata with blue sleeves');
  await savePreset(page, 'clothing', 'Festival', true);
  await page.click('#showPresets');
  await expect(page.locator('.loadPreset')).toHaveCount(1);
  await page.click('.loadPreset');
  await expect(page.locator('#prompt-clothing')).toHaveValue('Cotton yukata with blue sleeves');
  await page.click('#showPresets');
  await page.getByRole('button', { name: 'Delete Festival' }).click();
  await page.locator('.deleteChoice').getByText('Delete', { exact: true }).click();
  await expect(page.locator('.loadPreset')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#adapter-clothing img')).toBeVisible();
  await page.click('#clearLook');
  await expect(page.locator('.adapterNode')).toHaveCount(0);
  await expect(page.locator('#render')).toBeDisabled();
});

test('connected adapter nodes send only active inputs and apply one final portrait', async ({
  studio: page,
}) => {
  await page.click('#workflowLink');
  await addNode(page, 'clothing');
  await page.click('#adapter-clothing .adapterModes button:last-child');
  await page.locator('#prompt-clothing').pressSequentially('Keep the jacket, navy blue');
  await page.setInputFiles('#file-clothing', upload);
  await expect(page.locator('#adapter-clothing img')).toBeVisible();
  await addNode(page, 'hairstyle');
  await page.fill('#prompt-hairstyle', 'Low bun');
  await addNode(page, 'accessories');
  await page.fill('#prompt-accessories', 'Tiny gold hoops');
  await addNode(page, 'background');
  await page.fill('#prompt-background', 'hidden text');
  await page.click('#adapter-background .adapterModes button:nth-child(2)');
  await page.setInputFiles('#file-background', picture);
  await expect(page.locator('#adapter-background img')).toBeVisible();
  await expect(page.locator('#render')).toHaveText('Render preview');
  await expect(page.locator('#appearance')).not.toContainText(/comfyui|\bpass(es)?\b/i);
  await expect(page.locator('#lookCanvas, #previewNode, #compare, #passPlan')).toHaveCount(0);
  await expect(page.locator('.react-flow__edge')).toHaveCount(5);
  await alignInputs(page);
  await page.locator('#accessoriesOut').press('Enter');
  await expect(page.locator('.react-flow__edge')).toHaveCount(4);
  await page.click('#copyLook');
  await expect(page.locator('#copyLook')).toHaveText('Copied');
  const copy = await page.evaluate(() => navigator.clipboard.readText());
  expect(copy).toContain('Use only the clothing from <Picture 2>.');
  expect(copy).toContain('Use only the background from <Picture 3>.');
  expect(copy).not.toMatch(/hidden text|Tiny gold|base64|\bpass(es)?\b/i);
  await page.dragAndDrop('#accessoriesOut', '#accessoriesIn', { timeout: 5000 });
  await expect(page.locator('.react-flow__edge')).toHaveCount(5);
  await page.click('#adapter-background .toggleAdapter');
  await expect(page.locator('.react-flow__edge')).toHaveCount(4);
  await page.click('#adapter-background .toggleAdapter');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.click('#performance summary');
  await alignInputs(page);
  await page.click('#performance summary');
  await fits(page, '#appearance');
  const posted = page.waitForRequest((r) => r.url().endsWith('/api/jobs') && r.method() === 'POST');
  await page.click('#render');
  const data = (await posted).postDataJSON();
  expect(data.guides).toHaveLength(2);
  expect(data.guides[0]).toMatch(/^data:image\/png/);
  expect(data.guides[0] === data.guides[1]).toBe(false);
  expect(data).not.toHaveProperty('guide');
  expect(data).not.toHaveProperty('vary');
  expect(data).not.toHaveProperty('extraPasses');
  for (const item of ['jacket', 'Low bun', 'Tiny gold hoops', 'clothing'])
    expect(data.change).toContain(item);
  expect(data.change).not.toContain('hidden text');
  expect(data.change).toContain('background from <Picture 3>');
  await expect(page.locator('#lookCanvas')).toBeVisible();
  await page.click('#useLook');
  await expect(page.locator('#toast')).toHaveText('Character look updated');
  await page.reload();
  await visitPhone(page);
  await page.click('#workflowLink');
  await expect(page.locator('.adapterNode')).toHaveCount(4);
  await expect(page.locator('#previewNode, #compare, #useLook')).toHaveCount(0);
  await expect(page.locator('#render')).toBeEnabled();
  await fits(page, '#appearance');
  await page.getByRole('button', { name: 'Remove Background node' }).click();
  await expect(page.locator('.adapterNode')).toHaveCount(3);
  await expect(page.locator('#background')).toHaveValue('');
  await expect(page.locator('#render')).toBeEnabled();
});

test('every styling node is available on a phone and sheet photos can drive one node', async ({
  studio: page,
}) => {
  await visitPhone(page);
  await page.click('#workflowLink');
  for (const kind of adapterKinds) {
    await addNode(page, kind);
    await page
      .locator('#adapter-' + kind + ' .choices button')
      .first()
      .click();
  }
  await expect(page.locator('.adapterNode')).toHaveCount(7);
  await expect(page.locator('#render')).toBeEnabled();
  await page.click('#adapter-lighting .adapterModes button:last-child');
  await page.click('#adapter-lighting .sheetPicker');
  await expect(page.locator('#sheet')).toBeVisible();
  await page.click('[data-set="0"]');
  await expect(page.locator('#useRef')).toContainText('Use for Lighting');
  await page.click('#useRef');
  await expect(page.locator('#adapter-lighting img')).toBeVisible();
  await expect(page.locator('#baseCaption')).toContainText('Original');
  await expect(page.locator('#guideThumb')).toHaveCount(0);
  await page.click('#adapter-lighting .adapterModes button:first-child');
  await expect(page.locator('#adapter-lighting img')).toHaveCount(0);
  const post = page.waitForRequest((r) => r.url().endsWith('/api/jobs') && r.method() === 'POST');
  await page.click('#render');
  const data = (await post).postDataJSON();
  expect(data).not.toHaveProperty('guide');
  expect(data).not.toHaveProperty('guides');
  expect(data).not.toHaveProperty('extraPasses');
  for (const text of [
    'Linen shirt',
    'Loose waves',
    'Quiet café',
    'Pearl studs',
    'Barely there',
    'Spring rain',
    'Golden hour',
  ])
    expect(data.change).toContain(text);
  await expect(page.locator('#useLook')).toBeVisible();
  await fits(page, '#appearance');
});

// Playwright's click would scroll an obscured control into view and hide a layout regression.
async function expectReachable(page: Page, selector: string) {
  await expect
    .poll(() =>
      page.locator(selector).evaluate((button) => {
        const box = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      })
    )
    .toBe(true);
}

async function addTwoGuides(page: Page) {
  await page.click('#workflowLink');
  await addNode(page, 'hairstyle');
  await page.fill('#prompt-hairstyle', 'A soft fringe');
  await page.click('#adapter-hairstyle .adapterModes button:last-child');
  await page.setInputFiles('#file-hairstyle', upload);
  await expect(page.locator('#adapter-hairstyle img')).toBeVisible();
  await addNode(page, 'clothing');
  await page.fill('#prompt-clothing', 'White cuffs');
  await page.click('#adapter-clothing .adapterModes button:last-child');
  await page.setInputFiles('#file-clothing', picture);
  await expect(page.locator('#adapter-clothing img')).toBeVisible();
  await page.fill('#background', 'White coffee bar');
}

for (const device of ['desktop', 'phone']) {
  test(
    device + ' copies the café prompt only after resolving the workflow, even offline',
    async ({ studio: page }) => {
      if (device === 'phone') await visitPhone(page);
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route('**/api/renderer?guide=1', async (route) => {
        await gate;
        await route.fulfill({ json: { state: 'offline', multiReference: true } });
      });
      try {
        await addTwoGuides(page);
        await expect(page.locator('#h3Help')).toContainText('Checking');
        await expect(page.locator('#render')).toBeDisabled();
        await expect(page.locator('#copyLook')).toBeDisabled();
      } finally {
        release();
      }
      await expect(page.locator('#h3Help')).toContainText('offline');
      await page.click('#copyLook');
      await expect(page.locator('#copyLook')).toHaveText('Copied');
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toContain('clothing from <Picture 3>');
      await page.unroute('**/api/renderer?guide=1');
      await page.click('#recheck');
      const posted = page.waitForRequest('**/api/jobs');
      await page.click('#render');
      expect(copied).toBe(portraitPrompt((await posted).postDataJSON().change));
      await expect(page.locator('#useLook')).toBeVisible();
    }
  );

  test(
    device + ' recovers the same café preview after download and decode failures',
    async ({ studio: page }) => {
      if (device === 'phone') await visitPhone(page);
      await addTwoGuides(page);
      let submissions = 0;
      const downloads: string[] = [];
      page.on('request', (request) => {
        if (request.method() === 'POST' && request.url().endsWith('/api/jobs')) submissions++;
      });
      await page.route(/\/api\/jobs\/ep-[^/]+$/, async (route) => {
        const response = await route.fetch();
        const status = await response.json();
        if (status.state === 'done' && status.preview) {
          downloads.push(route.request().url());
          if (downloads.length === 1) return route.abort('connectionreset');
          if (downloads.length === 2)
            return route.fulfill({ json: { ...status, preview: 'data:image/png;base64,YmFk' } });
        }
        await route.fulfill({ response });
      });
      await page.click('#render');
      for (let attempt = 1; attempt <= 2; attempt++) {
        await expect(page.locator('#editError')).toBeVisible();
        await expect(page.locator('#retryCompatible, #useLook, #render')).toHaveCount(0);
        await expect(page.locator('#retryPreview')).toBeEnabled();
        await expectReachable(page, '#retryPreview');
        expect(downloads).toHaveLength(attempt);
        await page.click('#retryPreview');
      }
      await expect(page.locator('#lookCanvas')).toBeVisible();
      await expect(page.locator('#editError, #retryPreview')).toHaveCount(0);
      expect(downloads).toHaveLength(3);
      expect(new Set(downloads).size).toBe(1);
      expect(submissions).toBe(1);
      await page.click('#copyLook');
      await expect(page.locator('#copyLook')).toHaveText('Copied');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('<Picture 3>');
      await page.click('#useLook');
      await expect(page.locator('#toast')).toHaveText('Character look updated');
      await page.reload();
      await page.click('#workflowLink');
      await expect(page.locator('#background')).toHaveValue('White coffee bar');
      await expect(page.locator('#retryPreview, #useLook')).toHaveCount(0);
      expect(submissions).toBe(1);
    }
  );

  test(
    device + ' keeps a completed preview usable when an import cannot be decoded',
    async ({ studio: page }) => {
      if (device === 'phone') await visitPhone(page);
      await addTwoGuides(page);
      await page.click('#render');
      await expect(page.locator('#lookCanvas')).toBeVisible();
      const snapshot = () =>
        page.locator('#lookCanvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
      const before = await snapshot();
      await page.setInputFiles('#lookFile', {
        name: 'corrupt.png',
        mimeType: 'image/png',
        buffer: Buffer.from('corrupt'),
      });
      await expect(page.locator('#editError')).toContainText('could not be read');
      await expect(page.locator('#useLook')).toBeEnabled();
      await expect(page.locator('#retryCompatible, #retryPreview, #render')).toHaveCount(0);
      expect((await snapshot()) === before).toBe(true);
      await page.click('#useLook');
      await expect(page.locator('#toast')).toHaveText('Character look updated');
    }
  );
}

test('the editor never guesses the workflow after a failed capability check', async ({
  studio: page,
}) => {
  await page.route('**/api/renderer?guide=1', (route) => route.abort());
  await addTwoGuides(page);
  await expect(page.locator('#recheck')).toBeVisible();
  await expect(page.locator('#copyLook')).toBeDisabled();
  await expect(page.locator('#render')).toBeDisabled();
  await page.unroute('**/api/renderer?guide=1');
  await page.click('#recheck');
  await expect(page.locator('#copyLook')).toBeEnabled();
  await expect(page.locator('#render')).toBeEnabled();
});

test('a new draft forgets the old job and a connection error never offers paired edits', async ({
  studio: page,
}) => {
  await addTwoGuides(page);
  let posts = 0;
  const id = 'ep-1700000000000-00223344';
  await page.route('**/api/jobs', (route) => {
    posts++;
    return posts === 1 ? route.fulfill({ json: { id } }) : route.abort();
  });
  await page.route('**/api/jobs/' + id + '/events', (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      body: 'data: {"state":"done","message":"Rendered"}\n\n',
    })
  );
  await page.route('**/api/jobs/' + id, (route) => route.abort());
  await page.click('#render');
  await expect(page.locator('#retryPreview')).toBeEnabled();
  await page.fill('#background', 'Different café');
  await expect(page.locator('#retryPreview, #editError')).toHaveCount(0);
  await page.click('#render');
  await expect(page.locator('#editError')).toBeVisible();
  await expect(page.locator('#retryCompatible, #retryPreview, #useLook')).toHaveCount(0);
  expect(posts).toBe(2);
});

test('manual node positions survive preview and draft resizing until Reset layout', async ({
  studio: page,
}) => {
  await page.click('#workflowLink');
  await page.fill('#background', 'White café');
  const head = page.locator('#identityNode .nodeHead');
  const position = () =>
    head.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const board = document.getElementById('board')!.getBoundingClientRect();
      return [Math.round(box.x - board.x), Math.round(box.y - board.y)];
    });
  await expect(head).toBeVisible();
  const original = await position();
  const pos = (await head.boundingBox())!;
  await page.mouse.move(pos.x + 22, pos.y + 16);
  await page.mouse.down();
  await page.mouse.move(pos.x + 60, pos.y + 30, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await position())[0]).toBeGreaterThan(original[0] + 25);
  const moved = await position();
  await page.click('#render');
  await expect(page.locator('#lookCanvas')).toBeVisible();
  await expect.poll(position).toEqual(moved);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.fill('#background', 'Another café');
  await expect(page.locator('#lookCanvas')).toHaveCount(0);
  await expect.poll(position).toEqual(moved);
  await page.click('#resetNodes');
  await expect.poll(position).toEqual(original);
});

test('a paired-only renderer keeps both guides, shows only the finished result and clears it on edit', async ({
  studio: page,
}) => {
  // A server that predates the capability flag must still receive the old edit request.
  await page.route('**/api/renderer?guide=1', (route) => route.fulfill({ json: { state: 'ready' } }));
  await visitPhone(page);
  await addTwoGuides(page);
  await expect(page.locator('#previewNode,#lookCanvas,#compare,#useLook')).toHaveCount(0);
  const request = page.waitForRequest((r) => r.url().endsWith('/api/jobs') && r.method() === 'POST');
  await page.click('#render');
  const data = (await request).postDataJSON();
  expect(data).not.toHaveProperty('guides');
  expect(data.guide).toMatch(/^data:image\/png/);
  expect(data.change).toContain('A soft fringe');
  expect(data.change).toContain('White coffee bar');
  expect(data.change).not.toContain('White cuffs');
  expect(data.extraPasses).toHaveLength(1);
  expect(data.extraPasses[0].change).toContain('White cuffs');
  expect(data.extraPasses[0].change).not.toMatch(/fringe|coffee bar/);
  expect(data.extraPasses[0].guide === data.guide).toBe(false);
  await expect(page.locator('#lookCanvas')).toBeVisible();
  await expectReachable(page, '#compare');
  await fits(page, '#appearance');
  await page.fill('#background', 'Different café');
  await expect(page.locator('#previewNode,#compare,#useLook')).toHaveCount(0);
  await expect(page.locator('#render')).toBeEnabled();
});

test('a native error offers an explicit compatibility retry without resubmitting automatically', async ({
  studio: page,
}) => {
  await page.setViewportSize({ width: 320, height: 650 });
  await addTwoGuides(page);
  const id = 'ep-1700000000000-00112233';
  const requests: string[] = [];
  await page.route('**/api/jobs', (route) => {
    const data = route.request().postDataJSON();
    requests.push(data.guides ? 'native' : data.extraPasses ? 'paired' : 'other');
    return requests.length === 1 ? route.fulfill({ json: { id } }) : route.continue();
  });
  await page.route('**/api/jobs/' + id + '/events', (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      body:
        'data: ' +
        JSON.stringify({
          state: 'error',
          message: 'Failed to render this portrait.',
          renderRejected: true,
        }) +
        '\n\n',
    })
  );
  await page.click('#render');
  await expect(page.locator('#retryCompatible')).toBeVisible();
  await expectReachable(page, '#retryCompatible');
  await expect(page.locator('#previewNode, #useLook')).toHaveCount(0);
  expect(requests).toEqual(['native']);
  await page.click('#retryCompatible');
  await expect(page.locator('#lookCanvas')).toBeVisible();
  await expectReachable(page, '#compare');
  expect(requests).toEqual(['native', 'paired']);
  await expect(page.locator('#retryCompatible')).toHaveCount(0);
  await expect(page.locator('#appearance')).not.toContainText(/comfyui|\bpass(es)?\b/i);
  await page.click('#copyLook');
  await expect(page.locator('#copyLook')).toHaveText('Copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('previous result');
  expect(copied).not.toMatch(/<Picture 3>|\bpass(es)?\b/i);
});

test('the same phone draft renders once with identical inputs after apply and reload', async ({
  studio: page,
}) => {
  await visitPhone(page);
  await addTwoGuides(page);
  const render = async () => {
    await expect(page.locator('#previewNode, #compare')).toHaveCount(0);
    const req = page.waitForRequest((r) => r.url().endsWith('/api/jobs') && r.method() === 'POST');
    await page.click('#render');
    const payload = (await req).postData();
    await expect(page.locator('#lookCanvas')).toBeVisible();
    return payload;
  };
  const first = await render();
  expect(JSON.parse(first!).guides).toHaveLength(2);
  await page.click('#useLook');
  await expect(page.locator('#toast')).toContainText('Character look updated');
  await page.reload();
  await page.click('#workflowLink');
  const second = await render();
  expect(first === second).toBe(true);
  await fits(page, '#appearance');
});
