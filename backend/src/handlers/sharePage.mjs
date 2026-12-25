import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { TREE_ID_RE } from '../lib/constants.mjs';
import { html, wrap } from '../lib/http.mjs';
import { getMeta } from '../lib/repo.mjs';

const s3 = new S3Client({});
const PAGE_TTL_MS = 60_000;
let cached = { body: null, at: 0 };

const escapeAttr = (s) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** index.html del bucket, con caché en memoria para no leer S3 en cada visita. */
async function loadIndexHtml() {
  if (cached.body && Date.now() - cached.at < PAGE_TTL_MS) return cached.body;
  const res = await s3.send(new GetObjectCommand({ Bucket: process.env.SITE_BUCKET, Key: 'index.html' }));
  cached = { body: await res.Body.transformToString('utf-8'), at: Date.now() };
  return cached.body;
}

export function ogTags({ title, description, url, image }) {
  const tags = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeAttr(title)}">`,
    `<meta property="og:description" content="${escapeAttr(description)}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
  ];
  if (url) tags.push(`<meta property="og:url" content="${escapeAttr(url)}">`);
  if (image) {
    tags.push(
      `<meta property="og:image" content="${escapeAttr(image)}">`,
      `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`,
      `<meta property="og:image:alt" content="Árbol de Navidad con adornos y mensajes secretos">`,
    );
  }
  return tags.join('\n    ');
}

export function injectMeta(page, { title, tags }) {
  return page
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeAttr(title)}</title>`)
    .replace(/<!--OG_TAGS-->[\s\S]*?<!--\/OG_TAGS-->/, () => tags);
}

/** Entrega la app con etiquetas Open Graph del árbol, para las vistas previas de WhatsApp. */
export const handler = wrap(async (event) => {
  const treeId = event.pathParameters?.treeId;
  const valid = typeof treeId === 'string' && treeId.length <= 40 && TREE_ID_RE.test(treeId);
  const meta = valid ? await getMeta(treeId) : null;

  const site = (process.env.SITE_URL || '').replace(/\/$/, '');
  const count = meta?.ornamentCount ?? 0;
  const title = meta
    ? count > 0
      ? `El árbol de ${meta.ownerName} ya tiene ${count} ${count === 1 ? 'mensaje secreto' : 'mensajes secretos'} 🎄`
      : `Deja un mensaje secreto en el árbol de ${meta.ownerName} 🎄`
    : 'Árbol Secreto 🎄';
  const description = 'Cuelga un mensaje secreto en el árbol. Se abre el 25 de diciembre.';
  const tags = ogTags({
    title,
    description,
    url: meta && site ? `${site}/t/${treeId}` : '',
    image: site ? `${site}/og.jpg` : '',
  });

  const page = injectMeta(await loadIndexHtml(), { title, tags });
  return html(meta ? 200 : 404, page, meta ? 'public, max-age=0, s-maxage=30' : 'public, max-age=0, s-maxage=10');
});
