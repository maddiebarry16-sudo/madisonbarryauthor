// The Start Here game. Everything stays in the page: nothing is saved or sent anywhere.
import { suggest, type GameBook, type Suggestion } from '../lib/match';

const root = document.querySelector<HTMLElement>('[data-game]')!;
const texts = JSON.parse(root.dataset.texts!) as Record<string, string>;
const books = JSON.parse(document.querySelector('[data-books]')!.textContent!) as GameBook[];
const $ = <T extends HTMLElement>(s: string, from: ParentNode = root) => from.querySelector<T>(s)!;
const $$ = <T extends HTMLElement>(s: string, from: ParentNode = root) => [...from.querySelectorAll<T>(s)];
const screens = $$('[data-screen]');
const steps = $$('[data-step]');
const lengthOrder = JSON.parse(root.dataset.lengths!) as string[];
let at = 0;
let length: string | null = null;
let darkHides: string[] = [];

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);
const boxes = (step: HTMLElement) => $$<HTMLInputElement>('input', step);
const picked = (id: string) => boxes(steps.find((s) => s.dataset.step === id)!).filter((b) => b.checked).map((b) => b.value);

function show(name: string, focus: HTMLElement) {
  screens.forEach((s) => (s.hidden = s.dataset.screen !== name));
  focus.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function go(to: number) {
  at = to;
  steps.forEach((s, i) => (s.hidden = i !== at));
  $('[data-progress]').textContent = fill(texts.progress, { step: String(at + 1), total: String(steps.length) });
  $('[data-bar]').style.width = `${((at + 1) / steps.length) * 100}%`;
  show('quiz', $('h2', steps[at]));
}

function next() {
  if (at + 1 < steps.length) go(at + 1);
  else reveal();
}

function card(kind: 'card' | 'mini', s: Suggestion<GameBook>) {
  const t = document.querySelector(`[data-${kind}="${s.book.id}"]`)!;
  const el = t.firstElementChild!.cloneNode(true) as HTMLElement;
  if (s.note) {
    const note = $('[data-note]', el);
    note.textContent = fill(texts[s.note.kind], { book: s.book.title, start: s.note.start.title, series: s.book.seriesName });
    note.hidden = !note.textContent;
  }
  return el;
}

function reveal() {
  const found = suggest(books, { length, lengthOrder, darkHides, settings: picked('settings'), notes: picked('notes'), nos: picked('nos') });
  if (!found.length) return show('none', $('[data-screen="none"] h2'));
  $('[data-closest]').hidden = found[0].fits;
  $('[data-top]').replaceChildren(card('card', found[0]));
  $('[data-runners]').replaceChildren(...found.slice(1).map((s) => card('mini', s)));
  $('[data-runners-wrap]').hidden = found.length < 2;
  show('result', $('[data-screen="result"] h2'));
}

/** Keeps the Next button, and the pick limit, in step with what's ticked. */
function sync(step: HTMLElement) {
  const n = boxes(step).filter((b) => b.checked).length;
  const max = Number(step.dataset.max) || Infinity;
  boxes(step).forEach((b) => (b.disabled = !b.checked && n >= max));
  const button = step.querySelector<HTMLButtonElement>('[data-next]');
  if (button) button.disabled = !n;
}

function play() {
  length = null;
  darkHides = [];
  $$('[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  for (const s of steps) {
    boxes(s).forEach((b) => (b.checked = false));
    sync(s);
  }
  go(0);
}

for (const step of steps) {
  step.addEventListener('change', () => sync(step));
  step.querySelector('[data-next]')?.addEventListener('click', next);
  for (const b of $$('[data-choice], [data-any]', step)) {
    b.addEventListener('click', () => {
      if (step.dataset.step === 'length') length = b.dataset.choice ?? null;
      else if (step.dataset.step === 'dark') darkHides = b.dataset.choice!.split(' ').filter(Boolean);
      boxes(step).forEach((x) => (x.checked = false));
      sync(step);
      $$('[aria-pressed]', step).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      next();
    });
  }
}

$('[data-back]').addEventListener('click', () => (at ? go(at - 1) : show('intro', $('h1'))));
$('[data-loosen]').addEventListener('click', () => go(steps.length - 1));
$$('[data-again]').forEach((b) => b.addEventListener('click', play));
const start = $<HTMLButtonElement>('[data-start]');
start.addEventListener('click', play);
start.hidden = false;
