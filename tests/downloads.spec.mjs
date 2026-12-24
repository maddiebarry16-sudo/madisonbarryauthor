// Free downloads on book pages and in series sections. Data-driven: expectations come from the content files.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const labels = JSON.parse(fs.readFileSync('src/data/book-page.json', 'utf8'));
const refId = (p) => String(p).split('/').pop().replace(/\.(md|json)$/, '');
const dir = 'src/content/downloads';
const downloads = (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ id: refId(f), ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
const books = fs
  .readdirSync('src/content/books')
  .filter((f) => f.endsWith('.md'))
  .map((f) => ({ slug: refId(f), ...parseYaml(fs.readFileSync(path.join('src/content/books', f), 'utf8').split(/^---\s*$/m)[1]) }))
  .filter((b) => !b.hidden);
const shownOn = (b) => downloads.filter((d) => !d.hidden && (d.books ?? []).map(refId).includes(b.slug));
const { series } = JSON.parse(fs.readFileSync('src/data/series.json', 'utf8'));
const inSeries = (name) => downloads.filter((d) => !d.hidden && (d.series ?? []).includes(name));

test('each book page lists exactly its own free downloads', async ({ page }) => {
  for (const b of books) {
    await page.goto(`/books/${b.slug}/`);
    const ids = await page.locator('[data-download]').evaluateAll((els) => els.map((e) => e.dataset.download));
    expect(ids.sort(), b.slug).toEqual(shownOn(b).map((d) => d.id).sort());
    const full = shownOn(b).filter((d) => d.fullBook);
    await expect(page.locator('[data-downloads]'), b.slug).toHaveCount(ids.length > full.length ? 1 : 0);
    // A whole book that's free takes the place of missing buy links.
    await expect(page.locator('[data-full-book] [data-download]'), b.slug).toHaveCount(full.length);
    await expect(page.locator('[data-buy]'), b.slug).toHaveCount(full.length && !(b.retailers ?? []).some((r) => r.url) ? 0 : 1);
  }
});

test('whole books come first on the Freebies page and link to their own page', async ({ page }) => {
  const full = downloads.filter((d) => d.fullBook && !d.hidden);
  test.skip(!full.length, 'no whole books to download');
  await page.goto('/freebies/');
  const first = page.locator('[data-freebie-group]').first();
  await expect(first.locator('[data-download]')).toHaveCount(full.length);
  for (const d of full) {
    const hrefs = d.books.map((b) => `/books/${refId(b)}/`);
    expect(hrefs).toContain(await first.locator(`[data-download="${d.id}"] [data-about-book]`).getAttribute('href'));
  }
});

test('each series section lists exactly its own free downloads', async ({ page }) => {
  await page.goto('/books/');
  for (const s of series) {
    const section = page.locator('[data-section]').filter({ has: page.getByRole('heading', { level: 2, name: s.name, exact: true }) });
    if (!(await section.count())) continue; // a series with no visible books has no section
    const ids = await section.locator('[data-download]').evaluateAll((els) => els.map((e) => e.dataset.download));
    expect(ids.sort(), s.name).toEqual(inSeries(s.name).map((d) => d.id).sort());
    await expect(section.locator('[data-downloads]')).toHaveCount(ids.length ? 1 : 0);
  }
});

const places = [
  ...books.map((b) => ({ name: b.slug, url: `/books/${b.slug}/`, items: shownOn(b) })),
  ...series
    .filter((s) => books.some((b) => b.series === s.name))
    .map((s) => ({ name: s.name, url: '/books/', items: inSeries(s.name) })),
  { name: 'Freebies page', url: '/freebies/', items: downloads.filter((d) => !d.hidden) },
].filter((p) => p.items.length);

for (const { name, url, items } of places) {
  test(`free downloads work: ${name}`, async ({ page }) => {
    await page.goto(url);
    for (const d of items) {
      const card = page.locator(`[data-download="${d.id}"]`);
      await expect(card.getByRole('heading')).toHaveText(d.title);
      if (d.description) await expect(card).toContainText(d.description);
      const button = card.locator('[data-download-button]');
      await expect(button).toHaveText(labels.downloadButton);
      const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
      const original = fs.readFileSync(path.join('public', decodeURIComponent(d.file)));
      expect(original.equals(fs.readFileSync(await download.path())), 'the downloaded file matches the original').toBe(true);
    }
  });
}
