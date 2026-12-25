'use strict';
// Lógica de la aplicación. Los datos viven en la API (/api); en el navegador solo se
// guarda la llave de dueño y el árbol propio (localStorage).

const STORAGE_KEY = 'arbol_secreto_v3';
const DEFAULT_WELCOME = '¡Decora mi arbolito y déjame un mensaje secreto para abrirlo en Navidad!';

let state = freshState();

function freshState() {
    return {
        mode: 'loading',          // loading | new | owner | visitor
        treeId: null,
        ownerToken: null,
        ownerName: '',
        welcomeMsg: DEFAULT_WELCOME,
        treeStyle: 'clasico',     // clasico | minimal | palmera | pixel
        lightsColor: 'calidas',   // calidas | multi | hielo | pastel
        topper: 'estrella',       // estrella | angel | mono
        hasGoldenSphere: false,
        ornaments: [],
        ornamentCount: 0,
        isUnlocked: false,        // lo decide el servidor
        unlockAt: null,
        selectedNewEmoji: '🔴',
        referrer: null
    };
}

// ------------------------------------------------------------------ Utilidades
// Todo texto escrito por usuarios se escapa antes de entrar a innerHTML.
function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}

function readStore() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
        return {};
    }
}
function writeStore(patch) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readStore(), ...patch }));
    } catch {}
}

class ApiError extends Error {
    constructor(status, code) {
        super(code);
        this.status = status;
        this.code = code;
    }
}

async function api(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers['x-owner-token'] = token;
    let res;
    try {
        res = await fetch(`/api${path}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined
        });
    } catch {
        throw new ApiError(0, 'network');
    }
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) throw new ApiError(res.status, data?.error || 'error');
    return data;
}

const ERROR_MESSAGES = {
    network: '📡 Sin conexión, intenta de nuevo',
    ownerName_required: '✍️ Escribe tu nombre',
    text_required: '✍️ Escribe un mensajito antes de colgarlo',
    tree_full: '🎄 Este árbol ya está lleno de adornos',
    conflict_retry: 'Intenta de nuevo en un momento',
    try_again: 'Intenta de nuevo en un momento'
};
function errorMessage(e) {
    if (e.status === 403 || e.status === 429) return '⏳ Demasiadas solicitudes, espera un momento';
    if (/_too_long$/.test(e.code)) return '✂️ Tu texto es demasiado largo';
    return ERROR_MESSAGES[e.code] || 'Algo salió mal, intenta de nuevo';
}

function setBusy(button, busy) {
    if (!button) return;
    button.disabled = busy;
    button.classList.toggle('opacity-60', busy);
}

function getDaysUntilUnlock() {
    const target = Date.parse(state.unlockAt);
    if (Number.isNaN(target)) return null;
    return Math.max(0, Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24)));
}

const shareUrl = () => `${location.origin}/t/${state.treeId}`;

// ------------------------------------------------------------------ Carga de datos
async function loadTree(treeId, { tab = 'tree' } = {}) {
    const store = readStore();
    const token = store.treeId === treeId ? store.ownerToken : null;
    let data;
    try {
        data = await api(`/trees/${treeId}`, { token });
    } catch (e) {
        if (e.status === 401 && token) {
            // Llave inválida: se descarta y el árbol se muestra como visitante.
            writeStore({ treeId: null, ownerToken: null });
            return loadTree(treeId, { tab });
        }
        if (e.status === 404) {
            if (store.treeId === treeId) writeStore({ treeId: null, ownerToken: null });
            history.replaceState(null, '', '/');
            showToast('Ese árbol no existe 🎄');
            enterNewMode();
            return;
        }
        showToast(errorMessage(e));
        return;
    }
    applyTree(data, token, tab);
}

function applyTree(data, token, tab) {
    state = {
        ...freshState(),
        mode: data.isOwner ? 'owner' : 'visitor',
        treeId: data.tree.id,
        ownerToken: data.isOwner ? token : null,
        ownerName: data.tree.ownerName,
        welcomeMsg: data.tree.welcomeMsg,
        treeStyle: data.tree.treeStyle,
        lightsColor: data.tree.lightsColor,
        topper: data.tree.topper,
        hasGoldenSphere: data.tree.hasGoldenSphere,
        ornaments: data.ornaments,
        ornamentCount: data.tree.ornamentCount,
        isUnlocked: data.unlocked,
        unlockAt: data.unlockAt,
        selectedNewEmoji: state.selectedNewEmoji
    };
    applyMode();
    switchTab(tab);
}

function enterNewMode() {
    state = { ...freshState(), mode: 'new', selectedNewEmoji: state.selectedNewEmoji };
    state.referrer = readStore().referrer || null;
    state.hasGoldenSphere = !!state.referrer;
    applyMode();
    switchTab('customize');
}

// Muestra u oculta controles según quién mira el árbol.
function applyMode() {
    const owner = state.mode === 'owner';
    const visitor = state.mode === 'visitor';
    document.getElementById('main-nav').classList.toggle('hidden', !owner);
    document.getElementById('header-key-btn').classList.toggle('hidden', !owner);
    document.getElementById('key-btn').classList.toggle('hidden', !owner);
    document.getElementById('recent-card').classList.toggle('hidden', !owner);
    document.getElementById('btn-create-own').classList.toggle('hidden', !visitor);
    document.getElementById('social-proof-banner').classList.toggle('hidden', state.mode === 'new');
    document.getElementById('save-tree-btn').textContent = state.mode === 'new' ? '🎄 Crear mi árbol' : 'Guardar cambios';
}

// ------------------------------------------------------------------ Vistas
function renderTreeView() {
    const count = state.ornamentCount;
    const owner = state.mode === 'owner';
    const days = getDaysUntilUnlock();
    document.getElementById('album-btn').classList.toggle('hidden', !(owner && state.isUnlocked));
    renderFarewellBanner(owner);

    document.getElementById('social-proof-text').textContent = count === 0
        ? `Sé el primero en dejar un mensaje secreto en el árbol de ${state.ownerName}`
        : `${count} ${count === 1 ? 'amigo ya dejó' : 'amigos ya dejaron'} un mensaje secreto en el árbol de ${state.ownerName}`;
    document.getElementById('display-owner-name').textContent = state.ownerName;
    document.getElementById('display-welcome-msg').textContent = state.welcomeMsg;
    document.getElementById('ornament-count-badge').textContent = `${count} ${count === 1 ? 'adorno' : 'adornos'}`;

    const lockBadge = document.getElementById('lock-icon-badge');
    const titleEl = document.getElementById('countdown-title');
    const subEl = document.getElementById('countdown-subtitle');
    const hintEl = document.getElementById('tree-tap-hint');
    const pillList = document.getElementById('status-pill-list');

    if (state.isUnlocked) {
        lockBadge.innerHTML = '🎉';
        lockBadge.className = 'w-10 h-10 rounded-2xl bg-emerald-400/25 text-emerald-300 flex items-center justify-center text-xl shrink-0';
        titleEl.textContent = '¡Es Navidad! Mensajes abiertos';
        titleEl.className = 'font-display font-bold text-sm text-emerald-300 leading-tight';
        subEl.textContent = owner ? 'Toca cada adorno para leer y responder' : 'Solo el dueño del árbol puede leerlos';
        hintEl.textContent = owner ? '¡Toca cualquier adorno para abrir y responder en tu Estado!' : 'Cuelga tu adorno para dejar un mensaje';
        pillList.textContent = 'Desbloqueado';
        pillList.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300';
    } else {
        lockBadge.innerHTML = '🔒';
        lockBadge.className = 'w-10 h-10 rounded-2xl bg-amber-400/20 text-amber-300 flex items-center justify-center text-xl shrink-0';
        titleEl.textContent = days === null
            ? 'Pronto es Navidad'
            : days === 0 ? '¡Hoy es Navidad!' : `Faltan ${days} ${days === 1 ? 'día' : 'días'} para Navidad`;
        titleEl.className = 'font-display font-bold text-sm text-amber-200 leading-tight';
        subEl.textContent = 'Los mensajes se abren el 25 de dic.';
        hintEl.textContent = owner ? 'Toca cualquier adorno para ver el candado o pista' : 'Cuelga tu adorno para dejar un mensaje secreto';
        pillList.textContent = 'Bloqueado';
        pillList.className = 'text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300';
    }

    document.getElementById('tree-svg-container').innerHTML = generateTreeSVG();

    const label = o => owner ? (o.anonymous ? 'Anónimo' : o.sender) : '';
    document.getElementById('ornaments-layer').innerHTML = state.ornaments.map(o => `
        <button onclick="openOrnamentMessage('${esc(o.id)}')"
            style="left: ${Number(o.x)}%; top: ${Number(o.y)}%; transform: translate(-50%, -50%);"
            class="ornament-btn absolute flex flex-col items-center focus:outline-none group"
            aria-label="${owner ? `Adorno de ${esc(label(o))}` : 'Adorno con mensaje secreto'}">
            <span class="text-3xl sm:text-[34px] drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)] leading-none">${esc(o.emoji)}</span>
            ${!state.isUnlocked ? `<span class="absolute -top-1 -right-1 text-[10px] bg-[#07131e] rounded-full px-1 border border-amber-300/60 shadow">🔒</span>` : ''}
            ${o.isGolden ? `<span class="absolute -bottom-1 text-[9px] bg-amber-400 text-[#07131e] rounded-full px-1.5 font-extrabold shadow">VIP</span>` : ''}
            ${owner ? `<span class="mt-0.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[9px] font-bold text-amber-100 opacity-0 group-hover:opacity-100 transition whitespace-nowrap pointer-events-none">${esc(label(o))}</span>` : ''}
        </button>
    `).join('');

    if (!owner) return;
    document.getElementById('recent-list').innerHTML = state.ornaments.slice().reverse().map(o => `
        <div onclick="openOrnamentMessage('${esc(o.id)}')" class="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer transition">
            <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-xl shrink-0">${esc(o.emoji)}</span>
                <div class="min-w-0">
                    <p class="text-xs font-bold text-white truncate">${o.anonymous ? '🕵️ Anónimo' : esc(o.sender)}</p>
                    <p class="text-[11px] text-amber-100/65 truncate">
                        ${state.isUnlocked ? esc(o.text) : (o.anonymous ? (o.hintUnlocked ? `Pista: ${esc(o.hint)}` : '🔒 Pista secreta bloqueada (FOMO)') : 'Mensaje secreto bajo llave')}
                    </p>
                </div>
            </div>
            <span class="text-xs shrink-0">${state.isUnlocked ? '💌' : '🔒'}</span>
        </div>
    `).join('');
}

// Cierre del servicio: 31 de enero de 2027, fin del día en Bolivia (UTC-4).
const SHUTDOWN_LABEL = '31 de enero';
const SHUTDOWN_AT = Date.parse('2027-02-01T04:00:00Z');

function daysUntilShutdown() {
    return Math.max(0, Math.ceil((SHUTDOWN_AT - Date.now()) / (1000 * 60 * 60 * 24)));
}

function renderFarewellBanner(owner) {
    const banner = document.getElementById('farewell-banner');
    const show = state.isUnlocked && (owner || state.mode === 'visitor');
    banner.classList.toggle('hidden', !show);
    if (!show) return;
    const days = daysUntilShutdown();
    const left = days <= 1 ? '¡Hoy es el último día!' : `Quedan ${days} días.`;
    document.getElementById('farewell-title').textContent = owner
        ? `Guarda tus mensajitos antes del ${SHUTDOWN_LABEL} 💌`
        : `Árbol Secreto se despide el ${SHUTDOWN_LABEL} 🎄`;
    document.getElementById('farewell-text').textContent = owner
        ? `Ese día Árbol Secreto se apaga y los árboles se borran. Descarga tu álbum en PDF con tu arbolito y todos tus mensajes para tenerlo siempre. ${left}`
        : `Si tienes tu propio arbolito, ábrelo con tu llave y descarga tus mensajes en PDF antes de esa fecha. ${left}`;
    document.getElementById('farewell-btn').classList.toggle('hidden', !owner);
}

function renderCustomizePreview() {
    document.getElementById('mini-tree-preview').innerHTML = generateTreeSVG(state.treeStyle, state.lightsColor, state.topper, true);
    document.getElementById('mini-preview-name').textContent = state.ownerName ? `Árbol de ${state.ownerName}` : 'Tu arbolito';
}

function renderCustomizeView() {
    document.getElementById('input-owner-name').value = state.ownerName;
    document.getElementById('input-welcome-msg').value = state.welcomeMsg;
    document.getElementById('golden-badge-notice').classList.toggle('hidden', !state.hasGoldenSphere);
    renderCustomizePreview();

    document.querySelectorAll('.cust-btn').forEach(btn => {
        const active = btn.dataset.style === state.treeStyle;
        btn.className = `cust-btn p-2.5 rounded-2xl border text-left transition flex items-center gap-2 text-xs font-semibold ${active ? 'bg-amber-400/25 border-amber-400 text-amber-200' : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'}`;
    });
    document.querySelectorAll('.lights-btn').forEach(btn => {
        const active = btn.dataset.lights === state.lightsColor;
        btn.className = `lights-btn p-2 rounded-2xl border flex flex-col items-center gap-1 text-[10px] font-bold ${active ? 'bg-amber-400/25 border-amber-400 text-amber-200' : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'}`;
    });
    document.querySelectorAll('.topper-btn').forEach(btn => {
        const active = btn.dataset.topper === state.topper;
        btn.className = `topper-btn p-2.5 rounded-2xl border text-center text-xs font-semibold ${active ? 'bg-amber-400/25 border-amber-400 text-amber-200' : 'bg-white/5 border-white/10 text-white/75 hover:bg-white/10'}`;
    });
}

function renderStoryView() {
    const total = state.ornaments.length;
    const anonCount = state.ornaments.filter(o => o.anonymous).length;

    const freq = {};
    state.ornaments.forEach(o => { freq[o.emoji] = (freq[o.emoji] || 0) + 1; });
    const topEmoji = Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] || '🔴';

    document.getElementById('story-title').textContent = `¡Feliz Navidad de parte de ${state.ownerName}!`;
    document.getElementById('story-tree-preview').innerHTML = generateTreeSVG(state.treeStyle, state.lightsColor, state.topper, true);

    document.getElementById('story-wrapped-stats').innerHTML = `
        <div class="bg-white/10 rounded-2xl p-2 border border-white/10">
            <p class="font-display font-extrabold text-base text-amber-300 leading-none">${total}</p>
            <p class="text-[9px] text-white/75 mt-1">Mensajes</p>
        </div>
        <div class="bg-white/10 rounded-2xl p-2 border border-white/10">
            <p class="font-display font-extrabold text-base text-emerald-300 leading-none">${anonCount}</p>
            <p class="text-[9px] text-white/75 mt-1">Anónimos</p>
        </div>
        <div class="bg-white/10 rounded-2xl p-2 border border-white/10">
            <p class="text-base leading-none">${esc(topEmoji)}</p>
            <p class="text-[9px] text-white/75 mt-1">Favorito</p>
        </div>
    `;
}

let currentTab = 'tree';
function switchTab(tab) {
    currentTab = tab;
    const views = { tree: 'view-tree', customize: 'view-customize', story: 'view-story' };
    Object.entries(views).forEach(([key, id]) => {
        document.getElementById(id).classList.toggle('hidden', key !== tab);
        const btn = document.getElementById(`tab-${key}`);
        if (key === tab) {
            btn.className = 'flex-1 py-2.5 px-3 rounded-full text-xs sm:text-sm font-bold transition-all bg-amber-400 text-[#07131e] shadow-md';
        } else {
            btn.className = 'flex-1 py-2.5 px-3 rounded-full text-xs sm:text-sm font-semibold transition-all text-amber-100/80 hover:text-white';
        }
    });
    if (tab === 'tree') renderTreeView();
    if (tab === 'customize') renderCustomizeView();
    if (tab === 'story') renderStoryView();
}

// ------------------------------------------------------------------ Personalización
function updateCustomizationFromInputs() {
    state.ownerName = document.getElementById('input-owner-name').value;
    state.welcomeMsg = document.getElementById('input-welcome-msg').value;
    renderCustomizePreview();
}
function setTreeStyle(style) { state.treeStyle = style; renderCustomizeView(); }
function setLightsColor(color) { state.lightsColor = color; renderCustomizeView(); }
function setTopper(topper) { state.topper = topper; renderCustomizeView(); }

async function saveAndGoToTree() {
    const ownerName = state.ownerName.trim();
    if (!ownerName) {
        showToast('✍️ Escribe tu nombre para crear el árbol');
        return;
    }
    const welcomeMsg = state.welcomeMsg.trim() || DEFAULT_WELCOME;
    const fields = { ownerName, welcomeMsg, treeStyle: state.treeStyle, lightsColor: state.lightsColor, topper: state.topper };
    const button = document.getElementById('save-tree-btn');
    setBusy(button, true);
    try {
        if (state.mode === 'new') {
            const created = await api('/trees', { method: 'POST', body: { ...fields, referrer: state.referrer || undefined } });
            writeStore({ treeId: created.treeId, ownerToken: created.ownerToken, referrer: null });
            history.pushState(null, '', `/t/${created.treeId}`);
            await loadTree(created.treeId);
            launchConfetti();
            showToast('🎄 ¡Árbol creado! Toca 🔑 y guarda tu llave');
        } else {
            await api(`/trees/${state.treeId}`, { method: 'PATCH', token: state.ownerToken, body: fields });
            await loadTree(state.treeId);
            showToast('¡Arbolito guardado! 🎄');
        }
    } catch (e) {
        showToast(errorMessage(e));
    } finally {
        setBusy(button, false);
    }
}

// ------------------------------------------------------------------ Mensajes
function openModal(id) {
    const modal = document.getElementById(id);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}
function closeModal(id) {
    const modal = document.getElementById(id);
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function openOrnamentMessage(id) {
    const o = state.ornaments.find(item => item.id === id);
    if (!o) return;

    document.getElementById('modal-ornament-emoji').textContent = o.emoji;
    const titleEl = document.getElementById('modal-msg-title');
    const senderEl = document.getElementById('modal-msg-sender');
    const textEl = document.getElementById('modal-msg-text');
    const actionsEl = document.getElementById('modal-msg-actions');
    const closeBtn = (label) => `<button onclick="closeModal('view-message-modal')" class="w-full py-2.5 rounded-2xl bg-white/10 text-white text-xs font-semibold hover:bg-white/20">${label}</button>`;

    if (state.mode !== 'owner') {
        titleEl.textContent = 'Mensaje secreto 🔒';
        senderEl.textContent = '';
        textEl.textContent = `Solo ${state.ownerName} podrá abrir este mensaje el 25 de diciembre.`;
        actionsEl.innerHTML = closeBtn('Cerrar');
    } else if (!state.isUnlocked) {
        titleEl.textContent = '¡Todavía no es Navidad!';
        senderEl.textContent = o.anonymous ? 'De: Alguien anónimo 🕵️' : `De: ${o.sender}`;

        if (o.anonymous && o.hintUnlocked) {
            textEl.innerHTML = `Podrás abrir este mensaje el <strong>25 de diciembre</strong>.<br><span class="text-amber-300 text-xs block mt-2">💡 Pista desbloqueada: "${esc(o.hint || 'Alguien que te aprecia mucho')}"</span>`;
            actionsEl.innerHTML = closeBtn('Esperar hasta Navidad');
        } else if (o.anonymous) {
            textEl.innerHTML = `Hay una <strong>pista secreta</strong> sobre quién te dejó este mensaje.<br><span class="text-amber-200/80 text-xs block mt-2">🔒 Bloqueada por ahora...</span>`;
            actionsEl.innerHTML = `
                <button onclick="unlockHintViaWhatsApp('${esc(o.id)}')" class="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 text-white font-display font-bold text-xs shadow-lg">
                    📲 Compartir en WhatsApp y desbloquear pista
                </button>
                ${closeBtn('Cerrar')}
            `;
        } else {
            textEl.innerHTML = `Podrás abrir este mensaje secreto el <strong>25 de diciembre</strong>. ¡La paciencia trae regalos! 🎁`;
            actionsEl.innerHTML = closeBtn('Esperar hasta Navidad');
        }
    } else {
        launchConfetti();
        titleEl.textContent = '¡Mensaje desbloqueado!';
        senderEl.textContent = o.anonymous
            ? `De: Anónimo 🕵️${o.hint ? ` · Pista: ${o.hint}` : ''}`
            : `De: ${o.sender}`;
        textEl.textContent = `"${o.text}"`;
        actionsEl.innerHTML = `
            <button onclick="openReplyCard('${esc(o.id)}')" class="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 text-white font-display font-bold text-xs shadow-lg">
                📲 Responder en mi Estado
            </button>
            ${closeBtn('Cerrar')}
        `;
    }
    openModal('view-message-modal');
}

// Mecánica FOMO: la pista se desbloquea al compartir el árbol por WhatsApp.
async function unlockHintViaWhatsApp(id) {
    // window.open debe ocurrir dentro del gesto del usuario, antes de cualquier await.
    openWhatsApp(`¡Mira mi arbolito secreto! 🎄🔒 Déjame un mensaje para el 25: ${shareUrl()}`);
    try {
        const res = await api(`/trees/${state.treeId}/ornaments/${id}/unlock-hint`, { method: 'POST', token: state.ownerToken });
        const o = state.ornaments.find(item => item.id === id);
        if (o) { o.hintUnlocked = true; o.hint = res.hint; }
        renderTreeView();
        openOrnamentMessage(id);
        showToast('🔓 ¡Pista secreta desbloqueada!');
    } catch (e) {
        showToast(errorMessage(e));
    }
}

function openReplyCard(id) {
    const o = state.ornaments.find(item => item.id === id);
    if (!o) return;
    closeModal('view-message-modal');
    document.getElementById('reply-card-emoji').textContent = o.emoji;
    document.getElementById('reply-card-sender').textContent = o.anonymous ? 'De: Alguien anónimo 🕵️' : `De: ${o.sender}`;
    document.getElementById('reply-card-text').textContent = `"${o.text}"`;
    document.getElementById('reply-card-owner').textContent = `Gracias por llenar el árbol de ${state.ownerName} ✨`;
    openModal('reply-card-modal');
}
function downloadReplyCardToast() {
    showToast('📲 ¡Tarjeta lista! Toma captura para subirla a tu Estado');
}

// ------------------------------------------------------------------ Colgar adornos
function openAddOrnamentModal() { openModal('add-ornament-modal'); }

function selectNewOrnament(emoji) {
    state.selectedNewEmoji = emoji;
    document.querySelectorAll('.pick-orn').forEach(btn => {
        btn.classList.toggle('border-amber-400', btn.dataset.emoji === emoji);
        btn.classList.toggle('border-transparent', btn.dataset.emoji !== emoji);
        btn.classList.toggle('bg-amber-400/20', btn.dataset.emoji === emoji);
    });
}
function toggleAnonInput() {
    const isAnon = document.getElementById('new-msg-anon').checked;
    document.getElementById('sender-name-group').classList.toggle('hidden', isAnon);
    document.getElementById('sender-hint-group').classList.toggle('hidden', !isAnon);
}

let submittingOrnament = false;
async function submitNewOrnament() {
    if (submittingOrnament) return;
    const text = document.getElementById('new-msg-text').value.trim();
    const anonymous = document.getElementById('new-msg-anon').checked;
    if (!text) {
        showToast('✍️ Escribe un mensajito antes de colgarlo');
        return;
    }
    const payload = {
        emoji: state.selectedNewEmoji,
        text,
        anonymous,
        sender: document.getElementById('new-msg-sender').value.trim() || undefined,
        hint: document.getElementById('new-msg-hint').value.trim() || undefined
    };

    const button = document.querySelector('#add-ornament-modal button[onclick="submitNewOrnament()"]');
    submittingOrnament = true;
    setBusy(button, true);
    try {
        const res = await api(`/trees/${state.treeId}/ornaments`, { method: 'POST', body: payload });
        document.getElementById('new-msg-text').value = '';
        document.getElementById('new-msg-sender').value = '';
        document.getElementById('new-msg-hint').value = '';
        closeModal('add-ornament-modal');
        launchConfetti();

        if (state.mode === 'owner') {
            await loadTree(state.treeId);
        } else {
            state.ornaments.push(res.ornament);
            state.ornamentCount = res.ornamentCount;
            renderTreeView();
            // Bucle de reciprocidad: solo a quien aún no tiene árbol propio.
            if (!readStore().treeId) {
                writeStore({ referrer: state.treeId });
                openModal('reciprocity-modal');
            }
        }
    } catch (e) {
        showToast(errorMessage(e));
    } finally {
        submittingOrnament = false;
        setBusy(button, false);
    }
}

// Recompensa del bucle viral: la Esfera Dorada llega al crear el árbol propio.
function claimGoldenSphereAndCreate() {
    closeModal('reciprocity-modal');
    history.pushState(null, '', '/');
    enterNewMode();
    showToast('🌟 Crea tu arbolito y gana la Esfera Dorada');
}

function goCreateOwn() {
    const own = readStore().treeId;
    if (own) {
        location.href = `/t/${own}`;
        return;
    }
    history.pushState(null, '', '/');
    enterNewMode();
}

// ------------------------------------------------------------------ Compartir
function copyTextFallback(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch {}
    document.body.removeChild(ta);
}

function openWhatsApp(text) {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

// Llave privada de dueño (sin login). Va en el fragmento (#k=), que el navegador
// no envía a servidores ni a registros de CloudFront.
function saveOwnerKeyWhatsApp() {
    if (state.mode !== 'owner') return;
    const url = `${shareUrl()}#k=${state.ownerToken}`;
    copyTextFallback(url);
    openWhatsApp(`🔑 Mi llave secreta de Árbol Secreto (no la compartas): ${url}`);
    showToast('🔑 Llave copiada: envíala a tu chat contigo mismo');
}

function shareOnWhatsApp() {
    const url = shareUrl();
    const text = state.mode === 'owner'
        ? `¡Decora mi arbolito y déjame un mensaje secreto para el 25! 🎄🔒 ${url}`
        : `Mira el árbol de ${state.ownerName} 🎄 ¡Déjale un mensaje secreto! ${url}`;
    copyTextFallback(text);
    openWhatsApp(text);
    showToast(`📲 Enlace de "Árbol de ${state.ownerName}" listo para WhatsApp`);
}
function shareStoryWhatsApp() {
    showToast('✨ Historia 9:16 lista para subir a tus Estados');
}

// ------------------------------------------------------------------ Toast
let toastTimer;
function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.remove('opacity-0', 'translate-y-4', 'pointer-events-none');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none');
    }, 3000);
}

// ------------------------------------------------------------------ Arranque
async function boot() {
    initSnow();

    const match = location.pathname.match(/^\/t\/([a-z0-9-]+)\/?$/);
    let treeId = match ? match[1] : null;

    // Llave de dueño en el enlace: /t/<id>#k=<token>
    const key = new URLSearchParams(location.hash.slice(1)).get('k');
    if (treeId && key) {
        writeStore({ treeId, ownerToken: key });
        history.replaceState(null, '', location.pathname);
    }

    const own = readStore().treeId;
    if (!treeId && own) {
        treeId = own;
        history.replaceState(null, '', `/t/${treeId}`);
    }

    if (treeId) await loadTree(treeId);
    else enterNewMode();
}

// El dueño ve adornos nuevos al volver a la pestaña (máx. una consulta cada 30 s).
let lastRefresh = Date.now();
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || state.mode !== 'owner' || currentTab !== 'tree') return;
    if (Date.now() - lastRefresh < 30000) return;
    lastRefresh = Date.now();
    loadTree(state.treeId, { tab: 'tree' });
});

window.addEventListener('popstate', () => { location.reload(); });
window.onload = boot;
