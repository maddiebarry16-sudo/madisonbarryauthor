// Free downloads shown on book pages and in series sections of the Books page. One file per download in src/content/downloads; the PDFs are in public/downloads.
import fs from 'node:fs';
import path from 'node:path';
import { getCollection, type CollectionEntry } from 'astro:content';

/** "181 KB" or "2.4 MB" */
function fileSize(url: string) {
  const bytes = fs.statSync(path.join(process.cwd(), 'public', decodeURIComponent(url))).size;
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function pick(wanted: (d: CollectionEntry<'downloads'>['data']) => boolean) {
  return (await getCollection('downloads', (d) => !d.data.hidden && wanted(d.data)))
    .sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title))
    .map((d) => ({ id: d.id, ...d.data, size: fileSize(d.data.file) }));
}

/** The downloads for one book, in order. */
export const getDownloads = (bookId: string) => pick((d) => d.books.includes(bookId));

/** The downloads for one series (by its name), in order. */
export const getSeriesDownloads = (series: string) => pick((d) => d.series.includes(series));

export type Download = Awaited<ReturnType<typeof pick>>[number];

/** Every download, in order, for the Freebies page. */
export const getAllDownloads = () => pick(() => true);
