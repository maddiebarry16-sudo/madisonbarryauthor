// Opens reader gifts. Everything else on the site is served as plain files.
//
// Gifts live in a private Cloudflare R2 bucket (the GIFTS binding in wrangler.jsonc), never in this public project:
//   <gift folder>/<answer>/<file>
// An answer folder can hold several right answers, separated by commas. Capitals, accents, punctuation and extra
// words around the answer don't matter.

/** "  Señor O'Brien! " -> "senor obrien" */
export const tidy = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Does the reader's answer contain one of the answers in the folder's name, as whole words? */
export function isRight(answer, answerFolder) {
  const given = ` ${tidy(String(answer).slice(0, 60))} `;
  return answerFolder
    .split(',')
    .map(tidy)
    .some((a) => a && given.includes(` ${a} `));
}

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

/** The files a right answer opens. null: the gift has no files yet. []: wrong answer. */
async function openGift(bucket, gift, answer) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(gift)) return null;
  const prefix = `${gift}/`;
  const files = (await bucket.list({ prefix })).objects
    .map((o) => ({ key: o.key, size: o.size, path: o.key.slice(prefix.length).split('/') }))
    .filter((f) => f.path.length === 2 && f.path[1]);
  if (!files.length) return null;
  return files.filter((f) => isRight(answer, f.path[0])).map((f) => ({ key: f.key, size: f.size, name: f.path[1] }));
}

async function handleGift(request, env) {
  if (!env.GIFTS) return json({ status: 'not-ready' });
  if (env.GIFT_LIMIT) {
    const { success } = await env.GIFT_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
    if (!success) return json({ status: 'slow-down' }, 429);
  }

  if (request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const gift = String(body?.gift ?? '');
    const answer = String(body?.answer ?? '');
    const files = await openGift(env.GIFTS, gift, answer);
    if (!files) return json({ status: 'not-ready' });
    if (!files.length) return json({ status: 'wrong' });
    return json({
      status: 'open',
      files: files.map(({ name, size }) => ({ name, size, url: `/api/gift?${new URLSearchParams({ gift, answer, file: name })}` })),
    });
  }

  if (request.method === 'GET') {
    const q = new URL(request.url).searchParams;
    const files = await openGift(env.GIFTS, q.get('gift') ?? '', q.get('answer') ?? '');
    const file = files?.find((f) => f.name === q.get('file'));
    const object = file && (await env.GIFTS.get(file.key));
    if (!object) return json({ status: 'wrong' }, 404);
    return new Response(object.body, {
      headers: {
        'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
        'Content-Length': String(object.size),
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
      },
    });
  }
  return json({ status: 'error' }, 405);
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/gift') return handleGift(request, env);
    return env.ASSETS.fetch(request);
  },
};
