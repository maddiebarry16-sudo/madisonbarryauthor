// Names for GoatCounter click counts (the data-goatcounter-click attribute).
import general from '../data/general.json';
import { slugify } from './slugify';

const storeOf = (url: string, store = '') =>
  /amazon/i.test(store) || /^https?:\/\/([\w-]+\.)*(amazon\.[a-z.]+|a\.co|amzn\.to)(\/|$)/i.test(url)
    ? 'amazon'
    : /smashwords/i.test(store) || /^https?:\/\/([\w-]+\.)*smashwords\.com(\/|$)/i.test(url)
      ? 'smashwords'
      : undefined;

/** "/downloads/The House Timeline.pdf" -> "download-the-house-timeline" */
export const downloadClick = (file: string) => `download-${slugify(decodeURIComponent(file).split('/').pop()!.replace(/\.[^.]+$/, ''))}`;

/** "amazon-the-ritual". Nothing for other stores, which leaves the attribute off. */
export function storeClick(url: string, name: string, store?: string) {
  const s = storeOf(url, store);
  return s && `${s}-${name}`;
}

/** For links typed in Pages CMS, which could go anywhere. */
export function linkClick(url: string, words: string) {
  if (url.startsWith('/downloads/')) return downloadClick(url);
  return storeClick(url, general.links.some((l) => l.url === url) ? 'author-page' : slugify(words));
}
