import faq from '../data/faq.json';
import general from '../data/general.json';
import { linkClick } from './clicks';

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * FAQ text to HTML. Understands *italics*, [words](link), and [Name] on its own,
 * which links to the footer link with that name.
 * Pass the site address as `base` to get full addresses (for search engines).
 */
export function richText(text: string, base?: URL) {
  return escapeHtml(text)
    .replace(/\[([^\]]+)\](?:\(([^)\s]+)\))?/g, (whole, words: string, link?: string) => {
      const url = link ?? general.links.find((l) => escapeHtml(l.label) === words)?.url;
      if (!url) return link === undefined ? words : whole;
      const external = /^https:/.test(url);
      const href = base ? new URL(url, base).href : url;
      const click = !base && linkClick(url, words);
      return `<a href="${href}"${external ? ' target="_blank" rel="noopener"' : ''}${click ? ` data-goatcounter-click="${click}"` : ''}>${words}</a>`;
    })
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

export interface Photo {
  image?: string;
  caption?: string;
  alt?: string;
}
interface Question {
  question: string;
  answer: string;
  anchor: string;
  photos?: Photo[];
}

/** Groups with at least one finished question; blank ones are left out. */
export const faqGroups = faq.groups
  .map((g) => ({
    ...g,
    questions: ((g.questions ?? []) as Question[])
      .filter((q) => q.question && q.answer && q.anchor)
      .map((q) => ({ ...q, photos: (q.photos ?? []).filter((p) => p.image) })),
  }))
  .filter((g) => g.questions.length);

/** FAQPage structured data, from the same questions and answers shown on the page. */
export function faqStructuredData(base: URL) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqGroups.flatMap((g) =>
      g.questions.map((q) => ({
        '@type': 'Question',
        name: q.question.replace(/\*([^*]+)\*/g, '$1'),
        url: new URL(`/about/#${q.anchor}`, base).href,
        acceptedAnswer: { '@type': 'Answer', text: richText(q.answer, base) },
      })),
    ),
  };
}
