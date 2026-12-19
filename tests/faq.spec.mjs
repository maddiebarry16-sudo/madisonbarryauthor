// "Ask Madison" on the About page. Everything is read from src/data/faq.json.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const readJson = (f) => JSON.parse(fs.readFileSync(`src/data/${f}`, 'utf8'));
const faq = readJson('faq.json');
const general = readJson('general.json');
const questions = faq.groups.flatMap((g) => g.questions);
/** The words a reader sees, without the * and [ ]( ) marks. */
const plain = (s) => s.replace(/\[([^\]]+)\](\([^)]*\))?/g, '$1').replace(/\*/g, '');

test.skip(!questions.length, 'no questions');

test('every question is listed in order, closed, with its answer', async ({ page }) => {
  await page.goto('/about/');
  const rows = page.locator('[data-faq] details');
  await expect(rows.locator('summary')).toHaveText(questions.map((q) => plain(q.question)));
  await expect(rows.locator('[data-answer]')).toHaveText(questions.map((q) => plain(q.answer)));
  expect(await rows.evaluateAll((els) => els.map((e) => e.id))).toEqual(questions.map((q) => q.anchor));
  await expect(page.locator('[data-faq] details[open]')).toHaveCount(0);
  await rows.first().locator('summary').click();
  await expect(rows.first().locator('[data-answer]')).toBeVisible();
});

test('"Open all" opens and closes every answer', async ({ page }) => {
  test.skip(!faq.openAllLabel || !faq.closeAllLabel, 'button is switched off');
  await page.goto('/about/');
  const button = page.locator('[data-faq-toggle]');
  const open = page.locator('[data-faq] details[open]');
  await expect(button).toHaveText(faq.openAllLabel);
  await button.click();
  await expect(open).toHaveCount(questions.length);
  await expect(button).toHaveText(faq.closeAllLabel);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0);

  await button.click();
  await expect(open).toHaveCount(0);
  await expect(button).toHaveText(faq.openAllLabel);
});

test('a link to one question opens just that answer', async ({ page }) => {
  const q = questions[Math.floor(questions.length / 2)];
  await page.goto(`/about/#${q.anchor}`);
  await expect(page.locator('[data-faq] details[open]')).toHaveCount(1);
  await expect(page.locator(`[id="${q.anchor}"] [data-answer]`)).toBeVisible();
  await expect(page.locator(`[id="${q.anchor}"] summary`)).toBeInViewport();
});

test('photos under an answer load when it is opened', async ({ page }) => {
  await page.goto('/about/');
  for (const q of questions) {
    const photos = (q.photos ?? []).filter((p) => p.image);
    const row = page.locator(`[id="${q.anchor}"]`);
    const images = row.locator('img');
    await expect(images).toHaveCount(photos.length);
    if (!photos.length) continue;
    await row.locator('summary').click();
    for (const [i, p] of photos.entries()) {
      await images.nth(i).scrollIntoViewIfNeeded();
      await expect(images.nth(i)).toHaveAttribute('src', p.image);
      await expect.poll(() => images.nth(i).evaluate((el) => el.naturalWidth)).toBeGreaterThan(0);
      if (p.caption) await expect(row.getByText(p.caption, { exact: true })).toBeVisible();
    }
  }
});

test('the links at the top of the About page and in the footer reach the FAQ', async ({ page }) => {
  if (faq.jumpLinkLabel) {
    await page.goto('/about/');
    await page.locator('[data-faq-jump]').click();
    await expect(page.locator('[data-faq-toggle]')).toBeInViewport();
  }
  for (const l of general.footerLinks) {
    await page.goto('/');
    await page.locator('footer').getByRole('link', { name: l.label, exact: true }).click();
    await expect(page).toHaveURL(l.url);
  }
});

test('search engines get the same questions and answers', async ({ page }) => {
  await page.goto('/about/');
  const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(data['@type']).toBe('FAQPage');
  expect(data.mainEntity.map((q) => q.name)).toEqual(questions.map((q) => plain(q.question)));
  const answers = await page.evaluate(
    (list) => list.map((html) => new DOMParser().parseFromString(html, 'text/html').body.textContent),
    data.mainEntity.map((q) => q.acceptedAnswer.text),
  );
  expect(answers).toEqual(questions.map((q) => plain(q.answer)));
  expect(JSON.stringify(data), 'links are full addresses').not.toContain('href=\\"/');
});
