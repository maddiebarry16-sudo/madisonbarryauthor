// Data-driven smoke tests: everything is read from the content files,
// so edits made in Pages CMS never cause false failures.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const readJson = (f) => JSON.parse(fs.readFileSync(path.join('src/data', f), 'utf8'));
const general = readJson('general.json');
const series = readJson('series.json').series;

const booksDir = 'src/content/books';
const books = fs
  .readdirSync(booksDir)
  .filter((f) => f.endsWith('.md'))
  .map((f) => {
    const fm = parseYaml(fs.readFileSync(path.join(booksDir, f), 'utf8').split(/^---\s*$/m)[1]) ?? {};
    return { slug: f.replace(/\.md$/, ''), ...fm };
  })
  .filter((b) => !b.hidden);

const featured = books
  .filter((b) => b.featured)
  .sort((a, b) => new Date(b.releaseDate || 0) - new Date(a.releaseDate || 0))[0];

const pages = ['/', '/books/', '/about/', '/start-here/', '/freebies/', ...books.map((b) => `/books/${b.slug}/`)];

/** Collects console errors, page errors and failed same-site requests. */
function watch(page) {
  const problems = [];
  page.on('console', (m) => m.type() === 'error' && !m.location().url.includes('gc.zgo.at') && problems.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('response', (r) => {
    if (r.url().startsWith('http://127.0.0.1') && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
  });
  page.on('requestfailed', (r) => {
    if (r.url().startsWith('http://127.0.0.1')) problems.push(`failed: ${r.url()}`);
  });
  return problems;
}

for (const url of pages) {
  test(`page loads cleanly: ${url}`, async ({ page }) => {
    const problems = watch(page);
    await page.goto(url);

    // Load every lazy image, then check each one actually decoded.
    await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager')));
    await page.waitForLoadState('networkidle');
    const broken = await page.evaluate(() =>
      [...document.images].filter((i) => i.getBoundingClientRect().width > 0 && (!i.complete || i.naturalWidth === 0)).map((i) => i.src),
    );
    expect(broken, 'images that failed to load').toEqual([]);

    // Compiled CSS is applied (dark background).
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect(bg).toBe('rgb(12, 10, 11)');

    // No sideways scrolling.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0);

    const blank = await page.evaluate(() => [...document.querySelectorAll('.btn')].filter((b) => b.getClientRects().length && !b.innerText.trim()).length);
    expect(blank, 'buttons with no text').toBe(0);

    if (general.adultNotice) await expect(page.getByTestId('adult-notice')).toHaveText(general.adultNotice);

    expect(problems).toEqual([]);
  });
}

test('home page spotlights the featured book', async ({ page }) => {
  test.skip(!featured, 'no featured book');
  await page.goto('/');
  await expect(page.getByTestId('hero').getByRole('heading', { level: 1 })).toHaveText(featured.title);
});

test('every series with books appears on the Books page, and the filter works', async ({ page }) => {
  await page.goto('/books/');
  // A series gets its own section once it has 2+ books (box sets don't count).
  const count = (s) => books.filter((b) => b.series === s.name && !b.boxSet).length;
  const withBooks = series.filter((s) => count(s) >= 2);
  for (const s of withBooks) await expect(page.getByRole('heading', { level: 2, name: s.name })).toBeVisible();
  for (const s of series.filter((s) => count(s) === 1)) {
    await expect(page.getByRole('heading', { level: 2, name: s.name })).toHaveCount(0);
  }

  test.skip(withBooks.length < 2, 'filter needs two series');
  const [first, second] = withBooks;
  const button = page.locator('[data-panel-toggle]');
  if (await button.isVisible()) await button.click(); // phones
  await page.locator('[data-group="series"] summary').click();
  await page.getByRole('checkbox', { name: first.name, exact: true }).check();
  await expect(page.getByRole('heading', { level: 2, name: first.name })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: second.name })).toBeHidden();
  await page.locator('[data-clear]').click();
  await expect(page.getByRole('heading', { level: 2, name: second.name })).toBeVisible();
});

test('book cards link to every visible book', async ({ page }) => {
  await page.goto('/books/');
  await expect(page.locator('[data-view="series"] [data-book-card]')).toHaveCount(books.length);
});

test('box sets list their books, and those books point back to the box set', async ({ page }) => {
  const boxSets = books.filter((b) => b.boxSet && (b.includes ?? []).length);
  test.skip(!boxSets.length, 'no box sets');
  const set = boxSets[0];
  const ids = set.includes.map((p) => String(p).split('/').pop().replace(/\.md$/, ''));
  const included = books.filter((b) => ids.includes(b.slug));

  await page.goto(`/books/${set.slug}/`);
  for (const b of included) await expect(page.locator(`a[href="/books/${b.slug}/"]`).first()).toBeVisible();

  await page.goto(`/books/${included[0].slug}/`);
  await expect(page.locator('[data-also-in]').locator(`a[href="/books/${set.slug}/"]`)).toBeVisible();
});

test('"Banned by Amazon" books show the badge on their card and page', async ({ page }) => {
  const banned = books.filter((b) => b.bannedByAmazon);
  test.skip(!banned.length, 'no banned books');
  await page.goto('/books/');
  const card = page.locator(`[data-view="series"] [data-book-card][href="/books/${banned[0].slug}/"]`);
  await expect(card.locator('[data-banned-badge]')).toBeVisible();
  await page.goto(`/books/${banned[0].slug}/`);
  await expect(page.locator('[data-banned-badge]').first()).toBeVisible();
});

test('extra badge and review request show on books that use them', async ({ page }) => {
  const withBadge = books.find((b) => b.lengthBadge);
  if (withBadge) {
    await page.goto(`/books/${withBadge.slug}/`);
    await expect(page.locator('[data-length-badge]')).toHaveText(String(withBadge.lengthBadge));
  }
  const amazon = (b) => (b.retailers ?? []).find((r) => /amazon/i.test(r.store ?? '') || /amazon\./i.test(r.url ?? ''));
  const withReview = books.find((b) => b.showReviewPrompt && amazon(b));
  if (withReview) {
    await page.goto(`/books/${withReview.slug}/`);
    await expect(page.locator('[data-review-prompt] a')).toHaveAttribute('href', amazon(withReview).url);
  }
  const without = books.find((b) => !b.showReviewPrompt);
  if (without) {
    await page.goto(`/books/${without.slug}/`);
    await expect(page.locator('[data-review-prompt]')).toHaveCount(0);
  }
});

test('phone menu opens and shows every menu link', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'phone only');
  await page.goto('/');
  const menu = page.locator('[data-menu]');
  await expect(menu).toBeHidden();
  await page.locator('[data-menu-toggle]').click();
  await expect(menu).toBeVisible();
  for (const item of general.nav) await expect(menu.getByRole('link', { name: item.label })).toBeVisible();
});

test('back to top button works', async ({ page }) => {
  await page.goto('/books/');
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  const btn = page.locator('[data-back-to-top]');
  await expect(btn).not.toHaveClass(/opacity-0/);
  await btn.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
});

test('unknown pages show the custom 404 page', async ({ page }) => {
  const res = await page.goto('/this-page-does-not-exist/');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(general.notFoundHeading);
});

test('books outside a series are split into novels and short stories by word count', async ({ page }) => {
  const { novelMinWords } = readJson('lengths.json');
  const text = readJson('books-page.json');
  const own = series.filter((s) => books.filter((b) => b.series === s.name && !b.boxSet).length >= 2).map((s) => s.name);
  const others = books.filter((b) => !own.includes(b.series));
  const isShort = (b) => b.wordCount && b.wordCount < novelMinWords;
  await page.goto('/books/');
  for (const [id, heading, list] of [
    ['standalones', text.standalonesHeading, others.filter((b) => !isShort(b))],
    ['short-stories', text.shortStoriesHeading, others.filter(isShort)],
  ]) {
    const section = page.locator(`[data-section="${id}"]`);
    await expect(section).toHaveCount(list.length ? 1 : 0);
    if (!list.length) continue;
    await expect(section.getByRole('heading', { level: 2 })).toHaveText(heading);
    const shown = await section.locator('[data-item]').evaluateAll((els) => els.map((e) => e.dataset.item));
    expect(shown.sort()).toEqual(list.map((b) => b.slug).sort());
  }
});
