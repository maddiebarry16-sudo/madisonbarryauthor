import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Blank strings from Pages CMS mean "not set".
const optionalString = z.string().nullish().transform((v) => v ?? '');
const optionalDate = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? undefined : v),
  z.coerce.date().optional(),
);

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
    contentNote: optionalString,
    boxSet: z.boolean().default(false),
    // Pages CMS stores references as file paths (e.g. src/content/books/pet-lucy.md); keep just the book id.
    includes: z
      .array(z.string())
      .nullish()
      .transform((v) => (v ?? []).map((p) => p.split('/').pop()!.replace(/\.md$/, '')).filter(Boolean)),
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

export const collections = { books };
