# Madison Barry Author Site — Agreed Plan

Last updated: 2026-12-17

## Goal
Replace the Wix site at madisonbarryauthor.com with a fast, $0/month static site that Madison can update herself through Pages CMS, with every change previewed on a staging URL before going live.

## Pages (v1)
| Page | Contents |
|---|---|
| **Home** | Big "Out Now" feature for **The Ritual** (Book 1 of *The Benjaminites*): cover, teaser, buy buttons. Then series/recent books as a cover grid, a short "Meet Madison" teaser, and the adults-only notice. |
| **Books** | Full catalog (20+ titles), grouped by series with reading order, then standalone novels, then short stories (split by word count). Sort by title, length or newest. Filter by series, length, setting, content notes, and "Hide books with". |
| **Start Here** | A five-question game that suggests a book from its tags and length. |
| **Book page (one per book)** | Cover (portrait, never cropped), title, series badge ("Book 3 of The Island Series"), status badges (Out Now / New / Kindle Unlimited), blurb, "Before you read" (length, setting, and content warnings and notes behind a button), buy buttons for any number of stores. |
| **Freebies** | Every free download (whole books first, then extras grouped by series), then gifts for readers, which open when the reader answers a question from the book. Both also show on their books' pages. |
| **About** | Bio, author photo, links to Amazon author page, Goodreads, Facebook, Instagram, TikTok, Medium, Literotica. Below that, "Ask Madison": the FAQ, at `/about/#faq` (short address `/faq/`). |
| **Footer (every page)** | Social and reading links, FAQ link, adults-only notice. |

Not included in v1: newsletter, events, contact form, blog. Any of these can be added later.

## Series
- The Benjaminites (new; The Ritual is Book 1)
- The Island Series (with suggested reading order, including crossovers and collections)
- The House Series (six books plus the complete collection)
- The Disciplinary Diversion Series (Kindle-exclusive shorts)
- Competing for Master (Kindle-exclusive short story series)
- Standalones: The Millionaire's Shackles, Cori's Submission, The Blue Room, Sold to the Ursans, In the Billionaire's Playroom. *Punished by the Priest* added December 2026.

## Stores
Each book gets its own list of buy links. Some books are Kindle-exclusive (Amazon + KU badge). Others are wide: Amazon, Apple Books, B&N, Kobo, Smashwords, and others.

## Look and feel
Dark and moody, building on the current site but more polished and lively: near-black backgrounds, deep red/oxblood accents, an elegant serif for titles, large uncropped covers, and subtle hover and fade-in effects. I'll show two or three style samples before the full build.

## Adult content
A quiet adults-only notice in the banner and footer. No 18+ entry screen. Content warnings and notes on each book, hidden until the reader taps to see them.

## Identity
Madison Barry is a pen name but not a secret. Use the pen name on the site and in commit history (with GitHub's noreply email). The legal name is fine on accounts where it's easier (billing, registrar), with free WHOIS privacy turned on.

## Domain and email
Status on 2026-12-17: **madisonbarryauthor.com serves the new site.**

**How it's set up now**
- **DNS is on Cloudflare.** The nameservers are `amanda.ns.cloudflare.com` and `drew.ns.cloudflare.com`, set at Wix.
- **madisonbarryauthor.com** is a *Custom domain* on the `madisonbarryauthor` Worker (Workers & Pages → madisonbarryauthor → Domains).
- **www.madisonbarryauthor.com** is a proxied CNAME to the main domain. A Redirect Rule called "www to main site" (Rules → Single Redirects) sends it to `https://madisonbarryauthor.com` with a 301, keeping the page path.
- **Always Use HTTPS** is on (SSL/TLS → Edge Certificates).
- **Removed during the move:** the old Wix records (three `A` records, `www` → cdn3.wixdns.net, `m.` → www155.wixdns.net) and `subscribe.` → landing.subscribepage.com, since there's no newsletter.

**Email (Google Workspace)**
- The mailbox is at Google. The subscription is **billed through Wix as a reseller** (Google Admin → Billing shows "Reseller pricing · wix").
- These records on Cloudflare must stay exactly as they are:
  - **5 MX records:** `aspmx.l.google.com` (10), `alt1.aspmx.l.google.com` (20), `alt2.aspmx.l.google.com` (30), `aspmx2.googlemail.com` (40), `aspmx3.googlemail.com` (50)
  - **SPF TXT:** `v=spf1 include:_spf.google.com ~all`
  - **TXT:** the `google-site-verification=…` record
- There's no DKIM signature yet. It's optional, and can be turned on later in Google Admin to help deliverability.
- Sending and receiving were tested after the move and both work.

**Still to do (not urgent)**
1. **Transfer the registration away from Wix** to Porkbun or Cloudflare Registrar, with WHOIS privacy on. It's still registered at Wix until Jul 5, 2028, and it's unassigned from the Wix site. To transfer: unlock it in Wix, get the transfer code, then start the transfer at the new registrar. The site and email keep working during the transfer.
2. **Decide on email billing:** keep the Workspace subscription through Wix, or switch it to direct Google billing.
3. **Cancel Wix Premium only after 1 and 2 are settled.** Watch its renewal date so it doesn't auto-renew.

## GitHub
The project is **public**, so it can use GitHub's free protection rules on `main`. No secrets are stored in it.

## Addresses
| What | Where |
|---|---|
| Live site | https://madisonbarryauthor.com (www redirects here) |
| Live site, backup address | https://madisonbarryauthor.maddiebarry16.workers.dev |
| Staging preview (check edits here) | https://staging-madisonbarryauthor.maddiebarry16.workers.dev |
| Feature-branch previews | `https://<branch-name>-madisonbarryauthor.maddiebarry16.workers.dev` (shown on each pull request) |
| GitHub project | https://github.com/maddiebarry16-sudo/madisonbarryauthor |
| Cloudflare project | Workers & Pages → `madisonbarryauthor` (Deployments tab → Rollback to undo a bad publish) |
| Cloudflare DNS and rules | Account home → `madisonbarryauthor.com` (DNS, Rules, SSL/TLS) |
| Domain registration (for now) | Wix → Domains → madisonbarryauthor.com |

## Tech (from handoff brief)
Astro 5 + Tailwind v4, Cloudflare Workers Static Assets, Pages CMS, GitHub Actions + Playwright checks, `staging` → `main` publishing with merge commits.
