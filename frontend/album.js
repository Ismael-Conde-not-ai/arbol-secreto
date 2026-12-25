'use strict';
// Álbum de Navidad en PDF (tamaño Carta, fondo claro). Se arma en el navegador del
// dueño con html2pdf.js, que se descarga solo al tocar el botón. Cada página se
// renderiza por separado: un único lienzo para todo el álbum superaría el límite de
// tamaño de canvas de Safari en iPhone.

const ALBUM_LIB = '/vendor/html2pdf.bundle.min.js';
const ALBUM_PAGE = { width: 816, height: 1050 }; // px a 96 ppp; Carta = 816 × 1056
const ALBUM_PER_PAGE = 6;

const ALBUM_CSS = `
.alb-page { position: relative; width: 816px; height: 1050px; background: #ffffff; overflow: hidden;
  font-family: 'Plus Jakarta Sans', sans-serif; color: #292524; }
.alb-frame { position: absolute; top: 22px; left: 22px; right: 22px; bottom: 22px; border-radius: 30px;
  background: #fffaf0; border: 2px solid #f2d58b; overflow: hidden; }
.alb-bulb { position: absolute; width: 11px; height: 11px; border-radius: 50%; }
.alb-bulb::before { content: ''; position: absolute; top: -4px; left: 3px; width: 5px; height: 4px; border-radius: 1px; background: #a3a3a3; }
.alb-snow { position: absolute; color: #e9c46a; opacity: 0.35; }
.alb-footer { position: absolute; left: 40px; right: 40px; bottom: 20px; display: flex; justify-content: space-between;
  font-size: 11.5px; font-weight: 600; color: #a8a29e; }
.alb-cover { position: absolute; top: 58px; left: 0; right: 0; display: flex; flex-direction: column; align-items: center; text-align: center; }
.alb-pill { display: inline-block; padding: 8px 18px; border-radius: 999px; background: #fef3c7; border: 1.5px solid #f2d58b;
  font-family: 'Outfit', sans-serif; font-weight: 700; font-size: 13px; letter-spacing: 3px; color: #92400e; }
.alb-title { font-family: 'Outfit', sans-serif; font-weight: 800; font-size: 50px; line-height: 1.1; color: #14532d;
  margin-top: 18px; max-width: 680px; }
.alb-title span { color: #b45309; }
.alb-welcome { margin-top: 16px; max-width: 560px; font-size: 17px; line-height: 1.5; font-style: italic; color: #57534e; }
.alb-medallion { position: relative; margin-top: 14px; width: 460px; height: 460px; border-radius: 50%;
  background: radial-gradient(circle, #fde9a8 0%, #fef3c7 45%, rgba(255, 250, 240, 0) 70%); }
.alb-tree { position: absolute; left: 50px; top: 22px; width: 360px; height: 405px; }
.alb-tree img { position: absolute; top: 0; left: 15px; width: 330px; height: 405px; }
.alb-orn { position: absolute; font-size: 30px; line-height: 1; transform: translate(-50%, -50%); }
.alb-stats { display: flex; gap: 16px; margin-top: 6px; }
.alb-stat { width: 190px; padding: 14px 10px; border-radius: 20px; background: #ffffff; border: 1.5px solid #f1e3bf; }
.alb-stat b { display: block; height: 40px; font-family: 'Outfit', sans-serif; font-weight: 800; font-size: 34px; line-height: 38px; color: #b45309; }
.alb-stat span { font-size: 13px; font-weight: 600; color: #78716c; }
.alb-thanks { margin-top: 22px; font-family: 'Outfit', sans-serif; font-weight: 700; font-size: 19px; color: #166534; }
.alb-golden { margin-top: 8px; font-size: 13px; font-weight: 700; color: #a16207; }
.alb-head { position: absolute; top: 52px; left: 40px; right: 40px; }
.alb-head-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 13px; font-weight: 700; color: #a16207; }
.alb-head-row b { font-family: 'Outfit', sans-serif; font-size: 15px; color: #166534; }
.alb-head h2 { margin-top: 6px; font-family: 'Outfit', sans-serif; font-weight: 800; font-size: 30px; color: #14532d; }
.alb-grid { position: absolute; top: 150px; left: 40px; right: 40px; height: 790px; display: grid;
  grid-template-columns: 1fr 1fr; grid-template-rows: repeat(3, 1fr); gap: 18px; }
.alb-card { display: flex; gap: 14px; padding: 20px; border-radius: 22px; background: #ffffff; border: 1.5px solid #f1e3bf;
  box-shadow: 0 4px 14px rgba(180, 140, 40, 0.08); overflow: hidden; }
.alb-card-side { display: flex; flex-direction: column; align-items: center; gap: 6px; flex-shrink: 0; }
.alb-emoji { width: 50px; height: 50px; border-radius: 50%; background: #fef3c7; text-align: center;
  font-size: 27px; line-height: 44px; } /* html2canvas baja los emojis; 44px los recentra */
.alb-num { font-size: 11px; font-weight: 700; color: #d6a548; }
.alb-card-body { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.alb-text { flex: 1; overflow: hidden; font-size: 15px; line-height: 1.55; color: #292524; white-space: pre-line; word-wrap: break-word; }
.alb-sign { margin-top: 10px; padding-top: 10px; border-top: 1.5px dashed #efdcae; }
.alb-sign b { display: block; font-size: 14px; font-weight: 700; color: #166534; }
.alb-sign b.anon { color: #7c2d12; }
.alb-sign i { display: block; margin-top: 2px; font-size: 12.5px; color: #a16207; }
`;

let albumLibPromise = null;
let albumBusy = false;
let albumFile = null;

function loadAlbumLib() {
    if (window.html2pdf) return Promise.resolve();
    if (!albumLibPromise) {
        albumLibPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = ALBUM_LIB;
            script.onload = () => resolve();
            script.onerror = () => { albumLibPromise = null; reject(new Error('lib')); };
            document.head.appendChild(script);
        });
    }
    return albumLibPromise;
}

function injectAlbumCss() {
    if (document.getElementById('album-css')) return;
    const style = document.createElement('style');
    style.id = 'album-css';
    style.textContent = ALBUM_CSS;
    document.head.appendChild(style);
}

// Las fuentes deben estar cargadas antes de dibujar, o el PDF sale con la tipografía por defecto.
function loadAlbumFonts() {
    if (!document.fonts) return Promise.resolve();
    const faces = ['800 50px Outfit', '700 19px Outfit', '600 13px "Plus Jakarta Sans"', '700 14px "Plus Jakarta Sans"', '400 15px "Plus Jakarta Sans"'];
    return Promise.all(faces.map(f => document.fonts.load(f).catch(() => null))).then(() => document.fonts.ready);
}

// El árbol se convierte a PNG: así html2canvas lo dibuja como una imagen más, sin
// depender de su soporte de SVG.
function albumTreeImage() {
    const W = 660, H = 810;
    const svg = generateTreeSVG(state.treeStyle, state.lightsColor, state.topper, false)
        .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" `);
    const svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = W;
                canvas.height = H;
                canvas.getContext('2d').drawImage(img, 0, 0, W, H);
                resolve(canvas.toDataURL('image/png'));
            } catch {
                resolve(svgUrl);
            }
        };
        img.onerror = () => resolve(null);
        img.src = svgUrl;
    });
}

function albumYear() {
    const t = Date.parse(state.unlockAt);
    return Number.isNaN(t) ? new Date().getFullYear() : new Date(t).getUTCFullYear();
}

function albumElement(html) {
    const wrap = document.createElement('div');
    wrap.innerHTML = html.trim();
    return wrap.firstElementChild;
}

function albumDecor(withSnow) {
    const colors = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899', '#facc15'];
    let html = '';
    for (let i = 0; i < 22; i++) {
        const x = 40 + i * 32;
        const y = 16 + Math.round(8 * Math.sin(i * 0.9));
        const c = colors[i % colors.length];
        html += `<span class="alb-bulb" style="left:${x}px;top:${y}px;background:${c};box-shadow:0 0 8px ${c};"></span>`;
    }
    if (withSnow) {
        [[60, 140, 22], [700, 120, 18], [92, 420, 16], [690, 380, 24], [70, 700, 20], [705, 690, 16], [140, 860, 14], [640, 850, 18]]
            .forEach(([x, y, s]) => { html += `<span class="alb-snow" style="left:${x}px;top:${y}px;font-size:${s}px;">❄</span>`; });
    }
    return html;
}

function albumFooter(page, total, year) {
    return `<div class="alb-footer"><span>Árbol Secreto · Navidad ${year}</span><span>Página ${page} de ${total}</span></div>`;
}

function buildAlbumPages(treeSrc) {
    const year = albumYear();
    const messages = state.ornaments.filter(o => !o.isGolden && o.text);
    const anonCount = messages.filter(o => o.anonymous).length;
    const freq = {};
    messages.forEach(o => { freq[o.emoji] = (freq[o.emoji] || 0) + 1; });
    const topEmoji = Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] || '🎄';

    const chunks = [];
    for (let i = 0; i < messages.length; i += ALBUM_PER_PAGE) chunks.push(messages.slice(i, i + ALBUM_PER_PAGE));
    const total = 1 + chunks.length;

    const ornamentsHtml = state.ornaments.map(o =>
        `<span class="alb-orn" style="left:${Number(o.x)}%;top:${Number(o.y)}%;">${esc(o.emoji)}</span>`).join('');

    const cover = `
        <div class="alb-page"><div class="alb-frame">
            ${albumDecor(true)}
            <div class="alb-cover">
                <div class="alb-pill">ÁRBOL SECRETO · NAVIDAD ${year}</div>
                <div class="alb-title">El árbol de <span>${esc(state.ownerName)}</span></div>
                <div class="alb-welcome">“${esc(state.welcomeMsg)}”</div>
                <div class="alb-medallion">
                    <div class="alb-tree">
                        ${treeSrc ? `<img src="${treeSrc}" alt="">` : ''}
                        ${ornamentsHtml}
                    </div>
                </div>
                <div class="alb-stats">
                    <div class="alb-stat"><b>${messages.length}</b><span>${messages.length === 1 ? 'mensaje recibido' : 'mensajes recibidos'}</span></div>
                    <div class="alb-stat"><b>${anonCount}</b><span>${anonCount === 1 ? 'anónimo' : 'anónimos'}</span></div>
                    <div class="alb-stat"><b>${esc(topEmoji)}</b><span>adorno favorito</span></div>
                </div>
                <div class="alb-thanks">${messages.length ? 'Gracias por llenar mi árbol de cariño ✨' : 'Mi árbol de Navidad ✨'}</div>
                ${state.hasGoldenSphere ? '<div class="alb-golden">🌟 Con la Esfera Dorada</div>' : ''}
            </div>
            ${albumFooter(1, total, year)}
        </div></div>`;

    const pages = [albumElement(cover)];
    let n = 0;
    chunks.forEach((chunk, idx) => {
        const from = idx * ALBUM_PER_PAGE + 1;
        const to = from + chunk.length - 1;
        const cards = chunk.map(o => {
            n++;
            const sign = o.anonymous
                ? `<b class="anon">🕵️ Anónimo</b>${o.hint ? `<i>Pista: ${esc(o.hint)}</i>` : ''}`
                : `<b>— ${esc(o.sender)}</b>`;
            return `
                <div class="alb-card">
                    <div class="alb-card-side"><div class="alb-emoji">${esc(o.emoji)}</div><div class="alb-num">#${n}</div></div>
                    <div class="alb-card-body">
                        <div class="alb-text">“${esc(o.text)}”</div>
                        <div class="alb-sign">${sign}</div>
                    </div>
                </div>`;
        }).join('');
        pages.push(albumElement(`
            <div class="alb-page"><div class="alb-frame">
                ${albumDecor(false)}
                <div class="alb-head">
                    <div class="alb-head-row"><b>El árbol de ${esc(state.ownerName)}</b><span>Mensajes ${from}–${to} de ${messages.length}</span></div>
                    <h2>💌 Mensajes de Navidad</h2>
                </div>
                <div class="alb-grid">${cards}</div>
                ${albumFooter(idx + 2, total, year)}
            </div></div>`));
    });
    return pages;
}

function albumFileName() {
    const slug = state.ownerName.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'mi-arbol';
    return `arbol-secreto-${slug}-${albumYear()}.pdf`;
}

async function renderAlbumPdf(pages) {
    const opt = {
        margin: 0,
        filename: albumFileName(),
        image: { type: 'jpeg', quality: 0.92 },
        html2canvas: { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true },
        jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait', compress: true },
        pagebreak: { mode: [] },
        enableLinks: false
    };
    let worker = window.html2pdf().set(opt).from(pages[0]).toContainer().toCanvas().toPdf();
    for (const page of pages.slice(1)) {
        worker = worker.get('pdf').then(pdf => { pdf.addPage(); })
            .from(page).toContainer().toCanvas().toPdf();
    }
    return worker.outputPdf('blob');
}

function setAlbumModal(stateName, info = {}) {
    const icon = document.getElementById('album-modal-icon');
    const title = document.getElementById('album-modal-title');
    const text = document.getElementById('album-modal-text');
    const actions = document.getElementById('album-modal-actions');
    const closeBtn = `<button onclick="closeModal('album-modal')" class="w-full py-2.5 rounded-2xl bg-white/10 text-white text-xs font-semibold hover:bg-white/20">Cerrar</button>`;

    if (stateName === 'loading') {
        icon.textContent = '⏳';
        title.textContent = 'Preparando tu álbum…';
        text.textContent = 'Estamos armando tu árbol y todos tus mensajes. Puede tardar unos segundos.';
        actions.innerHTML = '';
    } else if (stateName === 'ready') {
        const canShare = !!(navigator.canShare && navigator.canShare({ files: [albumFile] }));
        icon.textContent = '📄';
        title.textContent = '¡Tu álbum está listo!';
        text.innerHTML = `${info.pages} ${info.pages === 1 ? 'página' : 'páginas'} · tamaño Carta · ${info.sizeKb} KB.<br>`
            + 'Incluye todos tus mensajes: compártelo solo con quien quieras.<br>'
            + '<strong class="text-amber-200">Guárdalo en tu celular o en Drive: Árbol Secreto se apaga el ' + SHUTDOWN_LABEL + '.</strong><br>'
            + '<span class="text-amber-200/70">¿No se descarga? Abre tu enlace en Chrome o Safari.</span>';
        actions.innerHTML = `
            ${canShare ? `<button onclick="shareAlbum()" class="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 text-white font-display font-bold text-xs shadow-lg">📲 Guardar en Drive o enviar por WhatsApp</button>` : ''}
            <button onclick="saveAlbumFile()" class="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#07131e] font-display font-bold text-xs shadow-lg">⬇️ Descargar PDF</button>
            ${closeBtn}`;
    } else {
        icon.textContent = '😕';
        title.textContent = 'No pudimos crear el álbum';
        text.textContent = info.message || 'Revisa tu conexión e intenta de nuevo.';
        actions.innerHTML = `
            <button onclick="downloadAlbum()" class="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#07131e] font-display font-bold text-xs shadow-lg">Intentar de nuevo</button>
            ${closeBtn}`;
    }
}

async function downloadAlbum() {
    if (albumBusy || state.mode !== 'owner' || !state.isUnlocked) return;
    albumBusy = true;
    setAlbumModal('loading');
    openModal('album-modal');
    try {
        injectAlbumCss();
        const [, , treeSrc] = await Promise.all([loadAlbumLib(), loadAlbumFonts(), albumTreeImage()]);
        const pages = buildAlbumPages(treeSrc);
        const blob = await renderAlbumPdf(pages);
        albumFile = new File([blob], albumFileName(), { type: 'application/pdf' });
        setAlbumModal('ready', { pages: pages.length, sizeKb: Math.max(1, Math.round(blob.size / 1024)) });
    } catch (e) {
        console.error(e);
        setAlbumModal('error', {
            message: e && e.message === 'lib' ? 'Sin conexión: no se pudo cargar el generador de PDF.' : undefined
        });
    } finally {
        albumBusy = false;
    }
}

// Compartir necesita un toque reciente del usuario, por eso va en su propio botón
// y no al terminar de generar el PDF.
async function shareAlbum() {
    if (!albumFile) return;
    try {
        await navigator.share({ files: [albumFile], title: `Árbol de ${state.ownerName}` });
    } catch (e) {
        if (e && e.name === 'AbortError') return;
        saveAlbumFile();
    }
}

function saveAlbumFile() {
    if (!albumFile) return;
    const url = URL.createObjectURL(albumFile);
    const a = document.createElement('a');
    a.href = url;
    a.download = albumFile.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    showToast('📄 Álbum descargado');
}
