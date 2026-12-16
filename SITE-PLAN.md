# Madison Barry Author Site — Agreed Plan

Last updated: 2026-12-15

## Goal
Replace the Wix site at madisonbarryauthor.com with a fast, $0/month static site that Madison can update herself through Pages CMS, with every change previewed on a staging URL before going live.

## Pages (v1)
| Page | Contents |
|---|---|
| **Home** | Big "Out Now" feature for **The Ritual** (Book 1 of *The Benjaminites*): cover, teaser, buy buttons. Then series/recent books as a cover grid, a short "Meet Madison" teaser, and the adults-only notice. |
| **Books** | Full catalog (20+ titles), grouped by series with reading order, then standalones. Filter by series. |
| **Book page (one per book)** | Cover (portrait, never cropped), title, series badge ("Book 3 of The Island Series"), status badges (Out Now / New / Kindle Unlimited), blurb, optional content note, buy buttons for any number of stores. |
| **About** | Bio, author photo, links to Amazon author page, Goodreads, Facebook, Instagram, TikTok, Medium, Literotica. |
| **Footer (every page)** | Social and reading links, adults-only notice. |

Not included in v1: newsletter, events, contact form, blog. Any of these can be added later.

## Series
- The Benjaminites (new; The Ritual is Book 1)
- The Island Series (with suggested reading order, including crossovers and collections)
- The House Series (six books plus the complete collection)
- The Disciplinary Diversion Series (Kindle-exclusive shorts)
- Competing for Master (Kindle-exclusive short story series)
- Standalones: The Millionaire's Shackles, Cori's Submission, The Blue Room, Sold to the Ursans, In the Billionaire's Playroom

## Stores
Each book gets its own list of buy links. Some books are Kindle-exclusive (Amazon + KU badge). Others are wide: Amazon, Apple Books, B&N, Kobo, Smashwords, and others.

## Look and feel
Dark and moody, building on the current site but more polished and lively: near-black backgrounds, deep red/oxblood accents, an elegant serif for titles, large uncropped covers, and subtle hover and fade-in effects. I'll show two or three style samples before the full build.

## Adult content
A quiet adults-only notice in the banner and footer. No 18+ entry screen. Optional content notes on each book.

## Identity
Madison Barry is a pen name but not a secret. Use the pen name on the site and in commit history (with GitHub's noreply email). The legal name is fine on accounts where it's easier (billing, registrar), with free WHOIS privacy turned on.

## Domain and email
- madisonbarryauthor.com was **bought through Wix** (renews Jul 5, 2028). Move it Wix → Porkbun → Cloudflare DNS, only after the new site is finished and tested on workers.dev.
- Domain email is probably **Google Workspace bought through Wix**. Before any domain change: save all MX/TXT records, and check how Workspace is billed so cancelling the Wix plan doesn't break email.

## GitHub
The project is **public**, so it can use GitHub's free protection rules on `main`. No secrets are stored in it.

## Addresses
| What | Where |
|---|---|
| Live site (until the domain moves) | https://madisonbarryauthor.maddiebarry16.workers.dev |
| Staging preview (check edits here) | https://staging-madisonbarryauthor.maddiebarry16.workers.dev |
| Feature-branch previews | `https://<branch-name>-madisonbarryauthor.maddiebarry16.workers.dev` (shown on each pull request) |
| GitHub project | https://github.com/maddiebarry16-sudo/madisonbarryauthor |
| Cloudflare project | Workers & Pages → `madisonbarryauthor` (Deployments tab → Rollback to undo a bad publish) |

## Tech (from handoff brief)
Astro 5 + Tailwind v4, Cloudflare Workers Static Assets, Pages CMS, GitHub Actions + Playwright checks, `staging` → `main` publishing with merge commits.
