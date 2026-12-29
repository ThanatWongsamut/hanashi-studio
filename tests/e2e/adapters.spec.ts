import { expect, type Page } from '@playwright/test';
import { adapterKinds, type AdapterKind } from '@hanashi/contracts';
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
  await expect(page.locator('#passPlan')).toContainText('2 render passes');
  await expect(page.locator('.react-flow__edge')).toHaveCount(6);
  await alignInputs(page);
  await page.locator('#accessoriesOut').press('Enter');
  await expect(page.locator('.react-flow__edge')).toHaveCount(5);
  await page.click('#copyLook');
  await expect(page.locator('#copyLook')).toHaveText('Copied');
  const copy = await page.evaluate(() => navigator.clipboard.readText());
  expect(copy).toContain('Pass 2 of 2');
  expect(copy).not.toMatch(/hidden text|Tiny gold|base64/);
  await page.dragAndDrop('#accessoriesOut', '#accessoriesIn', { timeout: 5000 });
  await expect(page.locator('.react-flow__edge')).toHaveCount(6);
  await page.click('#adapter-background .toggleAdapter');
  await expect(page.locator('#passPlan')).toContainText('1 render pass');
  await page.click('#adapter-background .toggleAdapter');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.click('#performance summary');
  await alignInputs(page);
  await page.click('#performance summary');
  await fits(page, '#appearance');
  const posted = page.waitForRequest((r) => r.url().endsWith('/api/jobs') && r.method() === 'POST');
  await page.click('#render');
  const data = (await posted).postDataJSON();
  expect(data.guide).toMatch(/^data:image\/png/);
  for (const item of ['jacket', 'Low bun', 'Tiny gold hoops', 'clothing'])
    expect(data.change).toContain(item);
  expect(data.change).not.toContain('hidden text');
  expect(data.extraPasses).toHaveLength(1);
  expect(data.extraPasses[0].change).toContain('background');
  expect(data.extraPasses[0].change).not.toMatch(/hidden text|jacket|Low bun|gold hoops/);
  expect(data.extraPasses[0].guide === data.guide).toBe(false);
  await page.click('#useLook');
  await expect(page.locator('#toast')).toHaveText('Character look updated');
  await page.reload();
  await visitPhone(page);
  await page.click('#workflowLink');
  await expect(page.locator('.adapterNode')).toHaveCount(4);
  await expect(page.locator('#passPlan')).toContainText('Clothing → Background');
  await fits(page, '#appearance');
  await page.getByRole('button', { name: 'Remove Background node' }).click();
  await expect(page.locator('.adapterNode')).toHaveCount(3);
  await expect(page.locator('#background')).toHaveValue('');
  await expect(page.locator('#passPlan')).toContainText('1 render pass');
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
  await expect(page.locator('#passPlan')).toContainText('1 render pass');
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
