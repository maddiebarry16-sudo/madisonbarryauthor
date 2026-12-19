// Sorting and filtering on the Books page. The choices live in the address, so a view can be shared or bookmarked.
const form = document.querySelector<HTMLFormElement>('[data-filters]')!;
const views = {
  series: document.querySelector<HTMLElement>('[data-view="series"]')!,
  flat: document.querySelector<HTMLElement>('[data-view="flat"]')!,
};
const sections = [...document.querySelectorAll<HTMLElement>('[data-section]')];
const items = [...document.querySelectorAll<HTMLElement>('[data-item]')];
const flat = items.filter((i) => views.flat.contains(i));
const boxes = [...form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
const sort = form.querySelector<HTMLSelectElement>('select[name="sort"]')!;
const count = form.querySelector<HTMLElement>('[data-count]')!;
const clear = form.querySelector<HTMLButtonElement>('[data-clear]')!;
const empty = document.querySelector<HTMLElement>('[data-empty]')!;

const picked = (name: string) => boxes.filter((b) => b.name === name && b.checked).map((b) => b.value);

function matches(item: HTMLElement, f: Record<string, string[]>) {
  const tags = new Set(item.dataset.tags!.split(' '));
  return (
    (!f.ku.length || item.dataset.ku === '1') &&
    !f.hide.some((t) => tags.has(t)) &&
    f.want.every((t) => tags.has(`n.${t}`)) &&
    (!f.setting.length || f.setting.some((t) => tags.has(`s.${t}`))) &&
    (!f.length.length || f.length.includes(item.dataset.length!)) &&
    (!f.series.length || f.series.includes(item.dataset.series!))
  );
}

// Books with no word count or date go last, whichever way the list runs.
const by = (key: 'words' | 'date', dir: 1 | -1) => (a: HTMLElement, b: HTMLElement) => {
  const [x, y] = [a.dataset[key], b.dataset[key]];
  if (!x || !y) return Number(!x) - Number(!y);
  return (Number(x) - Number(y)) * dir;
};
const title = (a: HTMLElement, b: HTMLElement) => a.dataset.title!.localeCompare(b.dataset.title!);
const sorters: Record<string, (a: HTMLElement, b: HTMLElement) => number> = {
  title,
  shortest: by('words', 1),
  longest: by('words', -1),
  newest: by('date', -1),
};

function apply() {
  const f = Object.fromEntries(['hide', 'want', 'setting', 'length', 'series', 'ku'].map((n) => [n, picked(n)]));
  items.forEach((i) => (i.hidden = !matches(i, f)));
  sections.forEach((s) => (s.hidden = !s.querySelector('[data-item]:not([hidden])')));

  const sorter = sorters[sort.value];
  views.series.hidden = !!sorter;
  views.flat.hidden = !sorter;
  if (sorter) views.flat.append(...[...flat].sort((a, b) => sorter(a, b) || title(a, b)));

  const n = flat.filter((i) => !i.hidden).length;
  count.textContent = count.dataset.text!.replace('{count}', String(n)).replace('{total}', String(flat.length));
  empty.hidden = n > 0;
  for (const g of form.querySelectorAll<HTMLElement>('[data-group]')) {
    const c = f[g.dataset.group!].length;
    g.querySelector('[data-picked]')!.textContent = c ? g.dataset.pickedText!.replace('{count}', String(c)) : '';
  }
  clear.hidden = !sorter && Object.values(f).every((v) => !v.length);
  return f;
}

function save(f: Record<string, string[]>) {
  const parts = Object.entries(f).filter(([, v]) => v.length).map(([k, v]) => `${k}=${v.map(encodeURIComponent).join(',')}`);
  if (sorters[sort.value]) parts.unshift(`sort=${sort.value}`);
  history.replaceState(null, '', location.pathname + (parts.length ? `?${parts.join('&')}` : '') + location.hash);
}

function load() {
  const params = new URLSearchParams(location.search);
  for (const b of boxes) b.checked = (params.get(b.name) ?? '').split(',').includes(b.value);
  const s = params.get('sort') ?? '';
  sort.value = [...sort.options].some((o) => o.value === s) ? s : 'series';
  apply();
}

form.addEventListener('change', () => save(apply()));
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('reset', (e) => {
  e.preventDefault();
  boxes.forEach((b) => (b.checked = false));
  sort.value = 'series';
  save(apply());
  sort.focus();
});

const toggle = form.querySelector<HTMLButtonElement>('[data-panel-toggle]')!;
toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true';
  toggle.setAttribute('aria-expanded', String(open));
  form.querySelector('[data-panel]')!.classList.toggle('hidden', !open);
});

form.hidden = false;
load();
