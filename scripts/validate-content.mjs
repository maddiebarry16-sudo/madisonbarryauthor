// Checks the site's content files before building.
// ERRORS block publishing; WARNINGS are printed but don't block.
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const root = process.cwd();
const errors = [];
const warnings = [];
const MAX_FILE = 25 * 1024 * 1024; // Cloudflare's per-file limit
const BIG_IMAGE = 2 * 1024 * 1024;

const rel = (p) => path.relative(root, p).replaceAll('\\', '/');

// ---------- JSON data files
const dataDir = path.join(root, 'src/data');
const data = {};
for (const f of fs.readdirSync(dataDir).filter((f) => f.endsWith('.json'))) {
  const file = path.join(dataDir, f);
  try {
    data[f] = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    errors.push(`${rel(file)} is not valid JSON: ${e.message}`);
  }
}

// ---------- Book Markdown files
const booksDir = path.join(root, 'src/content/books');
const books = [];
for (const f of fs.readdirSync(booksDir).filter((f) => f.endsWith('.md'))) {
  const file = path.join(booksDir, f);
  const text = fs.readFileSync(file, 'utf8');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) {
    errors.push(`${rel(file)} is missing its --- settings block at the top`);
    continue;
  }
  try {
    books.push({ file, fm: parseYaml(m[1]) ?? {}, body: m[2] });
  } catch (e) {
    errors.push(`${rel(file)} has a broken settings block: ${e.message}`);
  }
}

// ---------- Tags
const tagLists = { contentWarnings: 'content-warnings', contentNotes: 'content-notes', settings: 'settings' };
const tagIds = {};
// Group names live in two places: the order file, and the Group dropdown in .pages.yml.
const tagGroups = data['tag-groups.json'] ?? {};
const cms = parseYaml(fs.readFileSync(path.join(root, '.pages.yml'), 'utf8'));
for (const field of ['contentWarnings', 'contentNotes']) {
  const choices = cms.content.find((c) => c.name === tagLists[field])?.fields.find((f) => f.name === 'group')?.options.values ?? [];
  const order = tagGroups[field] ?? [];
  for (const g of choices.filter((g) => !order.includes(g))) errors.push(`src/data/tag-groups.json: the group "${g}" is missing from the ${field} list`);
  for (const g of order.filter((g) => !choices.includes(g))) errors.push(`.pages.yml: the group "${g}" isn't in the ${tagLists[field]} Group dropdown`);
}
for (const [field, list] of Object.entries(tagLists)) {
  tagIds[field] = new Set();
  const dir = path.join(root, 'src/content/tags', list);
  const seen = new Map();
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const file = path.join(dir, f);
    tagIds[field].add(f.replace(/\.json$/, ''));
    try {
      const tag = JSON.parse(fs.readFileSync(file, 'utf8'));
      const label = String(tag.label ?? '').trim();
      if (tagGroups[field] && !tag.group) warnings.push(`${rel(file)}: "${label}" has no group, so it's listed under "${tagGroups.otherLabel}"`);
      else if (tagGroups[field] && !tagGroups[field].includes(tag.group)) errors.push(`${rel(file)}: "${label}" is in a group that doesn't exist: "${tag.group}"`);
      if (!label) errors.push(`${rel(file)}: the tag has no label`);
      else if (seen.has(label.toLowerCase())) warnings.push(`${rel(file)}: "${label}" is already in this list (${seen.get(label.toLowerCase())})`);
      seen.set(label.toLowerCase(), f);
    } catch (e) {
      errors.push(`${rel(file)} is not valid JSON: ${e.message}`);
    }
  }
}
const refId = (p) => String(p).split('/').pop().replace(/\.(md|json)$/, '');
for (const o of data['start-here.json']?.darkness?.options ?? []) {
  for (const t of o.hides ?? []) if (!tagIds.contentWarnings.has(refId(t))) errors.push(`src/data/start-here.json: "${o.label}" hides a content warning that doesn't exist: ${t}`);
}

const seriesNames = new Set((data['series.json']?.series ?? []).map((s) => s.name));
const visible = books.filter((b) => !b.fm.hidden);

for (const { file, fm, body } of books) {
  const where = rel(file);
  if (!fm.title) errors.push(`${where}: the book has no title`);
  if (fm.series && fm.series !== 'Standalone' && !seriesNames.has(fm.series)) {
    errors.push(`${where}: series "${fm.series}" isn't listed in "Series descriptions" (src/data/series.json)`);
  }
  if (!fm.hidden && !fm.cover) warnings.push(`${where}: "${fm.title}" has no cover image yet (a text placeholder is shown)`);
  if (!fm.hidden && !body.trim()) warnings.push(`${where}: "${fm.title}" has no description yet`);
  if (/PLACEHOLDER/.test(body)) warnings.push(`${where}: "${fm.title}" still has placeholder description text`);
  const bookIds = new Set(books.map((b) => path.basename(b.file, '.md')));
  for (const inc of fm.includes ?? []) {
    const id = String(inc).split('/').pop().replace(/\.md$/, '');
    if (!bookIds.has(id)) errors.push(`${where}: box set includes a book that doesn't exist: ${inc}`);
  }
  for (const field of Object.keys(tagLists)) {
    for (const t of fm[field] ?? []) if (!tagIds[field].has(refId(t))) errors.push(`${where}: uses a tag that doesn't exist: ${t}`);
  }
  if (!fm.hidden && !fm.wordCount) warnings.push(`${where}: "${fm.title}" has no word count, so it shows no length`);
  if (!fm.hidden && !fm.boxSet && !(fm.contentWarnings ?? []).length) warnings.push(`${where}: "${fm.title}" has no content warnings picked, so readers hiding books by warning will still see it`);
  if (fm.boxSet && !(fm.includes ?? []).length) warnings.push(`${where}: "${fm.title}" is a box set but no "Books included" are picked`);
  for (const r of fm.retailers ?? []) {
    if (r?.url && !r.store && !r.label) errors.push(`${where}: a buy link has no store or button text`);
  }
}
if (!visible.some((b) => b.fm.featured)) warnings.push('No book is ticked "Feature on the home page", so the home page has no spotlight');

// ---------- Free downloads
const downloadsDir = path.join(root, 'src/content/downloads');
const downloads = [];
for (const f of fs.existsSync(downloadsDir) ? fs.readdirSync(downloadsDir).filter((f) => f.endsWith('.json')) : []) {
  const file = path.join(downloadsDir, f);
  try {
    downloads.push({ file, d: JSON.parse(fs.readFileSync(file, 'utf8')) });
  } catch (e) {
    errors.push(`${rel(file)} is not valid JSON: ${e.message}`);
  }
}
const allBookIds = new Set(books.map((b) => path.basename(b.file, '.md')));
for (const { file, d } of downloads) {
  if (!d.title) errors.push(`${rel(file)}: the download has no title`);
  if (!/^\/downloads\/.+\.pdf$/i.test(d.file ?? '')) errors.push(`${rel(file)}: the download has no PDF picked`);
  for (const b of d.books ?? []) if (!allBookIds.has(refId(b))) errors.push(`${rel(file)}: is set to show on a book that doesn't exist: ${b}`);
  for (const s of d.series ?? []) if (!seriesNames.has(s)) errors.push(`${rel(file)}: is set to show on a series that doesn't exist: ${s}`);
  if (!d.hidden && !(d.books ?? []).length && !(d.series ?? []).length) warnings.push(`${rel(file)}: "${d.title}" has no books or series picked, so it only shows on the Freebies page`);
}

for (const { file, d } of downloads.filter(({ d }) => d.fullBook)) if (!(d.books ?? []).length) errors.push(`${rel(file)}: is marked as the whole book, but no book is picked`);
// Books given away whole on the site don't need buy links.
const givenAway = new Set(downloads.filter(({ d }) => d.fullBook && !d.hidden).flatMap(({ d }) => (d.books ?? []).map(refId)));
for (const { file, fm } of visible) {
  if (!(fm.retailers ?? []).some((r) => r?.url) && !givenAway.has(path.basename(file, '.md'))) warnings.push(`${rel(file)}: "${fm.title}" has no buy links yet`);
}

// ---------- Reader gifts
const giftsDir = path.join(root, 'src/content/gifts');
const gifts = [];
const giftFolders = new Map();
for (const f of fs.existsSync(giftsDir) ? fs.readdirSync(giftsDir).filter((f) => f.endsWith('.json')) : []) {
  const file = path.join(giftsDir, f);
  const where = rel(file);
  try {
    const g = JSON.parse(fs.readFileSync(file, 'utf8'));
    gifts.push({ file, g });
    if (!g.title) errors.push(`${where}: the gift has no title`);
    if (!g.question) errors.push(`${where}: the gift has no question`);
    if ('answer' in g) errors.push(`${where}: has the answer in it. This project is public, so the answer belongs only in Cloudflare storage`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(g.folder ?? '')) errors.push(`${where}: needs a gift folder name made of small letters, numbers and hyphens`);
    else if (giftFolders.has(g.folder)) errors.push(`${where}: the gift folder "${g.folder}" is already used by ${giftFolders.get(g.folder)}`);
    giftFolders.set(g.folder, where);
    for (const b of g.books ?? []) if (!allBookIds.has(refId(b))) errors.push(`${where}: is set to show on a book that doesn't exist: ${b}`);
    if (!g.hidden && !(g.books ?? []).length) warnings.push(`${where}: "${g.title}" has no books picked, so it only shows on the Freebies page`);
  } catch (e) {
    errors.push(`${where} is not valid JSON: ${e.message}`);
  }
}

// ---------- FAQ
const socialLinks = new Set((data['general.json']?.links ?? []).map((l) => l.label));
const anchors = new Set(['faq', 'main', 'mobile-menu']); // already used on the About page
for (const q of (data['faq.json']?.groups ?? []).flatMap((g) => g.questions ?? [])) {
  const where = `src/data/faq.json: "${q.question || q.anchor || 'blank question'}"`;
  if (!q.question || !q.answer) errors.push(`${where} needs both a question and an answer`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(q.anchor ?? '')) errors.push(`${where} needs a link name made of small letters, numbers and hyphens`);
  else if (anchors.has(q.anchor)) errors.push(`${where}: the link name "${q.anchor}" is already used`);
  anchors.add(q.anchor);
  for (const [, words, link] of (q.answer ?? '').matchAll(/\[([^\]]+)\](?:\(([^)]*)\))?/g)) {
    if (link === undefined && !socialLinks.has(words)) errors.push(`${where}: [${words}] has no link, and isn't the name of a link in Site-wide settings`);
    else if (link !== undefined && !/^(\/|#|https:\/\/)\S*$/.test(link)) errors.push(`${where}: the link on [${words}] must start with / or https:// and have no spaces`);
  }
}

// ---------- Every link and media path in data + books
const mediaRefs = [];
function walk(value, where) {
  if (typeof value === 'string') {
    const v = value.trim();
    if (!v) return;
    if (/^\/(images|videos|downloads)\//.test(v)) mediaRefs.push({ ref: v, where });
    else if (/^http:\/\//.test(v)) errors.push(`${where}: link must start with https:// (not http://): ${v}`);
    else if (/^https:\/\//.test(v)) {
      try {
        new URL(v);
      } catch {
        errors.push(`${where}: broken link: ${v}`);
      }
    } else if (/^(www\.|[a-z0-9-]+\.(com|org|net|co)\b)/i.test(v)) errors.push(`${where}: link is missing https:// at the start: ${v}`);
  } else if (Array.isArray(value)) value.forEach((v) => walk(v, where));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => walk(v, where));
}
for (const [f, v] of Object.entries(data)) walk(v, `src/data/${f}`);
for (const { file, fm, body } of books) {
  walk(fm, rel(file));
  for (const [, src] of body.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) walk(src, rel(file));
}
for (const { file, d } of downloads) walk(d, rel(file));
for (const { ref, where } of mediaRefs) {
  const decoded = decodeURIComponent(ref.split(/[?#]/)[0]);
  if (!fs.existsSync(path.join(root, 'public', decoded))) errors.push(`${where}: file not found: ${ref}`);
}

// ---------- File sizes under public/
function* filesIn(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* filesIn(p);
    else yield p;
  }
}
for (const file of filesIn(path.join(root, 'public'))) {
  const size = fs.statSync(file).size;
  const mb = (size / 1024 / 1024).toFixed(1);
  if (size > MAX_FILE) errors.push(`${rel(file)} is ${mb} MB — the limit is 25 MB per file`);
  else if (size > BIG_IMAGE && /\.(jpe?g|png|webp|gif)$/i.test(file)) warnings.push(`${rel(file)} is ${mb} MB — it will load slowly; under 2 MB is better`);
}

// ---------- Report
for (const w of warnings) console.warn(`⚠  ${w}`);
for (const e of errors) console.error(`✖  ${e}`);
console.log(`\nChecked ${Object.keys(data).length} data files, ${books.length} books, ${downloads.length} downloads, ${gifts.length} gifts, ${mediaRefs.length} image and file references.`);
if (errors.length) {
  console.error(`${errors.length} problem(s) must be fixed before publishing.`);
  process.exit(1);
}
console.log(warnings.length ? `OK, with ${warnings.length} warning(s).` : 'All good.');
