// GoatCounter: the script is on every page, and download and store links have a click name.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const pages = fs.readdirSync('dist', { recursive: true }).map(String).filter((f) => f.endsWith('.html'));

test('every page has the script, and every download and store link has a click name', async ({ page }) => {
  await page.route('**/gc.zgo.at/**', (r) => r.abort());
  for (const f of pages) {
    await page.setContent(fs.readFileSync(path.join('dist', f), 'utf8').replace(/<script type="module"[^>]*>/g, '<script type="text/plain">'), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('script[data-goatcounter][src$="gc.zgo.at/count.js"]'), f).toHaveCount(1);
    // Links typed inside a book's blurb (.prose) aren't named automatically.
    const links = await page.locator('a[href]').evaluateAll((els) =>
      els.filter((a) => !a.closest('.prose')).map((a) => ({ href: a.getAttribute('href'), click: a.dataset.goatcounterClick })),
    );
    for (const { href, click } of links) {
      const kind = href.startsWith('/downloads/') ? 'download' : /\/\/([\w-]+\.)*(amazon\.|a\.co\/|amzn\.to\/)/.test(href) ? 'amazon' : /\/\/([\w-]+\.)*smashwords\./.test(href) ? 'smashwords' : null;
      if (kind) expect(click, `${f}: ${href}`).toMatch(new RegExp(`^${kind}-[a-z0-9]+(-[a-z0-9]+)*$`));
      else expect(click, `${f}: ${href}`).toBeUndefined();
    }
  }
});
