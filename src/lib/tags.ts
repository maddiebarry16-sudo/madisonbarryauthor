// Content tags and book lengths. Tag lists live in src/content/tags, length labels in src/data/lengths.json.
import { getCollection } from 'astro:content';
import lengths from '../data/lengths.json';
import { slugify, type Book } from './books';

export interface Tag {
  id: string;
  label: string;
}
export interface Tags {
  warnings: Tag[];
  notes: Tag[];
  settings: Tag[];
}

async function list(name: 'contentWarnings' | 'contentNotes' | 'settings'): Promise<Tag[]> {
  const all = await getCollection(name);
  return all
    .sort((a, b) => a.data.order - b.data.order || a.data.label.localeCompare(b.data.label))
    .map((t) => ({ id: t.id, label: t.data.label }));
}

/** The three master lists, in order. */
export async function getTags(): Promise<Tags> {
  return { warnings: await list('contentWarnings'), notes: await list('contentNotes'), settings: await list('settings') };
}

/** A book's tags in master-list order. Box sets combine the tags of the books inside. */
export function bookTags(book: Book, books: Book[], all: Tags): Tags {
  const sources = book.data.boxSet ? [book, ...books.filter((b) => book.data.includes.includes(b.id))] : [book];
  const pick = (master: Tag[], key: 'contentWarnings' | 'contentNotes' | 'settings') =>
    master.filter((t) => sources.some((b) => b.data[key].includes(t.id)));
  return { warnings: pick(all.warnings, 'contentWarnings'), notes: pick(all.notes, 'contentNotes'), settings: pick(all.settings, 'settings') };
}

/** Tag ids with their list in front ("w." warning, "n." note, "s." setting), as used by the filters and the game. */
export function tokens(tags: Tags) {
  return [...tags.warnings.map((t) => `w.${t.id}`), ...tags.notes.map((t) => `n.${t.id}`), ...tags.settings.map((t) => `s.${t.id}`)];
}

/** Length labels, shortest first. */
export const lengthLabels = [...lengths.labels]
  .sort((a, b) => a.minWords - b.minWords)
  .map((l) => ({ ...l, id: l.id || slugify(l.label) }));

/** The lengths offered in the Start Here game. */
export const gameLengths = lengthLabels.filter((l) => l.inGame !== false);

/** A book's length for the game: labels the game doesn't offer count as the next longer one it does. */
export function gameLength(words: number | undefined) {
  const at = lengthLabels.findIndex((l) => l.id === lengthOf(words)?.id);
  if (at < 0) return '';
  return (lengthLabels.slice(at).find((l) => gameLengths.includes(l)) ?? gameLengths.at(-1))?.id ?? '';
}

/** Page count and label for a word count, or undefined if there isn't one. */
export function lengthOf(words: number | undefined) {
  if (!words) return undefined;
  const label = lengthLabels.filter((l) => words >= l.minWords).at(-1);
  return { words, pages: Math.max(1, Math.round(words / lengths.wordsPerPage)), id: label?.id ?? '', label: label?.label ?? '' };
}

export const formatNumber = (n: number) => n.toLocaleString('en-US');

/** Fills {name} placeholders in an editable label. */
export function fill(text: string, values: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
}

/** "48,300 words · about 176 pages · Settling in for the evening" */
export function lengthLine(words: number | undefined, template: string) {
  const l = lengthOf(words);
  return l && template ? fill(template, { words: formatNumber(l.words), pages: formatNumber(l.pages), label: l.label }) : '';
}
