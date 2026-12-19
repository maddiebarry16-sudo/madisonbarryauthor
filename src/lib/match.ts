// The Start Here game's matching rules. Plain functions with no page code, so the tests can check them directly.

export interface GameBook {
  id: string;
  title: string;
  /** Series id, or '' for standalones. */
  series: string;
  seriesName: string;
  /** Position within the series. */
  order: number;
  /** A book a new reader can start the series with. */
  start: boolean;
  length: string;
  /** For box sets: the ids of the books inside. Empty for single books. */
  includes: string[];
  /** Tag ids with their list in front: w. warning, n. note, s. setting. */
  tags: string[];
}
export interface Answers {
  length: string | null;
  /** Every length id, shortest first, so the game can tell how near a miss is. */
  lengthOrder: string[];
  /** Content-warning tags the darkness choice rules out. */
  darkHides: string[];
  settings: string[];
  notes: string[];
  nos: string[];
}
export type NoteKind = 'startWith' | 'startBlocked' | 'startTooDark' | 'recommendedStart';
export interface Suggestion<T extends GameBook> {
  book: T;
  score: number;
  /** True if the book is the length asked for and in a setting asked for (or the reader didn't mind). */
  fits: boolean;
  note?: { kind: NoteKind; start: T };
}

const hasAny = (b: GameBook, tags: string[]) => tags.some((t) => b.tags.includes(t));

/** How much of what the reader wants is in the book, leaving length aside. */
const wants = (b: GameBook, a: Answers) => 3 * a.notes.filter((t) => b.tags.includes(t)).length + (hasAny(b, a.settings) ? 2 : 0);

export function score(b: GameBook, a: Answers) {
  return wants(b, a) + (a.length && b.length === a.length ? 2 : 0);
}

/** How many length labels away from the one asked for (0 = spot on, or the reader didn't mind). */
function lengthMiss(b: GameBook, a: Answers) {
  if (!a.length || b.length === a.length) return 0;
  const i = a.lengthOrder.indexOf(b.length);
  return i < 0 ? a.lengthOrder.length + 1 : Math.max(1, Math.abs(i - a.lengthOrder.indexOf(a.length)));
}
const settingMiss = (b: GameBook, a: Answers) => (a.settings.length && !hasAny(b, a.settings) ? 1 : 0);

/**
 * Splits books into "ways in": a starting book plus the books after it, up to the series' next starting book.
 * `first` is the series' very first starting book, the one to recommend to someone who wants it all.
 */
function waysIn<T extends GameBook>(books: T[]) {
  const series = new Map<string, T[]>();
  for (const b of [...books].sort((x, y) => x.order - y.order)) {
    const key = b.includes.length ? `box set:${b.id}` : b.series || `standalone:${b.id}`;
    series.set(key, [...(series.get(key) ?? []), b]);
  }
  return [...series.values()].flatMap((members) => {
    const first = members.find((b) => b.start) ?? members[0];
    const groups: T[][] = [[]];
    for (const b of members) {
      if (b.start && groups.at(-1)!.some((g) => g.start)) groups.push([]);
      groups.at(-1)!.push(b);
    }
    return groups.map((group) => ({ group, first, start: group.find((b) => b.start) ?? first }));
  });
}

/**
 * Best match first. Length and setting come before the score, because points alone let a book with lots of tags
 * beat one that is actually the length and setting asked for. Then starting books, then the score.
 * Ties are random, except that tied books from one series (not box sets) keep their reading order.
 */
function rank<T extends GameBook>(books: T[], candidates: T[], a: Answers, random: () => number) {
  const ranked = books.map((book) => ({
    book,
    by: [lengthMiss(book, a), settingMiss(book, a), candidates.includes(book) ? 0 : 1, -score(book, a)],
    key: random(),
  }));
  const compare = (x: number[], y: number[]) => x.map((v, i) => v - y[i]).find((d) => d) ?? 0;
  for (const s of ranked) {
    if (!s.book.series || s.book.includes.length) continue;
    const tied = ranked.filter((t) => t.book.series === s.book.series && !t.book.includes.length && !compare(t.by, s.by));
    const keys = tied.map((t) => t.key).sort((x, y) => x - y);
    tied.sort((x, y) => x.book.order - y.book.order).forEach((t, i) => (t.key = keys[i]));
  }
  return ranked.sort((x, y) => compare(x.by, y.by) || x.key - y.key).map((s) => s.book);
}

export function suggest<T extends GameBook>(books: T[], a: Answers, count = 3, random: () => number = Math.random): Suggestion<T>[] {
  // Box sets only join in when the reader asks for the longest length there is.
  const boxSetsWelcome = !!a.length && a.length === a.lengthOrder.at(-1);
  const pool = books.filter((b) => !b.includes.length || (boxSetsWelcome && b.length === a.length));
  const allowed = (b: T) => !hasAny(b, a.nos) && !hasAny(b, a.darkHides);
  const ways = waysIn(pool);

  // One candidate per way in: the starting book, unless it's ruled out or only a later book fits the answers.
  const candidates = ways.flatMap(({ group, start }) => {
    const alive = group.filter(allowed);
    if (!alive.length) return [];
    const best = alive.reduce((x, y) => (wants(y, a) > wants(x, a) ? y : x));
    return [alive.includes(start) && (wants(start, a) > 0 || wants(best, a) === 0) ? start : best];
  });
  // Don't offer a box set and a book that's already inside it, unless there's nothing else left.
  const overlaps = (x: T, y: T) => x.includes.includes(y.id) || y.includes.includes(x.id);
  const picks: T[] = [];
  const repeats: T[] = [];
  for (const b of rank(pool.filter(allowed), candidates, a, random)) (picks.some((p) => overlaps(p, b)) ? repeats : picks).push(b);
  picks.push(...repeats);
  picks.length = Math.min(picks.length, count);

  return picks.map((book) => {
    const { start, first } = ways.find((w) => w.group.includes(book))!;
    const s: Suggestion<T> = { book, score: score(book, a), fits: !lengthMiss(book, a) && !settingMiss(book, a) };
    if (start !== book) {
      const kind = hasAny(start, a.nos) ? 'startBlocked' : hasAny(start, a.darkHides) ? 'startTooDark' : 'startWith';
      s.note = { kind, start };
    } else if (first !== book && allowed(first)) {
      s.note = { kind: 'recommendedStart', start: first };
    }
    return s;
  });
}
