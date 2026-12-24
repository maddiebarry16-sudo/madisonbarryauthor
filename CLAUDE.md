# Instructions for Claude (and other AI assistants)

This is Madison Barry's author website. The owner is not a developer. Explain things in plain English. The agreed scope is in `SITE-PLAN.md`.

## Where things live

- `src/content/books/*.md`: one file per book. The settings block holds the details; the text below it is the blurb. The schema is in `src/content.config.ts`.
- `src/data/*.json`: all other text (home, books page, book-page labels, about, Start Here game, series list, site-wide settings).
- `src/content/tags/{content-warnings,content-notes,settings}/*.json`: the three master tag lists, one file per tag (`label`, `group`, and for notes `offerAsWant`). Tags show by group, then A to Z; settings have no groups. When adding or renaming a group, change it in **all three** places: `src/data/tag-groups.json`, the Group dropdown in `.pages.yml`, and the tags that use it. The file name is the tag's permanent id; books refer to it, so change the `label`, never the file name. Box sets have no tags of their own: they combine the tags of the books in `includes`.
- `src/data/lengths.json`: length labels, their word-count cutoffs, words per page, and `novelMinWords`, which splits books outside a series into "Standalone novels" and "Short stories & novellas" (`groupBySeries` in `src/lib/books.ts`). `src/lib/tags.ts` does the working out.
- `src/lib/match.ts`: the Start Here game's matching rules. Hard nos and the darkness choice are absolute; then length, then setting, then points for content notes. Box sets only join in for the longest length. `startHere: true` marks the books a new reader can start a series with.
- `src/data/faq.json`: the "Ask Madison" questions on the About page. `src/lib/faq.ts` turns `*italics*`, `[words](link)` and `[Instagram]` (a footer link's name on its own) into HTML, and builds the FAQPage structured data. Never change a question's `anchor`: people link to it.
- `public/_redirects`: short addresses such as `/faq/`. Only Cloudflare reads it, so test it with `npx wrangler dev`, not `npm run dev`.
- `src/content/downloads/*.json`: free PDFs. Every one shows on the Freebies page, and also on book pages (`books`) and in series sections of the Books page (`series`, by series name). The PDFs are in `public/downloads/`. `fullBook: true` means the PDF is the whole book, given away on the site: it replaces the buy links on its book's page and comes first on the Freebies page. **The GitHub project is public, so never put reader-only or code-locked files anywhere in it.** For a Kindle Unlimited book, keep free excerpts within Amazon's KDP Select sample limit.
- `src/content/gifts/*.json`: reader gifts, unlocked by answering a question. They show on the Freebies page and on the pages of their `books`. `worker/index.js` checks the answer. The files live in a private Cloudflare R2 bucket, as `<folder>/<answer>/<file>` (several right answers: separate with commas). **Never write an answer in this project, a commit, or a pull request.** The bucket has to be connected in `wrangler.jsonc`, both at the top level and in `previews`.
- `src/data/freebies.json`: the Freebies page's text, including the unlock messages.
- `_backup/`: the old free-text content notes, kept for reference. Not used by the site.
- `.pages.yml`: Pages CMS forms. When adding a series, add it to `src/data/series.json` **and** both `series` select options here (books and free downloads).
- `public/images/covers/`: book covers.
- `scripts/validate-*.mjs`, `tests/*.spec.mjs`, `.github/workflows/ci.yml`: the automated checks (the job is named `verify`).
- Local preview: `npm run dev` (port 4321).
- Cloudflare: production branch `main` deploys with `npx wrangler deploy`; every other branch builds a preview with `npx wrangler preview`, which needs the `"previews": {}` block in `wrangler.jsonc`. Addresses are in `SITE-PLAN.md`.

## Rules

1. **No hardcoded copy or media in templates.** Every visible heading, label, paragraph, button, link, image, and book detail must live in `src/data/*.json` or a Markdown collection, and be mapped with plain-English labels in `.pages.yml` so it can be edited in Pages CMS. When an optional field is blank, hide it cleanly.
2. **Never push directly to `main`.** `main` is the live site. `staging` is the default and working branch.
   - For code or design work, branch from `staging` (`feat/...` or `fix/...`) and open a PR into `staging`.
   - To publish, open a PR from `staging` → `main` and merge it with a **regular merge commit**. Never squash it. (The `main` ruleset only allows merge commits.)
3. **Always run `git pull --rebase origin staging` before starting work**, so Pages CMS edits are never overwritten.
4. **Always run `npm run check` before opening a PR.** It runs `validate:content`, `build`, `validate:build`, and `test:e2e`.
5. **Book covers are portrait (2:3).** Never crop them into landscape containers. Use `aspect-[2/3]` with `object-contain` or `object-cover` inside a 2:3 frame.
6. **Keep tests data-driven.** Tests read `src/data/*.json`. Never hardcode copy or item counts.
7. **Keep every file in `public/` under 25 MiB** (the Cloudflare limit).
8. **Handle file paths with spaces.** Pages CMS uploads can contain spaces in folder and file names, so `decodeURIComponent()` paths in validation scripts.
9. **Commits are authored as "Madison Barry"** with the GitHub noreply email. Do not add other personal names or emails to the repo.
