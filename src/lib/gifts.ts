// Reader gifts: one file per gift in src/content/gifts. The answers and files live in private Cloudflare storage (see worker/index.js).
import { getCollection } from 'astro:content';

/** All visible gifts, in order. Give a book's id to get only the ones shown on its page. */
export async function getGifts(bookId?: string) {
  return (await getCollection('gifts', (g) => !g.data.hidden && (!bookId || g.data.books.includes(bookId))))
    .sort((a, b) => a.data.order - b.data.order || a.data.title.localeCompare(b.data.title))
    .map((g) => ({ id: g.id, ...g.data }));
}

export type Gift = Awaited<ReturnType<typeof getGifts>>[number];
