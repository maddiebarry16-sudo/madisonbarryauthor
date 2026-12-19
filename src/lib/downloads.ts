// Free downloads shown on book pages. One file per download in src/content/downloads; the PDFs are in public/downloads.
import fs from 'node:fs';
import path from 'node:path';
import { getCollection } from 'astro:content';

/** "181 KB" or "2.4 MB" */
function fileSize(url: string) {
  const bytes = fs.statSync(path.join(process.cwd(), 'public', decodeURIComponent(url))).size;
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** The downloads for one book, in order. */
export async function getDownloads(bookId: string) {
  return (await getCollection('downloads', (d) => !d.data.hidden && d.data.books.includes(bookId)))
    .sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title))
    .map((d) => ({ id: d.id, ...d.data, size: fileSize(d.data.file) }));
}
