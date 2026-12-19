// Free downloads on book pages. Data-driven: expectations come from the content files.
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

test('each book page lists exactly its own free downloads', async ({ page }) => {
  for (const b of books) {
    await page.goto(`/books/${b.slug}/`);
    const ids = await page.locator('[data-download]').evaluateAll((els) => els.map((e) => e.dataset.download));
    expect(ids.sort(), b.slug).toEqual(shownOn(b).map((d) => d.id).sort());
    await expect(page.locator('[data-downloads]')).toHaveCount(ids.length ? 1 : 0);
  }
});

for (const b of books.filter((b) => shownOn(b).length)) {
  test(`free downloads work: ${b.slug}`, async ({ page }) => {
    await page.goto(`/books/${b.slug}/`);
    for (const d of shownOn(b)) {
      const card = page.locator(`[data-download="${d.id}"]`);
      await expect(card.getByRole('heading')).toHaveText(d.title);
      if (d.description) await expect(card).toContainText(d.description);
      const button = card.getByRole('link');
      await expect(button).toHaveText(labels.downloadButton);
      const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
      const original = fs.readFileSync(path.join('public', decodeURIComponent(d.file)));
      expect(original.equals(fs.readFileSync(await download.path())), 'the downloaded file matches the original').toBe(true);
    }
  });
}
