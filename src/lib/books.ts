import { getCollection, type CollectionEntry } from 'astro:content';
import seriesData from '../data/series.json';

export type Book = CollectionEntry<'books'>;

export async function getBooks(): Promise<Book[]> {
  const all = await getCollection('books', (b) => !b.data.hidden);
  return all.sort((a, b) => a.data.seriesOrder - b.data.seriesOrder || a.data.title.localeCompare(b.data.title));
}

export function bookUrl(book: Book) {
  return `/books/${book.id}/`;
}

/** Series in the order listed in series.json, each with its (visible) books. */
export function groupBySeries(books: Book[]) {
  const groups = seriesData.series
    .map((s) => {
      const inSeries = books.filter((b) => b.data.series === s.name);
      return { ...s, books: inSeries.filter((b) => !b.data.boxSet), boxSets: inSeries.filter((b) => b.data.boxSet) };
    })
    .filter((g) => g.books.length + g.boxSets.length > 0);
  const standalones = books.filter((b) => !b.data.series || !seriesData.series.some((s) => s.name === b.data.series));
  return { groups, standalones };
}

/** The book featured on the home page: a featured book, newest release first. */
export function getFeatured(books: Book[]) {
  const featured = books.filter((b) => b.data.featured);
  featured.sort((a, b) => (b.data.releaseDate?.getTime() ?? 0) - (a.data.releaseDate?.getTime() ?? 0));
  return featured[0];
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** First paragraph of a Markdown blurb, as plain text. */
export function firstParagraph(md: string | undefined) {
  const para = (md ?? '').trim().split(/\n\s*\n/)[0] ?? '';
  return para
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/(\\| {2,})\r?\n/g, '\n') // Markdown hard line breaks
    .replace(/<[^>]+>/g, '')
    .replace(/[*_]/g, '')
    .trim();
}

export function paragraphs(text: string | undefined) {
  return (text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
