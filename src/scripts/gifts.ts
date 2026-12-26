// Sends a reader's answer to worker/index.js and shows the download buttons if it's right.
import { slugify } from '../lib/slugify';

interface GiftFile {
  name: string;
  size: number;
  url: string;
}

const sizeText = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

for (const list of document.querySelectorAll<HTMLElement>('[data-gifts]')) {
  const texts = JSON.parse(list.dataset.texts!);
  for (const card of list.querySelectorAll<HTMLElement>('[data-gift]')) {
    const form = card.querySelector('form')!;
    const input = form.querySelector('input')!;
    const button = form.querySelector('button')!;
    const status = card.querySelector<HTMLElement>('[data-status]')!;
    const hint = card.querySelector<HTMLElement>('[data-hint]');
    const buttonText = button.textContent;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = texts.checking;
      status.textContent = '';
      try {
        const res = await fetch('/api/gift', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ gift: form.dataset.folder, answer: input.value }),
        });
        const result = await res.json();
        if (result.status === 'open') {
          card.querySelector('[data-files]')!.replaceChildren(
            ...result.files.map((f: GiftFile) => {
              const a = document.createElement('a');
              a.href = f.url;
              a.download = f.name;
              a.className = 'btn btn-primary';
              a.dataset.goatcounterClick = `download-${slugify(f.name.replace(/\.[^.]+$/, ''))}`;
              const many = result.files.length > 1 ? `${f.name.replace(/\.[^.]+$/, '')} · ` : '';
              a.textContent = `${texts.download} · ${many}${sizeText(f.size)}`;
              return a;
            }),
          );
          // These links are new, so GoatCounter has to be told. If it hasn't loaded yet, it finds them itself.
          (window as { goatcounter?: { bind_events?: () => void } }).goatcounter?.bind_events?.();
          card.dataset.open = '';
          form.hidden = true;
          if (hint) hint.hidden = true;
          status.textContent = texts.unlocked;
          status.focus();
        } else if (result.status === 'wrong') {
          status.textContent = texts.wrong;
          if (hint) hint.hidden = false;
          input.select();
        } else {
          status.textContent = result.status === 'not-ready' ? texts.notReady : texts.error;
        }
      } catch {
        status.textContent = texts.error;
      }
      button.disabled = false;
      button.textContent = buttonText;
    });
  }
}
