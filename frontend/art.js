// Dibujo del árbol, nieve y confeti. Extraído sin cambios del prototipo.
const lightPalettes = {
    calidas: ['#fde047', '#f59e0b', '#fef08a', '#fbbf24'],
    multi: ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#ec4899'],
    hielo: ['#e0f2fe', '#7dd3fc', '#38bdf8', '#ffffff'],
    pastel: ['#fbcfe8', '#fde68a', '#a7f3d0', '#ddd6fe']
};

// Genera el SVG del árbol según el estilo elegido
function generateTreeSVG(style = state.treeStyle, lights = state.lightsColor, topper = state.topper, compact = false) {
    const palette = lightPalettes[lights];
    const getColor = (i) => palette[i % palette.length];

    let topperSVG = '';
    if (topper === 'estrella') {
        // La posición va en el grupo exterior: el transform CSS de la animación reemplaza al atributo transform.
        topperSVG = `<g transform="translate(100, 26)"><g class="topper-glow">
            <polygon points="0,-16 4,-5 16,-5 6,2 10,13 0,6 -10,13 -6,2 -16,-5 -4,-5" fill="#f4c430" stroke="#fef08a" stroke-width="1.5"/>
        </g></g>`;
    } else if (topper === 'angel') {
        topperSVG = `<text x="100" y="34" font-size="28" text-anchor="middle" class="topper-glow">👼</text>`;
    } else {
        topperSVG = `<text x="100" y="34" font-size="28" text-anchor="middle" class="topper-glow">🎀</text>`;
    }

    let bodySVG = '';
    if (style === 'palmera') {
        bodySVG = `
            <path d="M92,235 Q85,175 100,115 Q106,175 110,235 Z" fill="#8b5a2b"/>
            <path d="M90,220 L108,218 M91,200 L107,198 M93,180 L106,178 M95,160 L104,158 M97,140 L103,138" stroke="#5c3a21" stroke-width="2" stroke-linecap="round"/>
            <path d="M100,115 Q55,95 25,135 Q65,120 100,122 Z" fill="#15803d"/>
            <path d="M100,115 Q145,95 175,135 Q135,120 100,122 Z" fill="#16a34a"/>
            <path d="M100,115 Q50,60 22,82 Q60,82 100,115 Z" fill="#22c55e"/>
            <path d="M100,115 Q150,60 178,82 Q140,82 100,115 Z" fill="#15803d"/>
            <path d="M100,115 Q75,45 55,48 Q82,65 100,115 Z" fill="#4ade80"/>
            <path d="M100,115 Q125,45 145,48 Q118,65 100,115 Z" fill="#22c55e"/>
        `;
    } else if (style === 'minimal') {
        bodySVG = `
            <rect x="92" y="210" width="16" height="28" rx="4" fill="#f4c430" opacity="0.5"/>
            <path d="M100,38 L30,208 L170,208 Z" fill="rgba(56, 189, 248, 0.08)" stroke="#38bdf8" stroke-width="2.8" stroke-linejoin="round" style="filter: drop-shadow(0 0 8px rgba(56,189,248,0.6));"/>
            <path d="M100,66 L48,195 L152,195 Z" fill="none" stroke="#f4c430" stroke-width="1.8" stroke-dasharray="5 5"/>
        `;
    } else if (style === 'pixel') {
        bodySVG = `
            <rect x="88" y="206" width="24" height="32" fill="#78350f"/>
            <rect x="88" y="42" width="24" height="20" fill="#22c55e"/>
            <rect x="72" y="62" width="56" height="22" fill="#16a34a"/>
            <rect x="56" y="84" width="88" height="24" fill="#22c55e"/>
            <rect x="64" y="108" width="72" height="20" fill="#15803d"/>
            <rect x="44" y="128" width="112" height="24" fill="#16a34a"/>
            <rect x="30" y="152" width="140" height="26" fill="#15803d"/>
            <rect x="18" y="178" width="164" height="28" fill="#14532d"/>
        `;
    } else {
        bodySVG = `
            <rect x="86" y="205" width="28" height="33" rx="5" fill="#5c3a21"/>
            <ellipse cx="100" cy="238" rx="48" ry="8" fill="rgba(0,0,0,0.35)"/>
            <path d="M100,115 L22,208 Q100,224 178,208 Z" fill="#14532d"/>
            <path d="M100,72 L40,158 Q100,174 160,158 Z" fill="#166534"/>
            <path d="M100,36 L60,108 Q100,122 140,108 Z" fill="#15803d"/>
        `;
    }

    const lightCoords = [
        [100, 62], [86, 86], [116, 84], [74, 114], [100, 118], [128, 112],
        [62, 146], [88, 148], [118, 144], [142, 148],
        [48, 182], [76, 186], [104, 182], [134, 186], [156, 180]
    ];
    const lightsSVG = lightCoords.map(([lx, ly], i) => `
        <circle class="light-dot" cx="${lx}" cy="${ly}" r="${compact ? 3.2 : 3.8}" fill="${getColor(i)}" style="color: ${getColor(i)};" />
    `).join('');

    const giftsSVG = compact ? '' : `
        <g transform="translate(52, 212)">
            <rect width="26" height="22" rx="3" fill="#e11d48"/>
            <rect x="11" width="4" height="22" fill="#fde047"/>
            <rect y="9" width="26" height="4" fill="#fde047"/>
        </g>
        <g transform="translate(124, 214)">
            <rect width="24" height="20" rx="3" fill="#2563eb"/>
            <rect x="10" width="4" height="20" fill="#f8fafc"/>
        </g>
    `;

    return `<svg viewBox="0 0 200 245" class="w-full h-full drop-shadow-2xl">
        ${bodySVG}
        ${lightsSVG}
        ${giftsSVG}
        ${topperSVG}
    </svg>`;
}

// Animación de Nieve en Canvas
function initSnow() {
    const canvas = document.getElementById('snowCanvas');
    const ctx = canvas.getContext('2d');
    let w, h, flakes = [];

    const resize = () => {
        w = canvas.width = window.innerWidth;
        h = canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    for (let i = 0; i < 45; i++) {
        flakes.push({
            x: Math.random() * w,
            y: Math.random() * h,
            r: Math.random() * 2.5 + 1,
            d: Math.random() * 0.8 + 0.3,
            drift: Math.random() * 0.5 - 0.25
        });
    }

    function draw() {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        flakes.forEach(f => {
            ctx.moveTo(f.x, f.y);
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            f.y += f.d;
            f.x += f.drift;
            if (f.y > h) { f.y = -5; f.x = Math.random() * w; }
            if (f.x > w) f.x = 0;
            if (f.x < 0) f.x = w;
        });
        ctx.fill();
        requestAnimationFrame(draw);
    }
    draw();
}

// Animación de Confeti festivo
function launchConfetti() {
    const canvas = document.getElementById('confettiCanvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.width = window.innerWidth;
    const h = canvas.height = window.innerHeight;
    const colors = ['#f4c430', '#ef4444', '#22c55e', '#38bdf8', '#f472b6', '#ffffff'];
    const pieces = Array.from({ length: 70 }, () => ({
        x: w / 2,
        y: h * 0.45,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 1) * 14 - 4,
        size: Math.random() * 6 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * 360,
        vr: (Math.random() - 0.5) * 12
    }));

    let frames = 0;
    function step() {
        ctx.clearRect(0, 0, w, h);
        pieces.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.32;
            p.rot += p.vr;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot * Math.PI / 180);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
            ctx.restore();
        });
        frames++;
        if (frames < 95) requestAnimationFrame(step);
        else ctx.clearRect(0, 0, w, h);
    }
    step();
}

