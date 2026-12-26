// The Freebies page, reader gifts, and the private answer check (worker/index.js). Data-driven; the answers used here are made up.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import worker, { isRight } from '../worker/index.js';

const refId = (p) => String(p).split('/').pop().replace(/\.(md|json)$/, '');
const readDir = (dir) =>
  (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ id: refId(f), ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }))
    .filter((x) => !x.hidden);
const texts = JSON.parse(fs.readFileSync('src/data/freebies.json', 'utf8'));
const downloads = readDir('src/content/downloads');
const gifts = readDir('src/content/gifts');
const books = fs
  .readdirSync('src/content/books')
  .filter((f) => f.endsWith('.md'))
  .map((f) => ({ slug: refId(f), ...parseYaml(fs.readFileSync(path.join('src/content/books', f), 'utf8').split(/^---\s*$/m)[1]) }))
  .filter((b) => !b.hidden);
const ids = (page, name) => page.locator(`[data-${name}]`).evaluateAll((els, n) => els.map((e) => e.dataset[n]), name);

test('the Freebies page lists every download and every gift, once', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/freebies/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(texts.heading);
  expect((await ids(page, 'download')).sort()).toEqual(downloads.map((d) => d.id).sort());
  expect((await ids(page, 'gift')).sort()).toEqual(gifts.map((g) => g.id).sort());
  for (const g of gifts) await expect(page.locator(`[data-gift="${g.id}"]`).getByLabel(g.question)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('each book page offers exactly its own gifts', async ({ page }) => {
  for (const b of books) {
    await page.goto(`/books/${b.slug}/`);
    expect((await ids(page, 'gift')).sort(), b.slug).toEqual(gifts.filter((g) => (g.books ?? []).map(refId).includes(b.slug)).map((g) => g.id).sort());
  }
});

test('a wrong answer can be retried, and a right one shows the download', async ({ page }) => {
  test.skip(!gifts.length, 'no gifts');
  const g = gifts[0];
  await page.route('**/api/gift', async (route) => {
    const { gift, answer } = route.request().postDataJSON();
    expect(gift).toBe(g.folder);
    if (answer === 'broken') return route.abort();
    if (answer === 'early') return route.fulfill({ json: { status: 'not-ready' } });
    return route.fulfill({ json: answer === 'right' ? { status: 'open', files: [{ name: 'Gift.pdf', size: 2048, url: '/api/gift?file=Gift.pdf' }] } : { status: 'wrong' } });
  });
  await page.goto('/freebies/');
  const card = page.locator(`[data-gift="${g.id}"]`);
  const status = card.getByRole('status');
  const box = card.getByLabel(g.question);
  for (const [answer, text] of [['nope', texts.wrongText], ['broken', texts.errorText], ['early', texts.notReadyText]]) {
    await box.fill(answer);
    await box.press('Enter');
    await expect(status).toHaveText(text);
    await expect(card.getByRole('button')).toHaveText(texts.unlockButton);
  }
  if (g.hint) await expect(card.locator('[data-hint]')).toBeVisible();
  await box.fill('right');
  await card.getByRole('button').click();
  await expect(status).toHaveText(texts.unlockedText);
  await expect(box).toBeHidden();
  await expect(card.locator('[data-files] a')).toHaveAttribute('href', '/api/gift?file=Gift.pdf');
  await expect(card.locator('[data-files] a')).toHaveAttribute('data-goatcounter-click', 'download-gift');
});

test('answers are forgiving about how they are typed', () => {
  for (const a of ['robin', ' ROBIN! ', 'Chef Robin', 'robin, I think', 'Robín']) expect(isRight(a, 'Robin'), a).toBe(true);
  for (const a of ['robinson', 'rob in', '', '   ', '!!!']) expect(isRight(a, 'robin'), a).toBe(false);
  expect(isRight('the big apple', 'new york, big apple')).toBe(true);
  expect(isRight('new', 'new york, big apple')).toBe(false);
  expect(isRight('', ' , ')).toBe(false);
});

test('gift files only open with the right answer', async () => {
  const store = { 'a-gift/robin/Map.pdf': 'the map', 'a-gift/loose.pdf': 'no answer folder', 'other/wren/Secret.pdf': 'secret' };
  const env = {
    GIFTS: {
      list: async ({ prefix }) => ({ objects: Object.keys(store).filter((k) => k.startsWith(prefix)).map((key) => ({ key, size: store[key].length })) }),
      get: async (key) => ({ body: store[key], size: store[key].length, httpMetadata: { contentType: 'application/pdf' } }),
    },
  };
  const url = 'https://site.test/api/gift';
  const ask = async (gift, answer, e = env) => (await worker.fetch(new Request(url, { method: 'POST', body: JSON.stringify({ gift, answer }) }), e)).json();

  expect(await ask('a-gift', 'wren')).toEqual({ status: 'wrong' });
  expect(await ask('a-gift', '')).toEqual({ status: 'wrong' });
  expect(await ask('missing', 'robin')).toEqual({ status: 'not-ready' });
  expect(await ask('', 'robin')).toEqual({ status: 'not-ready' });
  expect(await ask('a-gift', 'robin', {})).toEqual({ status: 'not-ready' });
  const opened = await ask('a-gift', 'Robin');
  expect(opened.files.map((f) => f.name)).toEqual(['Map.pdf']);

  const good = await worker.fetch(new Request(new URL(opened.files[0].url, url)), env);
  expect(await good.text()).toBe('the map');
  expect(good.headers.get('Content-Disposition')).toContain('attachment');
  for (const q of ['gift=a-gift&answer=wren&file=Map.pdf', 'gift=a-gift&answer=robin&file=Secret.pdf', 'gift=a-gift&answer=robin&file=loose.pdf', 'gift=a-gift&file=Map.pdf']) {
    expect((await worker.fetch(new Request(`${url}?${q}`), env)).status, q).toBe(404);
  }
});
