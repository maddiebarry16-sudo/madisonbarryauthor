import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Blank strings from Pages CMS mean "not set".
const optionalString = z.string().nullish().transform((v) => v ?? '');
const optionalDate = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? undefined : v),
  z.coerce.date().optional(),
);

// Pages CMS stores references as file paths (e.g. src/content/books/pet-lucy.md); keep just the id.
const refs = z
  .array(z.string())
  .nullish()
  .transform((v) => (v ?? []).map((p) => p.split('/').pop()!.replace(/\.(md|json)$/, '')).filter(Boolean));

// The three master tag lists. One small file per tag; the file name is the tag's permanent id.
const tagList = (list: string) =>
  defineCollection({
    loader: glob({ pattern: '*.json', base: `./src/content/tags/${list}` }),
    schema: z.object({
      label: z.string().min(1),
      group: optionalString,
      // False keeps a content note out of the "I want" choices (for things nearly every book has).
      offerAsWant: z.boolean().nullish().transform((v) => v ?? true),
    }),
  });

const books = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/books' }),
  schema: z.object({
    title: z.string().min(1),
    tagline: optionalString,
    series: optionalString,
    seriesOrder: z.coerce.number().default(99),
    seriesLabel: optionalString,
    cover: optionalString,
    coverAlt: optionalString,
    status: optionalString,
    kindleUnlimited: z.boolean().default(false),
    bannedByAmazon: z.boolean().default(false),
    lengthBadge: optionalString,
    showReviewPrompt: z.boolean().default(false),
    featured: z.boolean().default(false),
    releaseDate: optionalDate,
    wordCount: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().int().positive().optional()),
    // True for books a new reader can start a series with.
    startHere: z.boolean().default(false),
    contentWarnings: refs,
    contentNotes: refs,
    settings: refs,
    boxSet: z.boolean().default(false),
    includes: refs,
    hidden: z.boolean().default(false),
    retailers: z
      .array(
        z.object({
          store: optionalString,
          label: optionalString,
          url: optionalString,
        }),
      )
      .nullish()
      .transform((v) => (v ?? []).filter((r) => r.url)),
  }),
});

// Free PDFs offered on book pages and in series sections. Anyone can download these, so never put reader-only files here.
const downloads = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/downloads' }),
  schema: z.object({
    title: z.string().min(1),
    description: optionalString,
    file: z.string().startsWith('/downloads/'),
    // True when the PDF is the whole book, not an extra: its book page offers it in place of buy links.
    fullBook: z.boolean().default(false),
    books: refs,
    series: z.array(z.string()).nullish().transform((v) => v ?? []),
    order: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().default(99)),
    hidden: z.boolean().default(false),
  }),
});

// Reader gifts, opened by answering a question. Everything here is public, so the answer and the file must NOT be here:
// they live in private Cloudflare storage, in <folder>/<answer>/. See worker/index.js.
const gifts = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/gifts' }),
  schema: z.object({
    title: z.string().min(1),
    description: optionalString,
    question: z.string().min(1),
    hint: optionalString,
    folder: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    books: refs,
    order: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().default(99)),
    hidden: z.boolean().default(false),
  }),
});

export const collections = {
  books,
  downloads,
  gifts,
  contentWarnings: tagList('content-warnings'),
  contentNotes: tagList('content-notes'),
  settings: tagList('settings'),
};
