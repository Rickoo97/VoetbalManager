import { CONFIG } from './config.js';

// Punten tussen de duizendtallen. Zelf doen, want toLocaleString kost op een telefoon bij het opstarten merkbaar tijd.
const dots = (n) => {
    const [whole, rest] = String(Math.round(Math.abs(n) * 1000) / 1000).split('.');
    return `${n < 0 ? '-' : ''}${whole.replace(/\B(?=(\d{3})+$)/g, '.')}${rest ? ',' + rest : ''}`;
};

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

export const UTILS = {
    rid: () => Math.random().toString(36).slice(2, 10),
    rand: (min, max) => Math.floor(Math.random() * (max - min + 1)) + min,
    
    choice: (arr) => {
        if (!arr || arr.length === 0) return "Onbekend";
        return arr[Math.floor(Math.random() * arr.length)];
    },
    
    fmtMoney: (n) => `${CONFIG.currency}\u00a0${dots(n)}`,
    // Kort, voor lijsten: € 2,3 mln / € 450k
    fmtShort: (n) => {
        const a = Math.abs(n), f = (v, d) => dots(Math.round(v * 10 ** d) / 10 ** d);
        return `${CONFIG.currency}\u00a0${a >= 999500 ? `${f(n / 1e6, a >= 1e7 ? 1 : 2)}\u00a0mln` : a >= 1000 ? `${f(Math.round(n / 1000), 0)}k` : f(n, 0)}`;
    },
    
    // Simpele fallback generator
    genName: () => {
        // Pakt gewoon een willekeurige naam uit de NL lijst als fallback
        // De echte logica zit nu in Engine.createPlayer
        const n = CONFIG.nations.NL; 
        return `${UTILS.choice(n.first)} ${UTILS.choice(n.last)}`;
    },

    genClubName: () => `${UTILS.choice(CONFIG.cities)} ${UTILS.choice(CONFIG.suffixes)}`,
    getLeagueName: (div) => div === 1 ? "Eredivisie" : (div === 2 ? "Keuken Kampioen Div" : `Divisie ${div}`),
    getLeagueShort: (div) => div === 1 ? "ERE" : (div === 2 ? "KKD" : `DIV ${div}`),

    // --- NIEUW: VISUELE GENERATORS ---

    // 1. Helper: Zet string om naar getal (voor consistente kleuren)
    hashString: (str) => {
        let hash = 0;
        for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
        return Math.abs(hash);
    },

    // Clubkleuren die vast bij een naam horen: rood, blauw, groen, geel, zwart, paars, oranje, wit, lichtblauw
    autoColors(name) {
        const colors = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#1f2937', '#a855f7', '#f97316', '#f3f4f6', '#06b6d4'];
        const hash = UTILS.hashString(name || 'Club');
        return { main: colors[hash % colors.length], sec: colors[(hash + 1) % colors.length] };
    },

    // De kleuren van een club: zelf gekozen (js/clubcolors.js) of anders die bij de naam. De keuze staat per
    // clubnaam in de save, zodat je oude club zijn kleuren houdt als je van baan wisselt.
    clubColors(name, chosen = window.Store?.state.clubColors) {
        const c = chosen?.[name], ok = h => /^#[0-9a-f]{6}$/i.test(h);
        return c && ok(c.main) && ok(c.sec) ? { main: c.main, sec: c.sec } : UTILS.autoColors(name);
    },

    // Clubkleur voor knoppen, menu en stadion, plus de andere clubkleur erbij. Zwart en wit vallen weg tegen
    // de achtergrond: dan gaat de tweede kleur voor. Donkere kleuren worden in het donkere thema iets lichter.
    clubAccent({ main, sec }, light) {
        const spread = h => { const c = rgb(h); return Math.max(...c) - Math.min(...c); };
        const pick = [main, sec].find(h => spread(h) >= 40 || (UTILS.lum(h) > 0.06 && UTILS.lum(h) < 0.8));
        if(pick) return { accent: UTILS.readable(pick, light), other: pick === main ? sec : main };
        const [dark, bright] = UTILS.lum(main) < UTILS.lum(sec) ? [main, sec] : [sec, main];
        return light ? { accent: '#1f2937', other: bright } : { accent: '#e5e7eb', other: dark };
    },

    // Helderheid van een kleur, van 0 (zwart) tot 1 (wit)
    lum(hex) {
        const [r, g, b] = rgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    },

    // Dezelfde kleur, maar zo nodig lichter (donker thema) of donkerder (licht thema), zodat hij opvalt op de achtergrond
    readable(hex, light) {
        const fits = h => light ? UTILS.lum(h) <= 0.6 : UTILS.lum(h) >= 0.15;
        if(fits(hex)) return hex;
        const c = rgb(hex).map(v => v / 255), hi = Math.max(...c), lo = Math.min(...c), d = hi - lo;
        const sat = d && d / (1 - Math.abs(hi + lo - 1));
        const hue = !d ? 0 : hi === c[0] ? (c[1] - c[2]) / d + 6 : hi === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
        let l = (hi + lo) / 2, out;
        do {
            l += light ? -0.02 : 0.02;
            out = '#' + [0, 8, 4].map(n => {
                const k = (n + hue * 2) % 12, v = l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
                return Math.round(v * 255).toString(16).padStart(2, '0');
            }).join('');
        } while(!fits(out));
        return out;
    },

    // 2. Club Badge Generator (HTML String)
    getClubBadge: (name, size = 30, { main, sec } = UTILS.clubColors(name)) => {
        const letter = name.substring(0, 1).toUpperCase();
        const onWhite = Math.max(UTILS.lum(main), UTILS.lum(sec)) > 0.7; // dan krijgt de witte letter een donkere rand

        return `
        <div class="club-badge${onWhite ? ' on-white' : ''}" style="
            width:${size}px; height:${size}px; 
            background: linear-gradient(135deg, ${main} 50%, ${sec} 50%);
            font-size:${size * 0.6}px;">
            ${letter}
        </div>`;
    },

    // 3. Speler Face Generator (Simpele Avatar)
    // Getekende avatar per speler (SVG). Vast uiterlijk op basis van het speler-id:
    // huidskleur, kapsel, haarkleur, baard, wenkbrauwen, ogen en mond. Oudere spelers
    // worden grijzer of kaler. opts.shirt = shirtkleur (clubkleur), opts.age = leeftijd.
    // Eerste argument mag een speler-object zijn (dan worden id en leeftijd daaruit gehaald).
    getPlayerFace: (idOrPlayer, size = 32, opts = {}) => {
        const isObj = idOrPlayer && typeof idOrPlayer === 'object';
        const id = String(isObj ? idOrPlayer.id : idOrPlayer);
        const age = opts.age ?? (isObj ? idOrPlayer.age : 25);
        const shirt = opts.shirt || (opts.club ? UTILS.clubColors(opts.club).main : '#475569');
        const h = (salt) => UTILS.hashString(id + salt);
        const pick = (arr, salt) => arr[h(salt) % arr.length];

        const skins = ['#f6d5b8', '#eec39a', '#e0ac69', '#c68642', '#a8693f', '#8d5524', '#5c3a21', '#f1c8a5'];
        const skin = pick(skins, 'skin');
        const shade = 'rgba(0,0,0,0.12)';
        let hairColors = ['#1f1a17', '#2b1d14', '#3b2417', '#5a3a22', '#8b5a2b', '#c9a15a', '#e2c27a', '#a0522d'];
        let hairColor = pick(hairColors, 'hcol');
        const old = age >= 33, veryOld = age >= 36;
        if(old && h('grey') % 100 < (veryOld ? 70 : 40)) hairColor = h('g2') % 2 ? '#9ca3af' : '#cbd5e1';
        let style = h('hair') % 9; // 0..8
        if(veryOld && h('bald') % 100 < 30) style = 8; // kaal
        if(age < 18 && style === 8) style = h('kid') % 8; // jeugd is nog niet kaal...

        // Kapsels (achter het hoofd = 'back', erover = 'front')
        let back = '', front = '';
        const cap = `<path d="M17 26 C15 7 49 7 47 26 C43 19 21 19 17 26 Z" fill="${hairColor}"/>`; // bedekt de schedel tot de haarlijn
        switch(style) {
            case 0: // kort geknipt
                front = cap; break;
            case 1: // zijscheiding
                front = `<path d="M16 27 C14 6 50 6 48 25 C44 18 34 16 26 20 C21 22 18 24 16 27 Z" fill="${hairColor}"/><path d="M25 13 C29 11 34 11 39 13" stroke="rgba(0,0,0,0.25)" stroke-width="1" fill="none"/>`; break;
            case 2: // krullen / afro
                back = `<circle cx="32" cy="21" r="19" fill="${hairColor}"/>`;
                front = cap; break;
            case 3: // kuif met opgeschoren zijkanten
                front = `<path d="M17 26 C15 7 49 7 47 26 C43 19 21 19 17 26 Z" fill="${hairColor}" opacity="0.45"/><path d="M19 22 C17 2 47 0 47 21 C42 12 27 11 21 19 Z" fill="${hairColor}"/>`; break;
            case 4: // hanenkam
                front = `<path d="M17 26 C15 7 49 7 47 26 C43 19 21 19 17 26 Z" fill="${hairColor}" opacity="0.35"/><path d="M28 21 C26 1 38 1 36 21 Z" fill="${hairColor}"/>`; break;
            case 5: // lang haar
                back = `<path d="M14 28 C12 6 52 6 50 28 L51 43 C47 41 46 35 46 31 L18 31 C18 35 17 41 13 43 Z" fill="${hairColor}"/>`;
                front = cap; break;
            case 6: // knotje
                back = `<circle cx="32" cy="7" r="5.5" fill="${hairColor}"/>`;
                front = cap; break;
            case 7: // korte krullen
                front = cap + [19, 24, 29, 35, 40, 45].map((x, i) => `<circle cx="${x}" cy="${14 + (i % 2) * 2 + (i === 0 || i === 5 ? 5 : 0)}" r="3.6" fill="${hairColor}"/>`).join(''); break;
            default: // kaal (met wat haar aan de zijkanten)
                front = `<path d="M17 30 C17 25 18 23 20 21 L20 30 Z M47 30 C47 25 46 23 44 21 L44 30 Z" fill="${hairColor}" opacity="0.8"/>`;
        }

        // Baard / stoppels
        const beardType = h('beard') % 10; // 0-1 volle baard, 2-3 stoppels, 4 snor
        let beard = '';
        if(beardType <= 1) beard = `<path d="M18 31 C18 46 26 50 32 50 C38 50 46 46 46 31 C44 40 40 42 32 42 C24 42 20 40 18 31 Z" fill="${hairColor}"/>`;
        else if(beardType <= 3) beard = `<path d="M19 33 C20 45 26 48 32 48 C38 48 44 45 45 33 C42 41 38 43 32 43 C26 43 22 41 19 33 Z" fill="${hairColor}" opacity="0.28"/>`;
        else if(beardType === 4) beard = `<path d="M26 39 C29 37 35 37 38 39 C35 40 29 40 26 39 Z" fill="${hairColor}"/>`;

        if(age < 18) beard = ''; // ...en heeft nog geen baard

        const browTilt = (h('brow') % 3) - 1; // -1 boos, 0 neutraal, 1 vrolijk
        const brows = `<path d="M22 ${27 + browTilt} L28 ${26 - browTilt}" stroke="${hairColor === '#cbd5e1' ? '#9ca3af' : hairColor}" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M36 ${26 - browTilt} L42 ${27 + browTilt}" stroke="${hairColor === '#cbd5e1' ? '#9ca3af' : hairColor}" stroke-width="1.8" stroke-linecap="round"/>`;
        const eyeR = 1.6 + (h('eye') % 3) * 0.2;
        const eyes = `<ellipse cx="25" cy="31" rx="${eyeR + 0.6}" ry="${eyeR}" fill="#fff"/><circle cx="25.3" cy="31.2" r="${eyeR * 0.7}" fill="#1f2937"/>
            <ellipse cx="39" cy="31" rx="${eyeR + 0.6}" ry="${eyeR}" fill="#fff"/><circle cx="39.3" cy="31.2" r="${eyeR * 0.7}" fill="#1f2937"/>`;
        const nose = `<path d="M32 32 C31 35 30 37 32 38" stroke="${shade}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
        const mouthType = h('mouth') % 4;
        const mouth = mouthType === 0 ? `<path d="M27 42 C30 45 34 45 37 42" stroke="#7c2d12" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
            : mouthType === 1 ? `<path d="M28 43 L36 43" stroke="#7c2d12" stroke-width="1.6" stroke-linecap="round"/>`
            : mouthType === 2 ? `<path d="M27 42 C30 46 34 46 37 42 Z" fill="#7c2d12"/><path d="M28.5 42.6 L35.5 42.6" stroke="#fff" stroke-width="1"/>`
            : `<path d="M28 43 C31 44 34 43 36 42" stroke="#7c2d12" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
        const wrinkles = old ? `<path d="M23 36 C24 37 25 37 26 36 M38 36 C39 37 40 37 41 36" stroke="${shade}" stroke-width="0.8" fill="none"/>` : '';

        const svg = `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
            <rect width="64" height="64" fill="rgba(148,163,184,0.18)"/>
            ${back}
            <path d="M6 64 C8 52 20 48 32 48 C44 48 56 52 58 64 Z" fill="${shirt}"/>
            <path d="M26 48 L32 55 L38 48" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="2"/>
            <rect x="27" y="40" width="10" height="10" rx="3" fill="${skin}"/>
            <ellipse cx="17" cy="32" rx="3" ry="4" fill="${skin}"/><ellipse cx="47" cy="32" rx="3" ry="4" fill="${skin}"/>
            <ellipse cx="32" cy="30" rx="15" ry="17" fill="${skin}"/>
            ${beard}${wrinkles}${eyes}${brows}${nose}${mouth}${front}
        </svg>`;
        return `<span class="player-face" style="width:${size}px; height:${size}px">${svg}</span>`;
    },

    escapeHtml(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    // Eerlijke shuffle (Fisher-Yates), geeft een nieuwe array terug
    shuffle(arr) {
        const a = [...(arr || [])];
        for(let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    },

    // Vormpijl achter een spelersnaam (vorm -3 t/m +3)
    formArrow(form) {
        const f = form || 0;
        if(f >= 2) return ` <span title="Topvorm (+${f})" style="color:#22c55e; font-size:12px">▲▲</span>`;
        if(f === 1) return ` <span title="Goede vorm (+1)" style="color:#22c55e; font-size:12px">▲</span>`;
        if(f === -1) return ` <span title="Matige vorm (-1)" style="color:#ef4444; font-size:12px">▼</span>`;
        if(f <= -2) return ` <span title="Slechte vorm (${f})" style="color:#ef4444; font-size:12px">▼▼</span>`;
        return "";
    }
};