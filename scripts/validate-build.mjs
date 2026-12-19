// Checks the built site in dist/: every expected page exists and has its stylesheet.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
const errors = [];

const slugs = fs
  .readdirSync(path.join(root, 'src/content/books'))
  .filter((f) => f.endsWith('.md') && !/^hidden:\s*true\s*$/m.test(fs.readFileSync(path.join(root, 'src/content/books', f), 'utf8')))
  .map((f) => f.replace(/\.md$/, ''));

const expected = ['index.html', 'books/index.html', 'about/index.html', 'start-here/index.html', '404.html', 'sitemap-index.xml', ...slugs.map((s) => `books/${s}/index.html`)];

for (const page of expected) {
  const file = path.join(dist, page);
  if (!fs.existsSync(file)) {
    errors.push(`missing page: ${page}`);
    continue;
  }
  if (!page.endsWith('.html')) continue;
  const html = fs.readFileSync(file, 'utf8');
  const css = [...html.matchAll(/<link[^>]+href="(\/_astro\/[^"]+\.css)"/g)].map((m) => m[1]);
  if (!css.length) errors.push(`${page} has no compiled stylesheet`);
  for (const href of css) {
    const cssFile = path.join(dist, href);
    if (!fs.existsSync(cssFile) || fs.statSync(cssFile).size < 1000) errors.push(`${page}: stylesheet ${href} is missing or empty`);
  }
}

if (errors.length) {
  errors.forEach((e) => console.error(`✖  ${e}`));
  process.exit(1);
}
console.log(`Build OK: ${expected.length} pages/files checked.`);
