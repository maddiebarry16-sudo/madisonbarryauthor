// Tests for tags, lengths, the Books page filters and the Start Here game.
// Data-driven: expectations are worked out from the content files, separately from the site's own code.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { suggest } from '../src/lib/match.ts';

const readJson = (f) => JSON.parse(fs.readFileSync(path.join('src/data', f), 'utf8'));
const lengths = readJson('lengths.json');
const labels = readJson('book-page.json');
const booksDir = 'src/content/books';
const books = fs
  .readdirSync(booksDir)
  .filter((f) => f.endsWith('.md'))
  .map((f) => ({ slug: f.replace(/\.md$/, ''), ...parseYaml(fs.readFileSync(path.join(booksDir, f), 'utf8').split(/^---\s*$/m)[1]) }))
  .filter((b) => !b.hidden);

const refId = (p) => String(p).split('/').pop().replace(/\.(md|json)$/, '');
const tagLabel = (list, id) => JSON.parse(fs.readFileSync(`src/content/tags/${list}/${id}.json`, 'utf8')).label;
const tagsOf = (b, field) => {
  const sources = b.boxSet ? [b, ...books.filter((x) => (b.includes ?? []).map(refId).includes(x.slug))] : [b];
  return [...new Set(sources.flatMap((x) => (x[field] ?? []).map(refId)))];
};
const tokensOf = (b) => [
  ...tagsOf(b, 'contentWarnings').map((t) => `w.${t}`),
  ...tagsOf(b, 'contentNotes').map((t) => `n.${t}`),
  ...tagsOf(b, 'settings').map((t) => `s.${t}`),
];
const lengthOf = (b) => [...lengths.labels].sort((x, y) => y.minWords - x.minWords).find((l) => b.wordCount >= l.minWords);
const slugs = (list) => list.map((b) => b.slug).sort();
const bySlug = (id) => books.find((b) => b.slug === id);

/** On phones the filters sit behind a button. */
async function openFilters(page) {
  const button = page.locator('[data-panel-toggle]');
  if (await button.isVisible()) await button.click();
}
const shown = (page) =>
  page.locator('[data-item]').evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => e.dataset.item));

test('book pages show length and settings, and warnings only after a tap', async ({ page }) => {
  const samples = [books.find((b) => b.wordCount && b.contentWarnings?.length), books.find((b) => b.boxSet && b.wordCount)].filter(Boolean);
  test.skip(!samples.length, 'no tagged books');
  for (const b of samples) {
    await page.goto(`/books/${b.slug}/`);
    const box = page.locator('[data-before-you-read]');
    await expect(box.locator('[data-length-line]')).toHaveText(
      labels.lengthText
        .replace('{words}', b.wordCount.toLocaleString('en-US'))
        .replace('{pages}', Math.round(b.wordCount / lengths.wordsPerPage).toLocaleString('en-US'))
        .replace('{label}', lengthOf(b).label),
    );
    const list = box.locator('[data-tag-list="warnings"]');
    await expect(list).toBeHidden();
    await box.locator('summary').click();
    await expect(list).toBeVisible();
    for (const [name, field, dir] of [
      ['warnings', 'contentWarnings', 'content-warnings'],
      ['notes', 'contentNotes', 'content-notes'],
      ['settings', 'settings', 'settings'],
    ]) {
      const got = (await box.locator(`[data-tag-list="${name}"] li`).allTextContents()).map((t) => t.trim()).sort();
      expect(got).toEqual(tagsOf(b, field).map((t) => tagLabel(dir, t)).sort());
    }
  }
});

test('Books page filters hide, require and combine correctly, and survive a reload', async ({ page }) => {
  const sample = books.find((b) => !b.boxSet && b.contentNotes?.length > 1);
  test.skip(!sample, 'no tagged books');
  // A warning some books have and the sample doesn't, so the sample stays visible.
  const hide = books.flatMap(tokensOf).find((t) => t.startsWith('w.') && !tokensOf(sample).includes(t));
  test.skip(!hide, 'no warning to hide by');
  const offered = (t) => JSON.parse(fs.readFileSync(`src/content/tags/content-notes/${t}.json`, 'utf8')).offerAsWant !== false;
  const want = tagsOf(sample, 'contentNotes').filter(offered).slice(0, 2);

  await page.goto('/books/');
  expect((await shown(page)).length).toBe(books.length);
  await openFilters(page);
  await page.locator('[data-group="hide"] summary').click();
  await page.locator(`input[name="hide"][value="${hide}"]`).check();
  expect((await shown(page)).sort()).toEqual(slugs(books.filter((b) => !tokensOf(b).includes(hide))));

  await page.locator('[data-group="want"] summary').click();
  for (const w of want) await page.locator(`input[name="want"][value="${w}"]`).check();
  const expected = slugs(books.filter((b) => !tokensOf(b).includes(hide) && want.every((w) => tokensOf(b).includes(`n.${w}`))));
  expect((await shown(page)).sort()).toEqual(expected);
  await expect(page.locator('[data-count]')).toContainText(String(expected.length));

  await page.reload();
  expect((await shown(page)).sort()).toEqual(expected);
  await page.locator('[data-clear]').click();
  expect((await shown(page)).length).toBe(books.length);
  expect(new URL(page.url()).search).toBe('');
});

test('every Books page filter option shows exactly the right books', async ({ page }) => {
  await page.goto('/books/');
  const options = await page.locator('[data-filters] input[type="checkbox"]').evaluateAll((els) => els.map((e) => ({ name: e.name, value: e.value })));
  expect(options.length).toBeGreaterThan(0);
  const has = {
    hide: (b, v) => !tokensOf(b).includes(v),
    want: (b, v) => tokensOf(b).includes(`n.${v}`),
    setting: (b, v) => tokensOf(b).includes(`s.${v}`),
    length: (b, v) => !!b.wordCount && lengthOf(b).id === v,
  };
  // Tick each option on its own, the way a reader would, and note which books are left.
  const results = await page.evaluate(() =>
    [...document.querySelectorAll('[data-filters] input[type="checkbox"]')].map((box) => {
      box.click();
      const left = [...document.querySelectorAll('[data-item]')].filter((e) => e.getClientRects().length).map((e) => e.dataset.item);
      box.click();
      return { name: box.name, value: box.value, left };
    }),
  );
  for (const r of results.filter((r) => has[r.name])) {
    expect(r.left.sort(), `${r.name}: ${r.value}`).toEqual(slugs(books.filter((b) => has[r.name](b, r.value))));
  }
  // Two lengths or two settings mean "either".
  for (const name of ['length', 'setting']) {
    const [x, y] = options.filter((o) => o.name === name).map((o) => o.value);
    if (!y) continue;
    await page.goto(`/books/?${name}=${x},${y}`);
    expect((await shown(page)).sort()).toEqual(slugs(books.filter((b) => has[name](b, x) || has[name](b, y))));
  }
});

test('tags are listed under their groups, A to Z, in the filters and the game', async ({ page }) => {
  const groups = readJson('tag-groups.json');
  const read = (dir) => fs.readdirSync(`src/content/tags/${dir}`).map((f) => ({ id: refId(f), ...JSON.parse(fs.readFileSync(`src/content/tags/${dir}/${f}`, 'utf8')) }));
  const ordered = (dir, order) =>
    [...order, groups.otherLabel].flatMap((g) => read(dir).filter((t) => (t.group || groups.otherLabel) === g).sort((a, b) => a.label.localeCompare(b.label)));
  const warnings = ordered('content-warnings', groups.contentWarnings);
  const notes = ordered('content-notes', groups.contentNotes);
  const values = (selector) =>
    page.locator(selector).evaluateAll((els) => els.map((e) => [e.value, e.closest('[data-chip-group]')?.dataset.chipGroup ?? '']));
  const want = (prefix, list) => list.map((t) => [prefix + t.id, t.group || groups.otherLabel]);
  const offered = notes.filter((t) => t.offerAsWant !== false);

  await page.goto('/books/');
  expect(await values('input[name="hide"]')).toEqual([...want('w.', warnings), ...want('n.', notes)]);
  expect(await values('input[name="want"]')).toEqual(want('', offered));
  await page.goto('/start-here/');
  expect(await values('[data-step="nos"] input')).toEqual([...want('w.', warnings), ...want('n.', notes)]);
  expect(await values('[data-step="notes"] input')).toEqual(want('n.', offered));
});

test('Kindle Unlimited filter works alone, with other filters, from a link, and clears', async ({ page }) => {
  const ku = books.filter((b) => b.kindleUnlimited);
  const label = readJson('books-page.json').kindleUnlimitedLabel;
  test.skip(!ku.length || !label, 'no Kindle Unlimited books or no tick box');
  const ids = (list) => list.map((b) => b.slug).sort();

  await page.goto('/books/');
  const box = page.getByLabel(label, { exact: true });
  await box.check();
  expect((await shown(page)).sort()).toEqual(ids(ku));

  // Survives a reload, and works in the plain grid too.
  await page.reload();
  await expect(box).toBeChecked();
  await page.locator('select[name="sort"]').selectOption('title');
  expect((await shown(page)).sort()).toEqual(ids(ku));

  // Combined with hiding a tag, from a shared link.
  const tag = tagsOf(ku[0], 'contentWarnings')[0];
  if (tag) {
    await page.goto(`/books/?ku=1&hide=w.${tag}`);
    expect((await shown(page)).sort()).toEqual(ids(ku.filter((b) => !tagsOf(b, 'contentWarnings').includes(tag))));
  }

  await page.locator('[data-clear]').click();
  await expect(box).not.toBeChecked();
  expect((await shown(page)).length).toBe(books.length);
});

test('Books page sorting works', async ({ page }) => {
  await page.goto('/books/?sort=shortest');
  const words = (await shown(page)).map((id) => bySlug(id).wordCount ?? Infinity);
  expect(words.length).toBe(books.length);
  expect(words).toEqual([...words].sort((a, b) => a - b));
  await page.locator('select[name="sort"]').selectOption('title');
  const titles = (await shown(page)).map((id) => bySlug(id).title);
  // "The Ritual" is filed under R.
  const filed = titles.map((t) => t.replace(/^(the|an?)\s+/i, ''));
  expect(filed).toEqual([...filed].sort((a, b) => a.localeCompare(b)));
});


// Lengths the game doesn't offer count as the next longer one.
const gameLabels = lengths.labels.filter((l) => l.inGame !== false).sort((a, b) => a.minWords - b.minWords);
const lengthOrder = gameLabels.map((l) => l.id);
const gameLength = (b) => (b.wordCount ? (gameLabels.find((l) => l.minWords >= lengthOf(b).minWords) ?? gameLabels.at(-1)).id : '');
const longest = lengthOrder.at(-1);

const none = { length: null, lengthOrder, darkHides: [], settings: [], notes: [], nos: [] };
const gameBooks = books.map((b) => ({
      id: b.slug,
      title: b.title,
      series: b.series && b.series !== 'Standalone' ? b.series : '',
      seriesName: b.series,
      order: b.seriesOrder,
      start: !!b.startHere,
      length: gameLength(b),
      includes: b.boxSet ? (b.includes ?? []).map(refId) : [],
      tags: tokensOf(b),
    }));

test('game rules: hard nos and darkness are absolute for every tag', () => {
  const all = [...new Set(gameBooks.flatMap((b) => b.tags))];
  const notes = all.filter((t) => t.startsWith('n.')).slice(0, 5);
  const darkness = readJson('start-here.json').darkness.options.map((o) => (o.hides ?? []).map((t) => `w.${refId(t)}`));
  for (const no of all.filter((t) => !t.startsWith('s.'))) {
    for (const darkHides of darkness) {
      const out = suggest(gameBooks, { ...none, nos: [no], darkHides, notes });
      const banned = [no, ...darkHides];
      for (const { book, note } of out) {
        expect(book.tags.filter((t) => banned.includes(t))).toEqual([]);
        // Never tell a reader to start with a book they've ruled out, unless the note says so.
        if (note) expect(note.start.tags.some((t) => banned.includes(t))).toBe(note.kind === 'startBlocked' || note.kind === 'startTooDark');
      }
      const survivors = gameBooks.filter((b) => !b.includes.length && !b.tags.some((t) => banned.includes(t)));
      expect(out.length).toBe(Math.min(3, survivors.length));
      expect(new Set(out.map((s) => s.book.id)).size).toBe(out.length);
    }
  }
});

test('game rules: length and setting are honoured however many notes are picked', () => {
  const notes = [...new Set(gameBooks.flatMap((b) => b.tags))].filter((t) => t.startsWith('n.'));
  const settings = [...new Set(gameBooks.flatMap((b) => b.tags))].filter((t) => t.startsWith('s.'));
  for (let i = 0; i + 5 <= notes.length; i++) {
    const picks = notes.slice(i, i + 5);
    for (const length of [null, ...lengthOrder]) {
      for (const setting of [null, ...settings]) {
        const ok = (b) => (!b.includes.length || length === longest) && (!length || b.length === length) && (!setting || b.tags.includes(setting));
        const out = suggest(gameBooks, { ...none, length, settings: setting ? [setting] : [], notes: picks });
        // Books that fit both come before any that don't.
        const fits = out.map((s) => ok(s.book));
        expect(fits).toEqual([...fits].sort((x, y) => y - x));
        expect(fits[0]).toBe(gameBooks.some(ok));
        expect(out.map((s) => s.fits)).toEqual(out.map((s) => ok(s.book)));
        // If none fits both, length still wins.
        if (length && gameBooks.some((b) => b.length === length)) expect(out[0].book.length).toBe(length);
      }
    }
  }
});

test('game rules: box sets only join in for the longest length', () => {
  const sets = gameBooks.filter((b) => b.includes.length && b.length === longest);
  test.skip(!sets.length, 'no long box sets');
  const isSet = (s) => s.book.includes.length > 0;
  for (const length of [null, ...lengthOrder.slice(0, -1)]) {
    for (let i = 0; i < 20; i++) expect(suggest(gameBooks, { ...none, length }, 99).some(isSet)).toBe(false);
  }
  const everything = suggest(gameBooks, { ...none, length: longest }, 99).map((s) => s.book.id);
  for (const set of sets) {
    expect(everything).toContain(set.id);
    // A hard no anywhere inside the set rules it out.
    const no = set.tags.find((t) => !t.startsWith('s.'));
    if (no) expect(suggest(gameBooks, { ...none, length: longest, nos: [no] }, 99).map((s) => s.book.id)).not.toContain(set.id);
  }
  // With nothing else to go on, every long box set gets its turn.
  const seen = new Set(Array.from({ length: 300 }, () => suggest(gameBooks, { ...none, length: longest }).map((s) => s.book.id)).flat());
  for (const set of sets) expect([...seen]).toContain(set.id);
  // Never a box set next to a book that's inside it.
  for (let i = 0; i < 50; i++) {
    const top = suggest(gameBooks, { ...none, length: longest }).map((s) => s.book);
    for (const x of top) for (const y of top) expect(x.includes).not.toContain(y.id);
  }
});

test('game rules: series start in the right place', () => {
  // A made-up series, so this stays true whatever the real books are.
  const make = (id, order, start, tags) => ({ id, title: id, series: 'x', seriesName: 'X', order, start, length: '', includes: [], tags });
  const series = [make('one', 1, true, ['n.a', 'w.bad']), make('two', 2, false, ['n.a', 'n.b', 'n.c']), make('three', 3, true, ['n.a'])];
  const pick = (a) => suggest(series, { ...none, ...a }, 1)[0];
  for (let i = 0; i < 20; i++) expect(pick({ notes: ['n.a'] })).toMatchObject({ book: { id: 'one' }, score: 3 });
  expect(pick({ notes: ['n.a'], nos: ['n.b', 'w.bad'] }).book.id).toBe('three');
  expect(suggest(series, none, 2)[1]).toMatchObject({ book: { id: 'three' }, note: { kind: 'recommendedStart', start: { id: 'one' } } });
  expect(pick({ notes: ['n.b'] })).toMatchObject({ book: { id: 'two' }, note: { kind: 'startWith', start: { id: 'one' } } });
  expect(pick({ notes: ['n.b'], nos: ['w.bad'] })).toMatchObject({ book: { id: 'two' }, note: { kind: 'startBlocked' } });
  expect(pick({ notes: ['n.b'], darkHides: ['w.bad'] })).toMatchObject({ book: { id: 'two' }, note: { kind: 'startTooDark' } });
  expect(suggest(series, { ...none, nos: ['n.a'] })).toEqual([]);
});

test('the Start Here game plays through, goes back, and handles no match', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/start-here/');
  await page.locator('[data-start]').click();
  const step = (id) => page.locator(`[data-step="${id}"]`);
  await step('length').locator('[data-choice]').first().click();
  await expect(step('dark')).toBeVisible();
  await page.locator('[data-back]').click();
  await expect(step('length').locator('[data-choice]').first()).toHaveAttribute('aria-pressed', 'true');
  await step('length').locator('[data-any]').click();
  await step('dark').locator('[data-choice]').last().click();
  await step('settings').locator('[data-any]').click();

  // Five picks at most.
  const notes = step('notes').locator('input');
  for (let i = 0; i < 5; i++) await notes.nth(i).check();
  await expect(notes.nth(5)).toBeDisabled();
  await step('notes').locator('[data-next]').click();
  await step('nos').locator('[data-any]').click();
  await expect(page.locator('[data-top] [data-result]')).toBeVisible();
  await expect(page.locator('[data-runners] [data-result]')).toHaveCount(2);
  await expect(page.locator('[data-top] [data-result] a').first()).toHaveAttribute('href', /^\/books\/.+/);

  // Ruling out everything gets the playful message, and a way back to the last question.
  await page.locator('[data-screen="result"] [data-again]').click();
  await step('length').locator('[data-any]').click();
  await step('dark').locator('[data-choice]').last().click();
  await step('settings').locator('[data-any]').click();
  await step('notes').locator('[data-any]').click();
  await page.evaluate(() => document.querySelectorAll('[data-step="nos"] input').forEach((i) => i.click()));
  await step('nos').locator('[data-next]').click();
  await expect(page.locator('[data-screen="none"]')).toBeVisible();
  await page.locator('[data-loosen]').click();
  await expect(step('nos')).toBeVisible();
  expect(errors).toEqual([]);
});
