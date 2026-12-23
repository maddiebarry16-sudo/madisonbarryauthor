import { getCollection, type CollectionEntry } from 'astro:content';
import seriesData from '../data/series.json';
import lengths from '../data/lengths.json';

export type Book = CollectionEntry<'books'>;

/** A title as a library files it: "The Ritual" goes under R. */
export function sortTitle(title: string) {
  return title.replace(/^(the|an?)\s+/i, '');
}

export async function getBooks(): Promise<Book[]> {
  const all = await getCollection('books', (b) => !b.data.hidden);
  return all.sort((a, b) => a.data.seriesOrder - b.data.seriesOrder || sortTitle(a.data.title).localeCompare(sortTitle(b.data.title)));
}

export function bookUrl(book: Book) {
  return `/books/${book.id}/`;
}

/** A series needs at least this many (non-box-set) books to get its own section. */
export const MIN_SERIES_BOOKS = 2;

/** True for books that belong to a real series (not "Standalone"). */
export function inSeries(book: Book) {
  return !!book.data.series && book.data.series !== 'Standalone';
}

/**
 * Series in the order listed in series.json, each with its (visible) books.
 * A series with only one book so far is shown among the standalones instead
 * (its cards still show the series line), until the next book arrives.
 * Standalones are split by word count (novelMinWords in lengths.json); with no word count, a book counts as a novel.
 */
export function groupBySeries(books: Book[]) {
  const all = seriesData.series.map((s) => {
    const members = books.filter((b) => b.data.series === s.name);
    return { ...s, books: members.filter((b) => !b.data.boxSet), boxSets: members.filter((b) => b.data.boxSet) };
  });
  const groups = all.filter((g) => g.books.length >= MIN_SERIES_BOOKS);
  const inGroups = new Set(groups.flatMap((g) => [...g.books, ...g.boxSets]));
  const others = books.filter((b) => !inGroups.has(b));
  const isShort = (b: Book) => (b.data.wordCount ?? Infinity) < lengths.novelMinWords;
  return { groups, novels: others.filter((b) => !isShort(b)), shortStories: others.filter(isShort) };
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
    .replace(/^[ \t]*>[ \t]?/gm, '') // Markdown quote markers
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
