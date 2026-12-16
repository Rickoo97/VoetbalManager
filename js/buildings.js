// Getekende faciliteiten: stadion, trainingscomplex en medisch gebouw, elk in 8 bouwfases.
// Alles is SVG die hier ter plekke wordt opgebouwd (geen plaatjes), dus het werkt offline
// en neemt de clubkleuren over. Een scène bestaat uit losse onderdelen met een vaste sleutel.
// Bij een upgrade worden de onderdelen van het oude en nieuwe level vergeleken: wat nieuw of
// veranderd is, komt uit de grond omhoog (zie .b-new in style.css).
import { UTILS } from './utils.js';

const VW = 400, VH = 260;
export const MAX_LEVEL = 8;

const STAGES = {
    stadium:  ['Dorpsveld', 'Eerste tribune', 'Twee tribunes', 'Vier tribunes', 'Overdekte tribunes', 'Gesloten stadion', 'Arena met twee ringen', 'Topstadion'],
    training: ['Trapveldje', 'Trainingsveld', 'Met jeugdveld', 'Kunstgras en lichtmasten', 'Met krachthonk', 'Trainingscentrum', 'Met indoorhal', 'Topsportcampus'],
    medical:  ['EHBO-post', 'Behandelkamer', 'Fysiopraktijk', 'Medisch gebouw', 'Met revalidatiezaal', 'Medisch centrum', 'Sportkliniek', 'Topkliniek met helikopter']
};

// --- KLEUR ---
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const shade = (c, k) => k >= 0 ? mix(c, '#ffffff', k) : mix(c, '#000000', -k);
const lum = h => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const esc = s => UTILS.escapeHtml(String(s ?? ''));

function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), a | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// --- SCÈNE: isometrische camera + tekengereedschap ---
// Wereld: x loopt naar rechtsonder, y naar linksonder, z omhoog.
class Scene {
    constructor({ cx, cy, sx = VW / 2, sy = VH / 2, s, elev, night, main, sec }) {
        const e = elev * Math.PI / 180;
        this.a = 0.7071 * s; this.b = 0.7071 * Math.sin(e) * s; this.c = Math.cos(e) * s; this.s = s;
        this.ox = sx - (cx - cy) * this.a; this.oy = sy - (cx + cy) * this.b;
        this.night = night; this.main = main; this.sec = sec;
        this.parts = [];
    }
    xy(x, y, z = 0) { return [this.ox + (x - y) * this.a, this.oy + (x + y) * this.b - z * this.c]; }
    p(x, y, z) { const [u, v] = this.xy(x, y, z); return `${+u.toFixed(1)} ${+v.toFixed(1)}`; }

    // 's Avonds (donker thema) wordt alles blauw en donker, behalve wat verlicht is (lit 0..1)
    tone(c, lit = 0) {
        if(!this.night || lit >= 1) return c;
        const [r, g, b] = rgb(c), k = lit;
        return hex([r * (0.45 + 0.55 * k), g * (0.51 + 0.49 * k), b * (0.66 + 0.34 * k)]);
    }
    add(key, depth, svg, at = null) { this.parts.push({ key, depth, svg, at }); }

    // pts: [[x,y,z], ...]; o: { lit, op, raw } (raw = kleur niet aanpassen)
    poly(pts, c, o = {}) {
        const f = o.raw ? c : this.tone(c, o.lit || 0);
        const seam = o.op ? ` fill-opacity="${o.op}"` : ` stroke="${f}" stroke-width=".4"`;
        return `<path d="M${pts.map(q => this.p(...q)).join('L')}Z" fill="${f}"${seam}/>`;
    }
    // Meerdere losse vlakken in één kleur: scheelt veel elementen
    polys(list, c, o = {}) {
        if(!list.length) return '';
        const f = o.raw ? c : this.tone(c, o.lit || 0);
        return `<path d="${list.map(pts => `M${pts.map(q => this.p(...q)).join('L')}Z`).join('')}" fill="${f}"${o.op ? ` fill-opacity="${o.op}"` : ''}/>`;
    }
    line(list, c, w, o = {}) {
        const f = o.raw ? c : this.tone(c, o.lit || 0);
        return `<path d="${list.map(pts => `M${pts.map(q => this.p(...q)).join('L')}`).join('')}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="${o.cap || 'round'}" stroke-linejoin="round"${o.op ? ` stroke-opacity="${o.op}"` : ''}/>`;
    }
    dots(list, c, w, o = {}) {
        if(!list.length) return '';
        const f = o.raw ? c : this.tone(c, o.lit || 0);
        return `<path d="${list.map(q => `M${this.p(...q)}h.01`).join('')}" stroke="${f}" stroke-width="${w}" stroke-linecap="round"${o.op ? ` stroke-opacity="${o.op}"` : ''}/>`;
    }
    ellipse(x, y, z, r, c, o = {}) {
        const [u, v] = this.xy(x, y, z), f = o.raw ? c : this.tone(c, o.lit || 0);
        return `<ellipse cx="${u.toFixed(1)}" cy="${v.toFixed(1)}" rx="${(r * this.a * 1.4142).toFixed(1)}" ry="${(r * this.b * 1.4142).toFixed(1)}" fill="${o.fill || f}"${o.op ? ` fill-opacity="${o.op}"` : ''}${o.stroke ? ` stroke="${this.tone(o.stroke, o.lit || 0)}" stroke-width="${o.sw || 1}"` : ''}/>`;
    }
    glow(x, y, z, r, op = 0.8) {
        if(!this.night) return '';
        const [u, v] = this.xy(x, y, z);
        return `<circle cx="${u.toFixed(1)}" cy="${v.toFixed(1)}" r="${r}" fill="url(#b-glow)" opacity="${op}"/>`;
    }
    shadow(x, y, w, d, len = 4) {
        return this.poly([[x, y, 0], [x + w, y, 0], [x + w + len, y + len * 0.2, 0], [x + w + len, y + d + len * 0.2, 0], [x + len, y + d + len * 0.2, 0], [x, y + d, 0]], '#0b1a12', { op: 0.22, raw: 1 });
    }
    // Blok met drie zichtbare vlakken: boven, links (y-kant) en rechts (x-kant)
    box(x, y, z, w, d, h, c, o = {}) {
        const X = x + w, Y = y + d, Z = z + h;
        return this.poly([[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]], o.left || c, o)
             + this.poly([[X, Y, z], [X, y, z], [X, y, Z], [X, Y, Z]], o.right || shade(c, -0.2), o)
             + this.poly([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], o.top || shade(c, 0.2), o);
    }
    // Rechthoek op een gevel. face 'y' = linkergevel (langs x), 'x' = rechtergevel (langs y)
    onFace(face, plane, t0, t1, z0, z1) {
        return face === 'y' ? [[t0, plane, z0], [t1, plane, z0], [t1, plane, z1], [t0, plane, z1]]
                            : [[plane, t0, z0], [plane, t1, z0], [plane, t1, z1], [plane, t0, z1]];
    }
    // Rijen ramen; 's avonds brandt in een deel daarvan licht
    windows(face, plane, t0, t1, z0, floors, fh, o = {}) {
        const w = o.w || 2.2, gap = o.gap || 1.4, n = Math.max(1, Math.floor((t1 - t0 + gap) / (w + gap)));
        const pad = ((t1 - t0) - (n * w + (n - 1) * gap)) / 2;
        const on = [], off = [], r = rng(UTILS.hashString(`${face}${plane}${t0}${t1}`));
        for(let f = 0; f < floors; f++) for(let i = 0; i < n; i++) {
            const a = t0 + pad + i * (w + gap), zb = z0 + f * fh + fh * (o.lo ?? 0.3);
            (r() < (o.on ?? 0.6) ? on : off).push(this.onFace(face, plane, a, a + w, zb, z0 + f * fh + fh * (o.hi ?? 0.8)));
        }
        const day = face === 'y' ? '#a9d4ee' : '#6fa3c4';
        return this.night ? this.polys(off, '#2c3e5c', { raw: 1 }) + this.polys(on, face === 'y' ? '#ffdf94' : '#f2c365', { raw: 1 })
                          : this.polys([...on, ...off], day);
    }
    // Tekst plat op een gevel, netjes passend gemaakt
    text(face, plane, tMid, zMid, str, size, maxW, c, o = {}) {
        const est = str.length * size * 0.5, fs = est > maxW ? Math.max(size * 0.55, size * maxW / est) : size;
        const O = face === 'y' ? this.xy(tMid, plane, zMid) : this.xy(plane, tMid, zMid);
        const u = face === 'y' ? [this.a, this.b] : [this.a, -this.b];
        const fit = str.length * fs * 0.5 > maxW ? ` textLength="${maxW}" lengthAdjust="spacingAndGlyphs"` : '';
        return `<text transform="matrix(${u[0].toFixed(3)} ${u[1].toFixed(3)} 0 ${this.c.toFixed(3)} ${O[0].toFixed(1)} ${O[1].toFixed(1)})" y="${(fs * 0.35).toFixed(2)}" font-size="${fs.toFixed(2)}"${fit} text-anchor="middle" font-family="'Barlow Condensed',sans-serif" font-weight="700" fill="${this.tone(c, o.lit ?? 1)}">${esc(str)}</text>`;
    }
    // Wit kruis op groen bord
    cross(face, plane, tMid, zMid, r, o = {}) {
        const q = (a0, a1, b0, b1) => this.onFace(face, plane, tMid + a0 * r, tMid + a1 * r, zMid + b0 * r, zMid + b1 * r);
        return this.poly(q(-1, 1, -1, 1), o.bg || '#0f9d6b', { lit: 1 }) + this.polys([q(-0.22, 0.22, -0.68, 0.68), q(-0.68, 0.68, -0.22, 0.22)], '#ffffff', { lit: 1 });
    }

    // --- AANKLEDING ---
    tree(x, y, r = 4, kind = 0) {
        const [u, v] = this.xy(x, y, 0), k = this.s, R = r * k;
        const g = [['#3f8a3c', '#57a64b', '#78c263'], ['#2f7a45', '#43955a', '#63b377'], ['#5b8f35', '#79ac45', '#9cc963']][kind % 3].map(c => this.tone(c));
        const f = n => n.toFixed(1);
        const sh = `<ellipse cx="${f(u + R * 0.5)}" cy="${f(v + R * 0.1)}" rx="${f(R * 1.05)}" ry="${f(R * 0.5)}" fill="#0b1a12" opacity=".22"/>`;
        const trunk = `<path d="M${f(u)} ${f(v)}v${f(-R * 0.9)}" stroke="${this.tone('#6b4a2f')}" stroke-width="${f(R * 0.28)}" stroke-linecap="round"/>`;
        if(kind === 1) { // naaldboom
            const tier = (y0, w, h, c) => `<path d="M${f(u - w)} ${f(v - y0)}Q${f(u)} ${f(v - y0 + w * 0.5)} ${f(u + w)} ${f(v - y0)}L${f(u)} ${f(v - y0 - h)}Z" fill="${c}"/>`;
            return sh + trunk + tier(R * 0.45, R * 0.95, R * 1.5, g[0]) + tier(R * 1.15, R * 0.75, R * 1.35, g[1]) + tier(R * 1.85, R * 0.5, R * 1.1, g[2]);
        }
        return sh + trunk + `<circle cx="${f(u)}" cy="${f(v - R * 1.45)}" r="${f(R)}" fill="${g[0]}"/><circle cx="${f(u - R * 0.2)}" cy="${f(v - R * 1.65)}" r="${f(R * 0.76)}" fill="${g[1]}"/><circle cx="${f(u - R * 0.36)}" cy="${f(v - R * 1.9)}" r="${f(R * 0.42)}" fill="${g[2]}"/>`;
    }
    person(x, y, c, o = {}) {
        const [u, v] = this.xy(x, y, o.z || 0), h = (o.h || 2.9) * this.s, f = n => n.toFixed(1);
        const lit = o.lit || 0;
        return `<ellipse cx="${f(u + h * 0.15)}" cy="${f(v)}" rx="${f(h * 0.32)}" ry="${f(h * 0.14)}" fill="#0b1a12" opacity=".28"/>`
            + `<path d="M${f(u)} ${f(v - h * 0.08)}v${f(-h * 0.3)}" stroke="${this.tone('#26303f', lit)}" stroke-width="${f(h * 0.26)}" stroke-linecap="round"/>`
            + `<path d="M${f(u)} ${f(v - h * 0.42)}v${f(-h * 0.2)}" stroke="${this.tone(c, lit)}" stroke-width="${f(h * 0.36)}" stroke-linecap="round"/>`
            + `<circle cx="${f(u)}" cy="${f(v - h * 0.88)}" r="${f(h * 0.16)}" fill="${this.tone(['#eec39a', '#8d5524', '#f1c8a5'][Math.floor(Math.abs(x * 7 + y * 3)) % 3], lit)}"/>`;
    }
    // dir 'x': auto staat langs de x-as, anders langs de y-as
    car(x, y, c, dir = 'y', len = 7) {
        const w = dir === 'x' ? len : 3.4, d = dir === 'x' ? 3.4 : len;
        const ix = dir === 'x' ? len * 0.22 : 0.4, iy = dir === 'x' ? 0.4 : len * 0.22;
        return this.shadow(x, y, w, d, 1.2) + this.box(x, y, 0.5, w, d, 1.4, c)
            + this.box(x + ix, y + iy, 1.9, w - ix * 2, d - iy * 2, 1.2, '#31455e', { top: shade(c, 0.12) });
    }
    mast(x, y, h, o = {}) {
        const w = o.w || 5, r = o.rows || 2, lamps = [];
        for(let i = 0; i < r; i++) for(let j = 0; j < 4; j++) lamps.push([x - w / 2 + (j + 0.5) * w / 4, y + w / 2 - (j + 0.5) * w / 4, h + 0.9 + i * 1.6]);
        const bg = [[x - w / 2, y + w / 2, h], [x + w / 2, y - w / 2, h], [x + w / 2, y - w / 2, h + r * 1.6 + 0.3], [x - w / 2, y + w / 2, h + r * 1.6 + 0.3]];
        return this.line([[[x, y, 0], [x, y, h + 1]]], '#8b97a6', o.lw || 1.6, { lit: 0.35 }) + this.poly(bg, '#4a5667', { lit: 0.3 })
            + this.dots(lamps, '#fff7d6', 1.7 * this.s * 0.75, { raw: 1 }) + this.glow(x, y, h + r, o.glow || 20);
    }
    flag(x, y, h, c, c2) {
        const [u, v] = this.xy(x, y, h), f = n => n.toFixed(1), w = 7.5 * this.s, k = 4.2 * this.s;
        return this.line([[[x, y, 0], [x, y, h]]], '#d5dce5', 1, { lit: 0.4 })
            + `<path d="M${f(u)} ${f(v)}q${f(w * 0.3)} ${f(-k * 0.3)} ${f(w * 0.55)} 0t${f(w * 0.45)} 0v${f(k * 0.5)}q${f(-w * 0.2)} ${f(k * 0.25)} ${f(-w * 0.45)} 0t${f(-w * 0.55)} 0z" fill="${this.tone(c, 0.5)}"/><path d="M${f(u)} ${f(v + k * 0.5)}q${f(w * 0.3)} ${f(-k * 0.3)} ${f(w * 0.55)} 0t${f(w * 0.45)} 0v${f(k * 0.5)}q${f(-w * 0.2)} ${f(k * 0.25)} ${f(-w * 0.45)} 0t${f(-w * 0.55)} 0z" fill="${this.tone(c2, 0.5)}"/>`;
    }
    goal(x, y0, y1, dir, lit = 0, h = 4) { // doel op lijn x; dir = kant van het net (-1 of 1)
        const b = x + dir * 3;
        return this.poly([[x, y0, h], [x, y1, h], [b, y1, 0], [b, y0, 0]], '#ffffff', { op: 0.25, lit })
            + this.line([[[x, y0, 0], [x, y0, h], [x, y1, h], [x, y1, 0]]], '#ffffff', 1.3, { lit })
            + this.line([[[x, y0, h], [b, y0, 0], [b, y1, 0], [x, y1, h]]], '#ffffff', 0.5, { lit, op: 0.7 });
    }
    // Voetbalveld met maaibanen en lijnen
    pitch(x, y, w, d, o = {}) {
        const lit = o.lit || 0, g = o.color || '#4fa34a', n = o.stripes || 10;
        let s = this.poly([[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]], g, { lit });
        const alt = [];
        for(let i = 0; i < n; i += 2) alt.push([[x + w * i / n, y, 0], [x + w * (i + 1) / n, y, 0], [x + w * (i + 1) / n, y + d, 0], [x + w * i / n, y + d, 0]]);
        s += this.polys(alt, shade(g, o.contrast ?? 0.09), { lit });
        if(o.lines === false) return s;
        const m = o.margin ?? 2, X0 = x + m, X1 = x + w - m, Y0 = y + m, Y1 = y + d - m, cy = y + d / 2, cx = x + w / 2, W = X1 - X0, D = Y1 - Y0;
        const boxL = (px, dir, len, half) => [[px, cy - half, 0], [px + dir * len, cy - half, 0], [px + dir * len, cy + half, 0], [px, cy + half, 0]];
        const L = [[[X0, Y0, 0], [X1, Y0, 0], [X1, Y1, 0], [X0, Y1, 0], [X0, Y0, 0]], [[cx, Y0, 0], [cx, Y1, 0]],
            boxL(X0, 1, W * 0.15, D * 0.29), boxL(X1, -1, W * 0.15, D * 0.29), boxL(X0, 1, W * 0.055, D * 0.14), boxL(X1, -1, W * 0.055, D * 0.14)];
        const circ = []; for(let i = 0; i <= 24; i++) circ.push([cx + Math.cos(i / 12 * Math.PI) * D * 0.145, cy + Math.sin(i / 12 * Math.PI) * D * 0.145, 0]);
        L.push(circ);
        return s + this.line(L, '#ffffff', o.lw || 0.9, { lit, op: o.lineOp || 0.85 }) + this.dots([[cx, cy, 0]], '#ffffff', 1.6, { lit });
    }
    // Vlak gebouw met verdiepingen, ramen, plint en dakrand
    building(x, y, w, d, floors, fh, o = {}) {
        const c = o.wall || '#e8ecf1', h = floors * fh, X = x + w, Y = y + d, z = o.z || 0;
        let s = (z ? '' : this.shadow(x, y, w, d, Math.min(9, 2 + h * 0.3))) + this.box(x, y, z, w, d, h, c);
        if(o.glass) { // glazen gevel met stijlen
            const g = this.night ? '#ffe2a0' : '#9fd0ea', g2 = this.night ? '#eec06a' : '#6aa5c9', raw = { raw: this.night ? 1 : 0 };
            s += this.poly(this.onFace('y', Y, x + 1, X - 1, z + 1, z + h - 1.2), g, raw) + this.poly(this.onFace('x', X, y + 1, Y - 1, z + 1, z + h - 1.2), g2, raw);
            const ln = [];
            for(let t = x + 1; t <= X - 0.9; t += o.mullion || 3) ln.push([[t, Y, z + 1], [t, Y, z + h - 1.2]]);
            for(let t = y + 1; t <= Y - 0.9; t += o.mullion || 3) ln.push([[X, t, z + 1], [X, t, z + h - 1.2]]);
            for(let f = 1; f < floors; f++) ln.push([[x, Y, z + f * fh], [X, Y, z + f * fh], [X, y, z + f * fh]]);
            s += this.line(ln, c, 0.8, { lit: 0.2 });
        } else if(!o.blind) {
            s += this.windows('y', Y, x + 1.2, X - 1.2, z, floors, fh, o.win) + this.windows('x', X, y + 1.2, Y - 1.2, z, floors, fh, o.win);
        }
        if(o.band) { // gekleurde dakrand
            const bh = o.bandH || 1.4;
            s += this.poly(this.onFace('y', Y, x, X, z + h - bh, z + h + 0.5), o.band, { lit: 0.35 }) + this.poly(this.onFace('x', X, y, Y, z + h - bh, z + h + 0.5), shade(o.band, -0.2), { lit: 0.35 });
        }
        // verdiept dak
        s += this.poly([[x, y, z + h + 0.5], [X, y, z + h + 0.5], [X, Y, z + h + 0.5], [x, Y, z + h + 0.5]], shade(c, 0.25))
           + this.poly([[x + 1, y + 1, z + h + 0.5], [X - 0.7, y + 1, z + h + 0.5], [X - 0.7, Y - 0.7, z + h + 0.5], [x + 1, Y - 0.7, z + h + 0.5]], o.roof || '#aab4c0');
        return s;
    }
    door(face, plane, t, w = 3, h = 4.2, c = '#33475f') {
        return this.poly(this.onFace(face, plane, t - w / 2 - 0.4, t + w / 2 + 0.4, 0, h + 0.4), '#f4f6f8', { lit: 0.3 })
            + this.poly(this.onFace(face, plane, t - w / 2, t + w / 2, 0, h), this.night ? '#ffd98a' : c, { raw: this.night ? 1 : 0 });
    }
    solar(x, y, z, nx, ny) {
        const l = [];
        for(let i = 0; i < nx; i++) for(let j = 0; j < ny; j++) l.push([[x + i * 4, y + j * 3.4, z], [x + i * 4 + 3.4, y + j * 3.4, z], [x + i * 4 + 3.4, y + j * 3.4 + 2.6, z + 0.8], [x + i * 4, y + j * 3.4 + 2.6, z + 0.8]]);
        return this.polys(l, '#2d5a8c');
    }
    airco(x, y, z) { return this.box(x, y, z, 4, 3, 2, '#cdd5de') + this.ellipse(x + 2, y + 1.5, z + 2.05, 1, '#7d8894'); }
    strip(x, y, w, d, c, o) { return this.poly([[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]], c, o); }
}

// Gras, weg, stoep en bomen rondom: zelfde basis voor elke scène
function ground(sc, o) {
    const g = sc.tone(o.grass || '#79b45c');
    let s = `<rect width="${VW}" height="${VH}" fill="${g}"/>`;
    const r = rng(o.seed || 5), tuft = [], tuft2 = [];
    for(let i = 0; i < 90; i++) {
        const u = r() * VW, v = r() * VH;
        (i % 2 ? tuft : tuft2).push(`M${u.toFixed(0)} ${v.toFixed(0)}h${(3 + r() * 9).toFixed(0)}`);
    }
    s += `<path d="${tuft.join('')}" stroke="${sc.tone('#8cc56c')}" stroke-width="2.4" stroke-linecap="round" opacity=".55"/><path d="${tuft2.join('')}" stroke="${sc.tone('#69a44f')}" stroke-width="2.4" stroke-linecap="round" opacity=".5"/>`;
    return s;
}
function road(sc, y, w = 13) { // weg langs de voorkant (evenwijdig aan x)
    const dash = [];
    for(let x = -200; x < 300; x += 9) dash.push([[x, y + w / 2, 0], [x + 4.5, y + w / 2, 0]]);
    return sc.strip(-200, y - 4, 500, w + 8, '#cbd0d3') + sc.strip(-200, y, 500, w, '#5c6570') + sc.line(dash, '#f1f3f5', 1, { op: 0.8, cap: 'butt' });
}
// Vast bos rond het terrein; free(x, y) zegt waar bomen mogen staan (nooit op bouwgrond van een later level)
function forest(sc, seed, step, size, free) {
    const r = rng(seed), list = [];
    for(let v = -10; v < VH + 24; v += step * 0.72) for(let u = -10; u < VW + 20; u += step) {
        const pu = u + (r() - 0.5) * step * 0.9, pv = v + (r() - 0.5) * step * 0.7, k = Math.floor(r() * 3), rad = size * (0.85 + r() * 0.35), keep = r();
        const a = (pu - sc.ox) / sc.a, b = (pv - sc.oy) / sc.b, x = (a + b) / 2, y = (b - a) / 2;
        const f = free(x, y);
        if(f && keep < f) list.push([pv, sc.tree(x, y, rad, k), x, y]);
    }
    const back = list.filter(t => t[2] + t[3] < 40), front = list.filter(t => t[2] + t[3] >= 40);
    const join = l => l.sort((a, b) => a[0] - b[0]).map(t => t[1]).join('');
    sc.add('forest-back', -30, join(back));
    sc.add('forest-front', 40, join(front));
}
function house(sc, x, y, w, d, h, wall, roof) {
    const X = x + w, Y = y + d, m = x + w / 2, rz = h + w * 0.42;
    return sc.shadow(x, y, w, d, 4) + sc.box(x, y, 0, w, d, h, wall) + sc.windows('x', X, y + 1.5, Y - 1.5, 0, 1, h, { w: 2, gap: 1.6, lo: 0.35, hi: 0.75 }) + sc.windows('y', Y, x + 1.5, X - 1.5, 0, 1, h, { w: 2, gap: 2, lo: 0.35, hi: 0.75 })
        + sc.poly([[x, Y, h], [X, Y, h], [m, Y, rz - 0.4]], wall) + sc.poly([[x - 0.8, y - 0.8, h - 0.4], [m, y - 0.8, rz], [m, Y + 0.8, rz], [x - 0.8, Y + 0.8, h - 0.4]], shade(roof, 0.12)) + sc.poly([[X + 0.8, y - 0.8, h - 0.4], [m, y - 0.8, rz], [m, Y + 0.8, rz], [X + 0.8, Y + 0.8, h - 0.4]], shade(roof, -0.12));
}
const CARS = ['#e2e8f0', '#c0392b', '#2c5f9e', '#3b4654', '#e0b03a', '#8d99a8', '#f4f6f8', '#4f7f5b'];

// ---------------------------------------------------------------------------
// STADION
// ---------------------------------------------------------------------------
const PL = 96, PW = 62, D0 = 5; // veld + strook tot aan de tribune
const SIDE = {
    N: (t, d, z) => [t, -d, z], S: (t, d, z) => [t, PW + d, z],
    W: (t, d, z) => [-d, t, z], E: (t, d, z) => [PL + d, t, z]
};
const STANDS = [null,
    { N: { d: 5, h: 3.4, rows: 3, t: [35, 61], wood: 1, crowd: 0.28 } },
    { N: { d: 10, h: 7, rows: 5, t: [24, 72], roof: 1, crowd: 0.35 } },
    { N: { d: 13, h: 9.5, rows: 6, t: [12, 84], roof: 1, crowd: 0.4 }, S: { d: 8, h: 5, rows: 4, t: [22, 74], crowd: 0.4 } },
    { N: { d: 15, h: 11.5, rows: 7, t: [4, 92], roof: 1, crowd: 0.45 }, S: { d: 11, h: 7.5, rows: 6, t: [4, 92], crowd: 0.45 },
      W: { d: 9, h: 6, rows: 4, t: [6, 56], crowd: 0.45 }, E: { d: 9, h: 6, rows: 4, t: [6, 56], crowd: 0.45 } },
    { N: { d: 19, h: 16, rows: 9, t: [-1, 97], roof: 1, crowd: 0.5 }, S: { d: 15, h: 12, rows: 8, t: [-1, 97], roof: 1, crowd: 0.5 },
      W: { d: 14, h: 11, rows: 7, t: [0, 62], roof: 1, crowd: 0.5 }, E: { d: 14, h: 11, rows: 7, t: [0, 62], roof: 1, crowd: 0.5 } }
];
const BOWLS = {
    6: { tiers: [[15, 1.2, 12]], rows: [9], wall: 14.5, roofIn: 13, roofZ: 18, crowd: 0.5 },
    7: { tiers: [[14, 1.2, 10], [11, 13, 23]], rows: [8, 6], wall: 23.5, roofIn: 17, roofZ: 27, crowd: 0.55 },
    8: { tiers: [[14, 1.2, 10], [15, 13, 28]], rows: [8, 8], wall: 28.5, roofIn: 17, roofZ: 33, crowd: 0.6, arch: 1 }
};
const crowdColors = sc => [[sc.main, 0.5], ['#f1f5f9', 0.68], [sc.sec, 0.8], ['#e8b98f', 0.92], ['#334155', 1]];

// Losse tribune (level 1 t/m 5)
function stand(sc, side, o, lit) {
    const m = SIDE[side], [a, b] = o.t, near = side === 'S' || side === 'E', along = side === 'N' || side === 'S';
    const seat = o.wood ? '#b98d58' : sc.main, z0 = 0.8, dOut = D0 + o.d, rise = o.h - z0;
    const q = (t0, t1, d1, z1, d2, z2) => [m(t0, d1, z1), m(t1, d1, z1), m(t1, d2, z2), m(t0, d2, z2)];
    const base = along ? 0 : -0.1;
    const sa = along ? [a, side === 'N' ? -dOut : PW + D0, b - a, o.d] : [side === 'W' ? -dOut : PL + D0, a, o.d, b - a];
    let s = sc.shadow(...sa, 3 + o.h * 0.35);
    s += sc.poly(q(a, b, D0, 0, D0, z0), '#e7ebef', { lit: lit * 0.6 });
    for(let i = 0; i < o.rows; i++) {
        const d1 = D0 + o.d * i / o.rows, d2 = D0 + o.d * (i + 1) / o.rows, z1 = z0 + rise * i / o.rows, z2 = z0 + rise * (i + 1) / o.rows;
        s += sc.poly(q(a, b, d1, z1, d2, z2), shade(seat, (i % 2 ? -0.16 : 0.06) + base), { lit: lit * 0.7 });
    }
    // Trapjes
    if(!o.wood) {
        const n = Math.max(1, Math.round((b - a) / 16)), stairs = [];
        for(let i = 1; i < n; i++) { const t = a + (b - a) * i / n; stairs.push(q(t - 0.6, t + 0.6, D0, z0, dOut, o.h)); }
        s += sc.polys(stairs, '#dfe4ea', { lit: lit * 0.7 });
    }
    // Publiek
    const r = rng(UTILS.hashString(side) + 3), cols = crowdColors(sc), people = cols.map(() => []);
    for(let i = 0; i < o.rows; i++) for(let t = a + 1.2; t < b - 0.8; t += 1.9) if(r() < o.crowd) {
        const f = (i + 0.55) / o.rows, x = r();
        people[cols.findIndex(c => x <= c[1])].push(m(t + r() * 0.5, D0 + o.d * f, z0 + rise * f + 0.9));
    }
    s += people.map((l, i) => sc.dots(l, cols[i][0], 1.55, { lit: lit * 0.8 })).join('');
    // Zijwand (alleen de kant naar de kijker)
    s += sc.poly([m(b, D0, 0), m(b, D0, z0), m(b, dOut, o.h), m(b, dOut, 0)], along ? '#aeb8c4' : '#d9dfe6', { lit: lit * 0.25 });
    // Achtergevel van de voorste tribunes
    if(near) {
        const wall = side === 'S' ? '#dde3ea' : '#b4bec9', H = o.h;
        s += sc.poly(q(a, b, dOut, 0, dOut, H + 0.8), wall, { lit: 0.12 });
        s += sc.poly(q(a, b, dOut, H - 1.6, dOut, H + 0.8), side === 'S' ? sc.main : shade(sc.main, -0.2), { lit: 0.35 });
        const gates = []; for(let t = a + 6; t < b - 4; t += 13) gates.push(q(t, t + 3.4, dOut, 0, dOut, Math.min(3.6, H * 0.5)));
        s += sc.polys(gates, sc.night ? '#ffd98a' : '#46566a', { raw: sc.night ? 1 : 0 });
    }
    if(o.roof) {
        const zr = o.h + 4.6, dIn = D0 + o.d * (near ? 0.52 : 0.28), drop = 0.8;
        const posts = []; for(let t = a + 2; t <= b - 1.5; t += (b - a - 4) / Math.max(2, Math.round((b - a) / 14))) posts.push([m(t, dOut, near ? o.h : 0), m(t, dOut, zr)]);
        s += sc.line(posts, '#93a0ae', 1, { lit: lit * 0.4 });
        const roofC = '#e4e9ef';
        s += sc.poly(q(a - 1, b + 1, dIn, zr, dOut + 1, zr - drop), side === 'E' || side === 'W' ? shade(roofC, -0.07) : roofC, { lit: 0.1 });
        const ribs = []; for(let t = a + 5; t < b; t += 6) ribs.push([m(t, dIn, zr), m(t, dOut + 1, zr - drop)]);
        s += sc.line(ribs, '#b6c0cb', 0.6);
        // Boeibord in clubkleur: aan de veldkant (achterste) of de buitenkant (voorste)
        s += near ? sc.poly(q(a - 1, b + 1, dOut + 1, zr - drop - 1.5, dOut + 1, zr - drop), side === 'S' ? sc.main : shade(sc.main, -0.2), { lit: 0.35 })
                  : sc.poly(q(a - 1, b + 1, dIn, zr - 1.5, dIn, zr), side === 'N' ? sc.main : shade(sc.main, -0.2), { lit: lit });
        s += sc.poly([m(b + 1, dIn, zr - 1.5), m(b + 1, dIn, zr), m(b + 1, dOut + 1, zr - drop), m(b + 1, dOut + 1, zr - drop - 1.5)], along ? shade(sc.main, -0.2) : sc.main, { lit: 0.35 });
    }
    return s;
}

// Punten van een afgeronde ring op afstand d rond het veld, met buitennormaal per segment
function ringVerts() {
    const C = [[PL, PW], [0, PW], [0, 0], [PL, 0]], V = [];
    for(let k = 0; k < 4; k++) {
        const c = C[k], n = C[(k + 1) % 4], steps = k % 2 ? 5 : 8;
        for(let i = 0; i <= 5; i++) V.push({ x: c[0], y: c[1], a: (k * 90 + i * 18) * Math.PI / 180 });
        for(let i = 1; i < steps; i++) V.push({ x: c[0] + (n[0] - c[0]) * i / steps, y: c[1] + (n[1] - c[1]) * i / steps, a: (k + 1) * Math.PI / 2 });
    }
    return V;
}
// Gesloten stadion (level 6 t/m 8), opgeknipt in losse lagen zodat ze na elkaar omhoog komen
function bowl(sc, L, name) {
    const B = BOWLS[L], V = ringVerts(), N = V.length;
    const at = (j, d, z) => { const v = V[(j + N) % N]; return [v.x + Math.cos(v.a) * d, v.y + Math.sin(v.a) * d, z]; };
    const segs = Array.from({ length: N }, (_, j) => {
        const a1 = V[j].a, a2 = V[(j + 1) % N].a + (j === N - 1 ? 2 * Math.PI : 0), am = (a1 + a2) / 2;
        return { j, nx: Math.cos(am), ny: Math.sin(am), far: Math.cos(am) + Math.sin(am) < -0.01, corner: Math.abs(a2 - a1) > 0.01 };
    });
    const q = (j, d1, z1, d2, z2) => [at(j, d1, z1), at(j + 1, d1, z1), at(j + 1, d2, z2), at(j, d2, z2)];
    const inner = g => (-g.ny * 0.5 - g.nx * 0.12) * 0.22;         // licht op de zitplaatsen
    const outer = g => (g.ny - g.nx) * 0.12 - 0.05;                 // licht op de gevel
    const dOut = D0 + B.tiers.reduce((s, t) => s + t[0], 0);
    const cols = crowdColors(sc);

    const tier = (ti, far) => {
        const [dep, z0, z1] = B.tiers[ti], rows = B.rows[ti], d0 = D0 + (ti ? B.tiers[0][0] - 1.5 : 0), dd = dep + (ti ? 1.5 : 0);
        const r = rng(31 + ti * 7 + (far ? 1 : 0)), people = cols.map(() => []);
        let s = '', stairs = [];
        segs.filter(g => g.far === far).forEach(g => {
            if(ti === 0 && far) s += sc.poly(q(g.j, d0, 0, d0, z0), '#eef1f4', { lit: 0.9 });
            for(let i = 0; i < rows; i++) {
                const f1 = i / rows, f2 = (i + 1) / rows;
                s += sc.poly(q(g.j, d0 + dd * f1, z0 + (z1 - z0) * f1, d0 + dd * f2, z0 + (z1 - z0) * f2), shade(sc.main, (i % 2 ? -0.17 : 0.04) + inner(g)), { lit: 0.75 });
                const p0 = at(g.j, d0 + dd * (f1 + 0.5 / rows), 0), p1 = at(g.j + 1, d0 + dd * (f1 + 0.5 / rows), 0), len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
                for(let t = 0.8; t < len; t += 1.9) if(r() < B.crowd) {
                    const x = r(), k = t / len;
                    people[cols.findIndex(c => x <= c[1])].push([p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k, z0 + (z1 - z0) * (f1 + 0.5 / rows) + 0.9]);
                }
            }
            if(!g.corner) stairs.push([at(g.j, d0, z0), at(g.j, d0 + dd, z1)]);
        });
        s += sc.line(stairs, '#e3e8ee', 1.2, { lit: 0.7, cap: 'butt' });
        s += people.map((l, i) => sc.dots(l, cols[i][0], 1.5, { lit: 0.85 })).join('');
        // Ledboarding op de balkonrand tussen de ringen
        if(ti === 0 && B.tiers[1] && far) segs.filter(g => g.far).forEach(g => {
            const d = D0 + dep - 1.5;
            s += sc.poly(q(g.j, d, z1 - 0.4, d, B.tiers[1][1] + 0.3), lum(sc.main) > 0.8 ? '#1e293b' : shade(sc.main, 0.25), { lit: 1 });
        });
        return s;
    };
    const facade = () => {
        let s = '';
        const pillars = [], gates = [], glass = [], H = B.wall;
        segs.filter(g => !g.far).forEach(g => {
            s += sc.poly(q(g.j, dOut, 0, dOut, H), shade('#e3e8ee', outer(g)), { lit: 0.14 });
            s += sc.poly(q(g.j, dOut, H - 3.2, dOut, H), shade(sc.main, outer(g)), { lit: 0.45 });
            const P = (f, z) => { const a = at(g.j, dOut, z), b = at(g.j + 1, dOut, z); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z]; };
            const n = g.corner ? 1 : 3;
            for(let i = 0; i < n; i++) {
                const f0 = (i + 0.2) / n, f1 = (i + 0.8) / n;
                gates.push([P(f0, 0), P(f1, 0), P(f1, 3.8), P(f0, 3.8)]);
                for(let z = 6; z + 3 < H - 3.6; z += 5) glass.push([P(f0 - 0.12 / n, z), P(f1 + 0.12 / n, z), P(f1 + 0.12 / n, z + 3), P(f0 - 0.12 / n, z + 3)]);
                pillars.push([P(i / n, 0), P(i / n, H + (L === 8 ? 3.5 : 0))]);
            }
        });
        s += sc.polys(gates, sc.night ? '#ffd98a' : '#4a5a6e', { raw: sc.night ? 1 : 0 });
        s += sc.polys(glass, sc.night ? '#f7cf7c' : '#8fbfdc', { raw: sc.night ? 1 : 0 });
        s += sc.line(pillars, L === 8 ? '#ffffff' : '#f6f8fa', L === 8 ? 1.5 : 1, { lit: L === 8 ? 0.55 : 0.2 });
        // Naam van het stadion (of de naamgever) op de lange gevel
        const z = L === 6 ? 8.2 : H * 0.52, hh = L === 6 ? 3 : 4, dark = lum(sc.main) > 0.62 ? '#0f172a' : '#ffffff';
        s += sc.poly(sc.onFace('y', PW + dOut + 0.2, 12, PL - 12, z - hh, z + hh), sc.main, { lit: 0.9 });
        s += sc.text('y', PW + dOut + 0.3, PL / 2, z, name.toUpperCase(), hh * 1.75, PL - 30, dark);
        return s;
    };
    const roof = far => {
        let s = '';
        const dIn = B.roofIn, dR = dOut + 1.5, z = B.roofZ, ribs = [], lamps = [], mid = dIn + (dR - dIn) * 0.35;
        segs.filter(g => g.far === far).forEach(g => {
            const k = outer(g) * 0.5;
            if(!far) s += sc.poly(q(g.j, dR, z - 4.2, dR, z - 2), shade(lum(sc.main) > 0.85 ? '#cbd5e1' : sc.main, outer(g)), { lit: 0.6 });
            if(L === 8) {
                s += sc.poly(q(g.j, dIn, z, mid, z - 0.6), '#cfe6f5', { op: far ? 0.75 : 0.42, lit: 0.5 });
                s += sc.poly(q(g.j, mid, z - 0.6, dR, z - 2), shade('#f1f4f7', k), { lit: 0.16 });
            } else s += sc.poly(q(g.j, dIn, z, dR, z - 2), shade(L === 7 ? '#e9edf2' : '#dbe1e8', k), { lit: 0.14 });
            ribs.push([at(g.j, dIn, z), at(g.j, dR, z - 2)]);
            if(!g.corner) { const a = at(g.j, dIn, z), b = at(g.j + 1, dIn, z); [0.25, 0.75].forEach(f => lamps.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, z - 0.8])); }
            if(far) s += sc.poly(q(g.j, dIn, z - 1.6, dIn, z), '#aab5c1', { lit: 0.5 });
        });
        s += sc.line(ribs, '#b3bdc8', 0.7, { lit: 0.15 });
        if(far) s += sc.dots(lamps, '#fffbe6', 2.1, { raw: 1 }) + lamps.filter((_, i) => i % 3 === 0).map(l => sc.glow(...l, 15, 0.7)).join('');
        return s;
    };
    const ro = [(PL + PW) / 2, 0];
    sc.add('stand-far', 10, tier(0, true), [PL / 2, -10]);
    if(B.tiers[1]) sc.add('tier2-far', 11, tier(1, true), [-12, PW / 2]);
    sc.add('roof-far', 13, roof(true), ro);
    sc.add('stand-near', 20, tier(0, false) + (B.tiers[1] ? tier(1, false) : ''), [PL / 2, PW + 12]);
    sc.add('facade', 21, facade(), [PL + 14, PW + 10]);
    sc.add('roof-near', 22, roof(false));
    // Videoscherm in de hoek
    const scr = L >= 7 ? 26 : 17, sz = L >= 7 ? B.roofZ + 1 : 19;
    const sy = PW / 2 - scr / 2, px = -D0 - B.tiers[0][0];
    sc.add('screen', 14, sc.poly([[px, sy - 0.8, sz - 0.8], [px, sy + scr + 0.8, sz - 0.8], [px, sy + scr + 0.8, sz + 9.8], [px, sy - 0.8, sz + 9.8]], '#1b2430', { lit: 0.6 })
        + sc.poly([[px + 0.2, sy, sz], [px + 0.2, sy + scr, sz], [px + 0.2, sy + scr, sz + 9], [px + 0.2, sy, sz + 9]], '#12324a', { lit: 1 })
        + sc.text('x', px + 0.3, PW / 2, sz + 4.5, '2 - 0', 8, scr - 3, '#ffe27a'));
    if(B.arch) {
        const A = [], cab = [];
        for(let i = 0; i <= 30; i++) {
            const f = i / 30, x = -26 + (PL + 52) * f, z = 4 * f * (1 - f) * 31 + B.roofZ - 2;
            A.push([x, -B.roofIn - 4, z]);
            if(i % 3 === 0 && i > 2 && i < 28) cab.push([[x, -B.roofIn - 4, z], [Math.max(2, Math.min(PL - 2, x * 0.9 + 5)), -B.roofIn, B.roofZ]]);
        }
        sc.add('arch', 13.5, sc.line(cab, '#e6edf5', 0.6, { lit: 0.7, op: 0.8 }) + sc.line([A], '#8c9aab', 5, { lit: 0.5 }) + sc.line([A], '#ffffff', 3.4, { lit: 0.95 }));
    }
}

function drawStadium(sc, L, ctx) {
    const bowlD = L >= 6 ? D0 + BOWLS[L].tiers.reduce((s, t) => s + t[0], 0) : 0;
    const S = STANDS[L] || {}, lit = [0, 0.25, 0.55, 0.65, 0.75, 0.9, 1, 1, 1][L];
    const frontY = PW + (L >= 6 ? bowlD : D0 + (S.S ? S.S.d : 0)), roadY = 108;
    const rightX = PL + (L >= 6 ? bowlD : D0 + (S.E ? S.E.d : 0));
    let g = ground(sc, { seed: 11 });
    g += road(sc, roadY, 13);
    g += sc.strip(PL + 48, -120, 10, roadY + 116, '#cbd0d3') + sc.strip(PL + 49.5, -120, 7, roadY + 116, '#5c6570');
    sc.add('ground', -100, g);

    // Plein rond het stadion groeit mee
    const m = [0, 0, 3, 4, 5, 6, 5, 4.5, 4][L];
    let plaza = L === 1 ? sc.line([[[-10, 30, 0], [-10, 66, 0], [-10, 104, 0]]], '#c9b48a', 5) : '';
    if(L >= 2 && L < 6) plaza = sc.strip(-(S.W ? S.W.d + D0 : 3) - m, -(S.N.d + D0) - m, rightX + (S.W ? S.W.d + D0 : 3) + m * 2, frontY + S.N.d + D0 + m * 2, '#d3d7d8');
    if(L >= 6) { // afgeronde plaza
        const V = ringVerts().map(v => [v.x + Math.cos(v.a) * (bowlD + m), v.y + Math.sin(v.a) * (bowlD + m), 0]);
        plaza = sc.poly(V, '#d6dadc');
    }
    if(L >= 2) plaza += sc.strip(PL / 2 - (3 + L), frontY, 6 + L * 2, roadY - 3 - frontY, L >= 6 ? '#e2e5e6' : '#d3d7d8');
    sc.add('plaza', -90, plaza);
    // Gras rond het veld en het veld zelf
    const worn = L === 1 ? sc.polys([[8, 31], [88, 31], [48, 30]].map(([x, y], i) => Array.from({ length: 9 }, (_, k) => [x + Math.cos(k / 4.5 * Math.PI) * (i === 2 ? 6 : 5), y + Math.sin(k / 4.5 * Math.PI) * 5.5, 0])), '#b59b62', { op: 0.55 }) : '';
    sc.add('pitch', -80, (L >= 2 ? sc.strip(-D0, -D0, PL + D0 * 2, PW + D0 * 2, L >= 6 ? '#3f8c42' : '#5da353', { lit: lit * 0.85 }) : '')
        + sc.pitch(0, 0, PL, PW, { color: ['', '#6ba653', '#5ea650', '#56a54d', '#4ea54b', '#48a54a', '#42a548', '#3da648', '#38a748'][L], contrast: L === 1 ? 0.04 : 0.1, stripes: L >= 7 ? 16 : 12, lit, lineOp: L === 1 ? 0.6 : 0.9 }) + worn
        + sc.goal(2, 26, 36, -1, lit) + sc.goal(PL - 2, 26, 36, 1, lit));
    if(L >= 3) { // reclameborden langs het veld
        const bc = L >= 6 ? '#ffffff' : '#e9edf1';
        const b1 = [], b2 = [];
        for(let t = 2; t < PL - 2; t += 7.6) (Math.round(t / 7.6) % 2 ? b1 : b2).push([[t, -2.6, 0], [t + 7, -2.6, 0], [t + 7, -2.6, 2], [t, -2.6, 2]]);
        for(let t = 2; t < PW - 4; t += 7.6) if(t + 7 < 24 || t > 37) (Math.round(t / 7.6) % 2 ? b1 : b2).push([[-3.4, t, 0], [-3.4, t + 7, 0], [-3.4, t + 7, 2], [-3.4, t, 2]]);
        sc.add('boards', -70, sc.polys(b1, sc.main, { lit: 1 }) + sc.polys(b2, bc, { lit: 0.95 }));
    }
    // Spelers op het veld
    const pl = [[18, 22], [26, 44], [40, 16], [44, 34], [58, 26], [66, 46], [78, 20], [56, 52]];
    sc.add('players', -60, pl.map(([x, y], i) => sc.person(x, y, i % 2 ? sc.main : (lum(sc.main) > 0.7 ? '#1e293b' : '#f8fafc'), { lit })).join('') + sc.dots([[49, 31, 0.6]], '#ffffff', 2, { lit }));

    // Level 1: kantine, hek en dug-outs van een amateurclub
    if(L <= 3) {
        const fence = [], posts = [];
        const F = L === 1 ? 4 : 4.2;
        if(L < 3) { fence.push([[-F, PW + F, 1.8], [PL + F, PW + F, 1.8]]); for(let t = -F; t <= PL + F; t += 6.5) posts.push([[t, PW + F, 0], [t, PW + F, 1.8]]); }
        fence.push([[PL + F, -F, 1.8], [PL + F, PW + F, 1.8]]); for(let t = -F; t <= PW + F; t += 6.5) posts.push([[PL + F, t, 0], [PL + F, t, 1.8]]);
        sc.add('fence', 18, sc.line([...fence, ...posts], '#f4f6f8', 1.1));
        const back = [[-F, -F, 1.8], [-F, PW + F, 1.8]], bp = []; for(let t = -F; t <= PW + F; t += 6.5) bp.push([[-F, t, 0], [-F, t, 1.8]]);
        sc.add('fence-back', 2, sc.line([back, ...bp], '#f4f6f8', 1.1));
        // Kantine
        const kx = -30, ky = 8, kw = 14, kd = 26 + (L - 1) * 4;
        sc.add('canteen', 1, sc.shadow(kx, ky, kw, kd, 4) + sc.box(kx, ky, 0, kw, kd, 6, '#c98f62') + sc.windows('x', kx + kw, ky + 7, ky + kd - 2, 0, 1, 6, { w: 3, gap: 2, on: 1 }) + sc.door('x', kx + kw, ky + 3.6)
            + sc.poly([[kx - 1, ky - 1, 6], [kx + kw / 2, ky - 1, 11], [kx + kw / 2, ky + kd + 1, 11], [kx - 1, ky + kd + 1, 6]], '#a4483b')
            + sc.poly([[kx, ky + kd, 6], [kx + kw, ky + kd, 6], [kx + kw / 2, ky + kd, 10.4]], '#d8a37a')
            + sc.poly([[kx + kw + 1, ky - 1, 6], [kx + kw / 2, ky - 1, 11], [kx + kw / 2, ky + kd + 1, 11], [kx + kw + 1, ky + kd + 1, 6]], '#8c3a30'), [kx + 8, ky + kd]);
    }
    if(L === 1) sc.add('visitors', 19, [[20, 68], [24, 68.5], [55, 68], [70, 69], [73, 68]].map(([x, y], i) => sc.person(x, y, CARS[i + 1])).join(''));

    if(L <= 5) {
        const key = { N: 10, W: 9, S: 20, E: 21 }, pos = { N: [48, -8], W: [-8, 31], S: [48, PW + 10], E: [PL + 10, 31] };
        Object.keys(S).forEach(side => sc.add('stand-' + side, key[side], stand(sc, side, S[side], lit), pos[side]));
        if(L >= 2) {
            const h = [0, 0, 18, 22, 28, 36][L], rows = L >= 4 ? 3 : 2, w = [0, 0, 5, 6, 7.5, 9][L];
            const off = L === 5 ? 12 : 9;
            [[-off, -off, 3, 'a'], [PL + off, -off, 12, 'b'], [-off, PW + off, 15, 'c'], [PL + off, PW + off, 25, 'd']].forEach(([x, y, dep, k]) =>
                sc.add('mast-' + k, dep, sc.mast(x, y, h, { w, rows, glow: 14 + L * 3, lw: 1.2 + L * 0.2 }), [x, y]));
        }
        if(L >= 4) { // scorebord achter het doel
            const x = -(S.W.d + D0) - 2, z = S.W.h + (S.W.roof ? 7 : 3);
            sc.add('screen', 8, sc.line([[[x, 24, 0], [x, 24, z]], [[x, 38, 0], [x, 38, z]]], '#7c8896', 1.4) + sc.box(x - 1, 21, z, 1.5, 20, 8, '#222c39', { lit: 0.4 }) + sc.text('x', x + 0.6, 31, z + 4, '1 - 0', 7, 16, '#ffd84d'));
        }
        if(L >= 3) { // naambord bij de ingang
            const y = frontY + 8, t = ctx.name.toUpperCase();
            sc.add('sign', 30, sc.line([[[30, y, 0], [30, y, 2]], [[66, y, 0], [66, y, 2]]], '#7c8896', 1.4) + sc.box(25, y - 0.6, 1.4, 46, 1.2, 6.4, sc.main, { lit: 0.85 }) + sc.text('y', y + 0.7, 48, 4.7, t, 5.6, 42, lum(sc.main) > 0.62 ? '#0f172a' : '#ffffff'));
        }
    } else bowl(sc, L, ctx.name);

    // Parkeerterrein rechts van het stadion
    if(L >= 2) {
        const px = PL + 62, n = [0, 0, 4, 6, 8, 10, 13, 16, 18][L], r = rng(77);
        let park = sc.strip(px, 100 - n * 5.2, 12, n * 5.2 + 1, '#747e8a');
        const ln = []; for(let i = 0; i <= n; i++) ln.push([[px + 1, 100 - i * 5.2, 0], [px + 9, 100 - i * 5.2, 0]]);
        park += sc.line(ln, '#eef1f4', 0.6);
        for(let i = n - 1; i >= 0; i--) if(r() < 0.8) park += sc.car(px + 1.5, 100 - (i + 1) * 5.2 + 1, CARS[Math.floor(r() * CARS.length)], 'x');
        sc.add('parking', 28, park);
    }
    if(L >= 5) sc.add('bus', 31, sc.car(6, roadY + 1.6, sc.main, 'x', 18) + sc.windows('y', roadY + 5.1, 7, 23, 0, 1, 3.4, { w: 2, gap: 0.8, lo: 0.35, hi: 0.85 }));
    sc.add('cars', 32, sc.car(78, roadY + 7.6, '#c0392b', 'x') + (L >= 4 ? sc.car(110, roadY + 1.6, '#e2e8f0', 'x') : ''));
    // Supporters op weg naar het stadion
    if(L >= 3) {
        const r = rng(9), n = [0, 0, 0, 5, 8, 12, 16, 20, 26][L], ppl = [];
        for(let i = 0; i < n; i++) ppl.push([PL / 2 + (r() - 0.5) * (L >= 6 ? 60 : 14), frontY + 3 + r() * Math.max(1.5, roadY - 8 - frontY)]);
        sc.add('fans', 33, ppl.sort((a, b) => a[0] + a[1] - b[0] - b[1]).map(([x, y], i) => sc.person(x, y, i % 3 === 0 ? sc.sec : i % 3 === 1 ? sc.main : '#e8edf3', { h: 2.5 })).join(''));
    }
    if(L >= 6) [[PL / 2 - 44, 1], [PL / 2 - 34, 2], [PL / 2 + 34, 3], [PL / 2 + 44, 4]].slice(0, L >= 7 ? 4 : 2).forEach(([x, k]) =>
        sc.add('flag' + k, 34, sc.flag(x, roadY - 5.5, 15, sc.main, lum(sc.sec) < 0.2 ? '#f8fafc' : sc.sec)));

    forest(sc, 3, 25, 4.8, (x, y) => {
        if(x > -48 && x < PL + 45 && y > -46 && y < roadY - 6) return 0;                       // bouwgrond
        if(y > roadY - 8 && y < roadY + 20 || x > PL + 43 && x < PL + 84 && y < roadY + 14) return 0; // wegen en parkeren
        if(y >= roadY + 20) return x > 20 && x < 84 ? 0 : 0.35;                                 // overkant, met huizen
        return 0.8;
    });
    sc.add('houses', 39, house(sc, 26, roadY + 22, 12, 13, 6, '#d9a37c', '#9c4a3c') + house(sc, 46, roadY + 24, 12, 13, 6, '#ece3d2', '#5d6b7d') + house(sc, 66, roadY + 22, 12, 13, 6, '#c98f6b', '#84403a'));

    // Bomen: maken plaats als het stadion groter wordt. [x, y, straal, soort, tot en met level]
    [[-10, -20, 5, 0, 3], [8, -24, 4.4, 1, 3], [26, -22, 5, 2, 2], [70, -20, 5, 0, 2], [86, -24, 4.6, 1, 3], [106, -22, 5.4, 0, 4], [-38, 2, 5, 1, 5], [-24, 44, 5, 0, 3], [-30, 56, 4.4, 2, 4], [-26, 70, 5, 0, 5], [-16, 82, 4.6, 1, 5],
     [114, 10, 5, 0, 3], [116, 28, 4.6, 2, 3], [113, 46, 5.2, 0, 3], [116, 62, 4.5, 1, 4], [6, 80, 4.8, 0, 2], [24, 86, 4.4, 2, 3], [76, 80, 5, 0, 2], [92, 86, 4.6, 1, 3], [108, 84, 5, 0, 5]].forEach(([x, y, r, k, until], i) => {
        if(L > until) return;
        const front = x > PL || y > PW;
        sc.add('tree' + i, (front ? 26 : -20) + (x + y) / 1000, sc.tree(x, y, r, k));
    });
}

// ---------------------------------------------------------------------------
// TRAININGSCOMPLEX
// ---------------------------------------------------------------------------
// Hal met een rond dak, lengte langs y
function vault(sc, x, y, w, d, h, o = {}) {
    const n = 14, cx = x + w / 2, R = w / 2, P = i => { const a = Math.PI * (1 - i / n); return [cx + Math.cos(a) * R, 2 + Math.sin(a) * h]; };
    let s = sc.shadow(x, y, w, d, 8) + sc.box(x, y, 0, w, d, 2, '#cfd6de');
    for(let i = 0; i < n; i++) {
        const [x0, z0] = P(i), [x1, z1] = P(i + 1), k = -0.02 - (i / n) * 0.2 + (i > n * 0.2 && i < n * 0.5 ? 0.06 : 0);
        s += sc.poly([[x0, y, z0], [x1, y, z1], [x1, y + d, z1], [x0, y + d, z0]], i % 7 === 3 ? (sc.night ? '#ffe9b5' : '#cde6f4') : shade('#eef2f6', k), { lit: i % 7 === 3 ? 0.9 : 0.12 });
    }
    const ribs = []; for(let t = 0; t <= d; t += d / (o.ribs || 6)) ribs.push(Array.from({ length: n + 1 }, (_, i) => { const [a, z] = P(i); return [a, y + t, z]; }));
    s += sc.line(ribs, '#b4bfca', 0.8, { lit: 0.15 });
    // Glazen kopgevel
    const face = Array.from({ length: n + 1 }, (_, i) => { const [a, z] = P(i); return [a, y + d, z]; });
    s += sc.poly([[x, y + d, 0], ...face, [x + w, y + d, 0]], sc.night ? '#ffe2a0' : '#a9d4ee', { raw: sc.night ? 1 : 0 });
    const mul = []; for(let i = 1; i < n; i += 1) { const [a, z] = P(i); mul.push([[a, y + d, 0], [a, y + d, z]]); }
    mul.push([[x, y + d, 5], [x + w, y + d, 5]]);
    s += sc.line(mul, '#e7ecf1', 0.8, { lit: 0.4 }) + sc.line([face], sc.main, 3, { lit: 0.6, cap: 'butt' });
    return s;
}
const cones = (sc, list, lit) => sc.dots(list, '#ff8a2b', 2.4, { lit }) + sc.dots(list.map(([x, y]) => [x, y, 0.6]), '#ffd0a3', 1, { lit });

function drawTraining(sc, L) {
    const lit = L >= 4 ? Math.min(1, 0.55 + (L - 4) * 0.12) : 0.2, AX = 12, AY = 24, AW = 76, AD = 48, roadY = 96;
    let g = ground(sc, { seed: 23 }) + road(sc, roadY, 12);
    sc.add('ground', -100, g);

    // Paden en plein
    let path = L < 3 ? sc.line([[[22, 14, 0], [4, 24, 0], [4, 92, 0]]], '#c9b48a', 4.5) : '';
    if(L >= 3) path = sc.strip(2, 12, L >= 6 ? 96 : 60, 8, '#d3d7d8') + sc.strip(2, 12, 7, 82, '#d3d7d8');
    if(L >= 6) path += sc.strip(2, -12, 110, 26, '#d8dcde');
    sc.add('paths', -90, path);

    // Hoofdveld
    const green = ['', '#7aa84f', '#62a651', '#58a54d', '#50a64c', '#48a64a', '#42a748', '#3da848', '#38a848'][L];
    const patch = (x, y, a, b) => Array.from({ length: 10 }, (_, k) => [x + Math.cos(k / 5 * Math.PI) * a, y + Math.sin(k / 5 * Math.PI) * b, 0]);
    sc.add('field', -80, L === 1
        ? sc.pitch(AX, AY, AW, AD, { color: green, lines: false, contrast: 0.03, lit }) + sc.polys([patch(24, 48, 8, 7), patch(52, 40, 11, 6), patch(74, 56, 8, 5)], '#b79d63', { op: 0.6 })
        : sc.pitch(AX, AY, AW, AD, { color: green, lit, contrast: 0.08 }));
    sc.add('goals', -70, L === 1 ? sc.goal(AX + 3, 43, 52, -1, lit, 3.6) : sc.goal(AX + 2, 43, 53, -1, lit) + sc.goal(AX + AW - 2, 43, 53, 1, lit));

    // Jeugdveld: komt er op level 3 bij, net als de jeugdopleiding. Vanaf level 4 kunstgras.
    if(L >= 3) {
        const turf = L >= 4;
        sc.add('youth', -79, (turf ? sc.strip(94, 22, 42, 52, '#2f7f8f', { lit }) : '') + sc.pitch(96, AY, 38, AD, { color: turf ? '#2fae62' : '#63a852', stripes: 6, lit: turf ? lit : 0.08, contrast: turf ? 0.06 : 0.08 })
            + sc.goal(97.5, 44, 52, -1, lit, 3.2) + sc.goal(132.5, 44, 52, 1, lit, 3.2), [115, 48]);
        sc.add('youth-kids', -59, [[106, 36], [112, 56], [120, 42], [126, 60], [116, 48]].map(([x, y], i) => sc.person(x, y, i % 2 ? '#ffd84d' : sc.main, { h: 2.3, lit })).join(''));
    }

    // Spelers en oefenmateriaal
    const squad = [[34, 34], [42, 58], [50, 36], [58, 62], [64, 44], [76, 34], [30, 62], [70, 60], [46, 48], [80, 52]].slice(0, [0, 3, 5, 6, 7, 8, 9, 10, 10][L]);
    sc.add('squad', -60, squad.map(([x, y], i) => sc.person(x, y, i % 2 ? sc.main : '#f97316', { lit })).join('') + sc.person(56, 50, '#1f2937', { lit, h: 3.1 })
        + sc.dots(squad.slice(0, 5).map(([x, y]) => [x + 2.4, y + 1.2, 0.5]), '#ffffff', 1.9, { lit }));
    const cs = [[38, 30], [41, 31.5], [44, 30], [47, 31.5], [50, 30]].concat(L >= 2 ? [[66, 66], [69, 66], [72, 66], [75, 66]] : []);
    sc.add('cones', -61, cones(sc, cs, lit));
    if(L >= 4) sc.add('mannequins', -58, [[26, 44], [26, 47], [26, 50], [26, 53]].map(([x, y]) => sc.line([[[x, y, 0.8], [x, y, 3.2]]], '#f5c518', 2.6, { lit })).join(''));

    // Kleedkamers -> trainingscentrum, langs de achterkant
    if(L === 1) sc.add('main', 0, sc.shadow(14, 2, 11, 7, 3) + sc.box(14, 2, 0, 11, 7, 5, '#a9794b') + sc.line([1.4, 2.8].map(z => [[14, 9, z], [25, 9, z], [25, 2, z]]), '#8a6039', 0.6) + sc.door('y', 9, 18, 3, 3.8, '#5d4128') + sc.poly([[13, 1, 5], [26, 1, 5], [26, 10, 5], [13, 10, 5]], '#6d4a2c') + sc.poly([[13, 1, 6], [26, 1, 6], [26, 10, 5.2], [13, 10, 5.2]], '#8f6a45'), [20, 9]);
    if(L === 2) sc.add('main', 0, sc.building(14, -1, 26, 10, 1, 5.5, { wall: '#d8a37a', band: sc.main, win: { w: 2.6, gap: 2, lo: 0.4 } }) + sc.door('y', 9, 19), [26, 9]);
    if(L === 3) sc.add('main', 0, sc.building(14, -3, 36, 12, 1, 6, { wall: '#eadfce', band: sc.main, win: { w: 2.8, gap: 2 } }) + sc.door('y', 9, 20), [32, 9]);
    if(L === 4) sc.add('main', 0, sc.building(14, -4, 44, 13, 1, 6.5, { wall: '#eef1f4', band: sc.main, win: { w: 3, gap: 1.8 } }) + sc.door('y', 9, 20) + sc.airco(34, 0, 7), [36, 9]);
    if(L === 5) sc.add('main', 0, sc.building(14, -4, 44, 13, 1, 6.5, { wall: '#eef1f4', band: sc.main, win: { w: 3, gap: 1.8 } }) + sc.door('y', 9, 20) + sc.airco(34, 0, 7) + sc.solar(42, -2, 7.1, 3, 2), [36, 9]);
    if(L === 6 || L === 7) sc.add('main', 0, sc.building(14, -8, 46, 17, 2, 6, { wall: '#eef1f4', band: sc.main, win: { w: 3.4, gap: 1.2 } }) + sc.building(30, 6, 12, 5, 2, 6.6, { glass: 1, band: sc.main }) + sc.door('y', 11, 36, 4) + sc.solar(46, -5, 12.6, 3, 2) + sc.airco(18, -4, 12.6) + sc.text('y', 9.2, 22, 9.6, 'TRAINING', 3.4, 14, '#1e293b', { lit: 0.6 }), [36, 12]);
    if(L === 8) sc.add('main', 0, sc.building(10, -14, 56, 23, 2, 6, { wall: '#f3f5f7', band: sc.main, win: { w: 3.6, gap: 1 } }) + sc.building(20, -10, 36, 14, 2, 5.5, { z: 12.5, glass: 1, band: sc.main, wall: '#f3f5f7', bandH: 2 })
        + sc.building(30, 6, 14, 6, 2, 6.8, { glass: 1, band: sc.main }) + sc.door('y', 12, 37, 5) + sc.solar(24, -7, 24.2, 6, 2) + sc.solar(48, -11, 12.6, 1, 1), [38, 12]);
    // Krachthonk met glasgevel (level 5+)
    if(L >= 5) {
        const gx = L === 8 ? 72 : 66, gw = L >= 7 ? 32 : 26, fl = L === 8 ? 2 : 1;
        sc.add('gym', 0.5, sc.building(gx, -7, gw, 16, fl, L === 8 ? 6 : 8.5, { glass: 1, wall: '#39465a', band: sc.main, roof: '#8c98a6' }) + sc.text('x', gx + gw + 0.1, 1, fl === 2 ? 11.3 : 7.9, 'GYM', 2.6, 10, '#ffffff', { lit: 0.9 }) + (L >= 7 ? sc.airco(gx + 4, -4, fl * 6 + (fl === 1 ? 3 : 0.6)) : ''), [gx + 14, 10]);
    }
    // Indoorhal (level 7+)
    if(L >= 7) sc.add('hall', -1, vault(sc, L === 8 ? -44 : -38, L === 8 ? 12 : 20, L === 8 ? 42 : 34, L === 8 ? 66 : 50, L === 8 ? 19 : 15, { ribs: L === 8 ? 8 : 6 }), [-18, L === 8 ? 78 : 70]);

    // Dug-outs
    if(L >= 3) sc.add('dugout', 1, [36, 56].map(x => sc.box(x, 20.2, 0, 9, 1.6, 2.4, '#5f6d7e', { top: '#bcd9ea' })).join(''));
    // Hekwerk en ballenvangers
    const fl = [], net = [];
    if(L >= 2) { const x1 = L >= 3 ? 138 : AX + AW + 3; fl.push([[9, 76, 1.8], [x1, 76, 1.8]], [[x1, 20, 1.8], [x1, 76, 1.8]]); for(let t = 9; t <= x1; t += 6.45) fl.push([[t, 76, 0], [t, 76, 1.8]]); for(let t = 20; t <= 76; t += 7) fl.push([[x1, t, 0], [x1, t, 1.8]]); sc.add('fence', 20, sc.line(fl, L >= 5 ? '#3c4a5c' : '#f1f4f7', 0.9, { lit: 0.15 })); }
    if(L >= 4) {
        net.push(sc.poly([[90, 34, 0], [90, 62, 0], [90, 62, 8], [90, 34, 8]], '#dbe4ec', { op: 0.28 }) + sc.line([[[90, 34, 0], [90, 34, 8], [90, 62, 8], [90, 62, 0]], [[90, 48, 0], [90, 48, 8]]], '#b7c3cf', 0.8, { lit: 0.3 }));
        sc.add('net', 5, net.join(''));
    }
    // Lichtmasten
    if(L >= 4) {
        const h = 17 + (L - 4) * 2.5, o = { w: 5.5, rows: 2, glow: 20 + L, lw: 1.5 };
        [[12, 21, 2, 'a'], [88, 21, 3, 'b'], [10, 78, 22, 'c'], [91, 78, 24, 'd']].forEach(([x, y, d, k]) => sc.add('mast-' + k, d, sc.mast(x, y, h, o), [x, y]));
        if(L >= 6) [[137, 21, 4, 'e'], [139, 78, 25, 'f']].forEach(([x, y, d, k]) => sc.add('mast-' + k, d, sc.mast(x, y, h, o), [x, y]));
    }
    // Zandbak + hersteloefeningen voor het veld (level 5+), atletiekbaan vanaf 8
    if(L >= 5) {
        sc.add('sand', 21, sc.strip(40, 79.5, 26, 8, '#f3efe2') + sc.strip(41, 80.5, 24, 6, '#e3c78d') + sc.person(48, 83.5, sc.main) + sc.person(58, 83, '#f97316'), [53, 84]);
    }
    if(L >= 6) {
        const l = []; for(let i = 1; i < 4; i++) l.push([[96, 79.5 + i * 2, 0], [138, 79.5 + i * 2, 0]]);
        sc.add('track', 21.5, sc.strip(96, 79.5, 42, 8, '#c4553d') + sc.line(l, '#f6e3dd', 0.6) + sc.person(108, 81, sc.main) + sc.person(121, 85, sc.main), [116, 84]);
    }
    if(L >= 8) { // buitenbad
        sc.add('pool', 6, sc.strip(110, -8, 26, 18, '#e6eaec') + sc.strip(113, -5, 20, 12, '#4cc3e0', { lit: 0.6 }) + sc.line([[[113, -1, 0], [133, -1, 0]], [[113, 3, 0], [133, 3, 0]]], '#e9fbff', 0.7, { lit: 0.6 }), [122, 2]);
    }
    // Parkeren + vlaggen
    if(L >= 3) {
        const n = [0, 0, 0, 3, 4, 6, 7, 8, 9][L], r = rng(41); let park = sc.strip(142, 92 - n * 5.2, 11, n * 5.2 + 1, '#747e8a');
        for(let i = n - 1; i >= 0; i--) if(r() < 0.85) park += sc.car(143.5, 92 - (i + 1) * 5.2 + 1, CARS[Math.floor(r() * CARS.length)], 'x');
        sc.add('parking', 27, park);
    }
    sc.add('cars', 30, sc.car(30, roadY + 7, '#2c5f9e', 'x') + (L >= 6 ? sc.car(84, roadY + 1.4, sc.main, 'x', 16) : ''));
    if(L >= 6) [[6, 8], [6, 12], [6, 16]].slice(0, L - 5).forEach(([x, y], i) => sc.add('flag' + i, 1.5, sc.flag(x, y - 2, 16, sc.main, lum(sc.sec) < 0.2 ? '#f8fafc' : sc.sec)));

    forest(sc, 12, 26, 4.9, (x, y) => {
        if(x > -50 && x < 142 && y > -20 && y < roadY - 6) return 0;
        if(y > roadY - 8 && y < roadY + 18 || x > 138 && x < 166 && y > 34 && y < roadY) return 0;
        return y >= roadY + 18 ? 0.4 : 0.85;
    });
    [[-8, -8, 5, 0, 6], [-18, 8, 5, 1, 6], [-24, 26, 5.4, 0, 6], [-12, 36, 5, 2, 6], [-28, 44, 5, 1, 6], [-14, 56, 5.4, 0, 6], [-24, 68, 5, 2, 6], [-10, 80, 5, 0, 6],
     [34, -4, 4.6, 0, 1], [48, 0, 5, 2, 2], [62, -2, 5, 1, 3], [76, 2, 5, 0, 4], [92, 0, 5, 2, 4], [106, -2, 5.2, 0, 5], [104, 34, 5, 0, 2], [116, 48, 5.4, 2, 2], [102, 62, 5, 1, 2], [124, 30, 5, 0, 2], [128, 66, 5, 0, 2],
     [122, -2, 5, 1, 7], [134, 4, 4.8, 0, 7], [24, 86, 4.4, 0, 8], [32, 84, 4, 2, 4], [74, 86, 4.6, 0, 8], [84, 84, 4.4, 1, 8], [104, 86, 4.4, 2, 5], [124, 85, 4.6, 0, 5]].forEach(([x, y, r, k, until], i) => {
        if(L > until) return;
        const front = y > 76 || x > 138, right = x > 90 && y > 12;
        sc.add('tree' + i, (front ? 26 : right ? 4 : y < -10 || x < -45 ? -20 : -0.5) + (x + y) / 1000, sc.tree(x, y, r, k));
    });
}

// ---------------------------------------------------------------------------
// MEDISCH GEBOUW
// ---------------------------------------------------------------------------
function ambulance(sc, x, y) {
    return sc.shadow(x, y, 11, 5, 1.5) + sc.box(x, y, 0.8, 11, 5, 2, '#f6f7f9') + sc.box(x, y + 0.2, 2.8, 8, 4.6, 2.4, '#ffffff') + sc.box(x + 8, y + 0.4, 2.8, 2, 4.2, 1.4, '#3b5068')
        + sc.polys([sc.onFace('y', y + 5, x, x + 11, 1.6, 2.4)], '#e8b923', { lit: 0.4 }) + sc.cross('y', y + 4.85, x + 4, 4, 0.95)
        + sc.dots([[x + 3, y + 5, 0.8], [x + 8.6, y + 5, 0.8]], '#1f2937', 3.4) + `<g class="b-blink">${sc.dots([[x + 7, y + 2.4, 5.7]], '#4aa8ff', 3.4, { raw: 1 })}${sc.glow(x + 7, y + 2.4, 5.7, 12, 0.8)}</g>`;
}
function helicopter(sc, x, y, z) {
    const R = (a, r = 7.5) => [x + Math.cos(a) * r, y + Math.sin(a) * r, z + 5];
    return sc.line([[[x - 2.6, y + 1.6, z + 0.3], [x + 2.6, y + 1.6, z + 0.3]], [[x - 2.6, y - 1.6, z + 0.3], [x + 2.6, y - 1.6, z + 0.3]]], '#4b5563', 1)
        + sc.box(x - 9, y - 0.5, z + 2.4, 7, 1, 0.9, '#f5c518', { lit: 0.4 }) + sc.box(x - 9.6, y - 0.4, z + 2.4, 1.4, 0.8, 3, '#e0a80d', { lit: 0.4 })
        + sc.box(x - 2.6, y - 1.6, z + 1, 5.4, 3.2, 3, '#f5c518', { lit: 0.45, top: '#ffe06b' }) + sc.polys([sc.onFace('y', y + 1.6, x + 0.4, x + 2.4, z + 2, z + 3.6), sc.onFace('x', x + 2.8, y - 1.3, y + 1.3, z + 2, z + 3.6)], '#2b4a66', { lit: 0.4 })
        + sc.line([[R(0.5), R(0.5 + Math.PI)], [R(0.5 + Math.PI / 2), R(0.5 + Math.PI * 1.5)]], '#39424e', 1.3, { lit: 0.3 });
}

function drawMedical(sc, L) {
    const roadY = 46, W = '#f1f4f7', G = '#0f9d6b';
    sc.add('ground', -100, ground(sc, { seed: 37, grass: '#7db862' }) + road(sc, roadY, 11));
    let path = sc.strip(-3, 8, 6, roadY - 11, L >= 3 ? '#d6dadb' : '#cdbb95');
    if(L >= 3) path += sc.strip(-26, 24, 52, 12, '#7a8490') + sc.strip(-26, 35, 52, 1.2, '#cbd0d3');
    if(L >= 4) path += sc.strip(-30, 8, 60, 16, '#d9dddf');
    if(L >= 7) path += sc.strip(-40, 8, 92, 16, '#dde1e3');
    sc.add('paths', -90, path);

    if(L === 1) {
        sc.add('main', 0, sc.shadow(-10, -5, 20, 10, 4) + sc.box(-10, -5, 0.8, 20, 10, 8, '#e9edf1') + sc.line(Array.from({ length: 9 }, (_, i) => [[-8 + i * 2, 5, 1.2], [-8 + i * 2, 5, 8.4]]), '#cfd6dd', 0.7)
            + sc.windows('y', 5, 2.5, 8.5, 0.8, 1, 8, { w: 5, lo: 0.4, hi: 0.75, on: 1 }) + sc.door('y', 5, 0, 3.6, 6.2) + sc.windows('x', 10, -3, 3, 0.8, 1, 8, { w: 4, lo: 0.4, hi: 0.75, on: 1 }) + sc.cross('y', 5.1, -6, 5.6, 2)
            + sc.poly([[-10.5, -5.5, 8.8], [10.5, -5.5, 8.8], [10.5, 5.5, 8.8], [-10.5, 5.5, 8.8]], '#c2cad3') + sc.strip(-2.4, 5, 4.8, 2, '#b4bcc5'), [0, 6]);
        sc.add('bench', 3, sc.box(12, 9, 0.9, 8, 2, 0.6, '#a9794b') + sc.person(14.5, 9.8, sc.main, { h: 3.4, z: 0.8 }) + sc.person(5, 12, '#f8fafc', { h: 3.8 }));
    }
    if(L === 2 || L === 3) {
        const x = L === 2 ? -13 : -19, w = L === 2 ? 26 : 38, d = 14, y = -9, h = 7.5, rz = L === 2 ? 14 : 14.5, Y = y + d, X = x + w, mid = y + d / 2;
        sc.add('main', 0, sc.shadow(x, y, w, d, 5) + sc.box(x, y, 0, w, d, h, '#d99a72') + sc.windows('y', Y, x + 1.5, -3, 0, 1, h, { w: 3.2, gap: 2, on: 1 }) + sc.windows('y', Y, 3.4, X - 1.5, 0, 1, h, { w: 3.2, gap: 2, on: 1 }) + sc.windows('x', X, y + 2, Y - 2, 0, 1, h, { w: 3.4, gap: 2 })
            + sc.door('y', Y, 0, 4, 5.4)
            + sc.poly([[X, y, h], [X, Y, h], [X, mid, rz - 0.8]], '#c98a63') + sc.poly([[x - 1, Y + 1.2, h - 0.6], [X + 1, Y + 1.2, h - 0.6], [X + 1, mid, rz], [x - 1, mid, rz]], '#5b6b80') + sc.poly([[x - 1, y - 1.2, h - 0.6], [X + 1, y - 1.2, h - 0.6], [X + 1, mid, rz], [x - 1, mid, rz]], '#4a586b')
            + sc.line([0.33, 0.66].map(f => [[x - 1, Y + 1.2 - (d / 2 + 1.2) * f, h - 0.6 + (rz - h + 0.6) * f], [X + 1, Y + 1.2 - (d / 2 + 1.2) * f, h - 0.6 + (rz - h + 0.6) * f]]), '#4d5c70', 0.7)
            + sc.box(-4.5, Y, 5.8, 9, L === 3 ? 6 : 3, 0.9, sc.main, { lit: 0.4 }) + sc.line([[[-4, Y + (L === 3 ? 5.6 : 2.7), 0], [-4, Y + (L === 3 ? 5.6 : 2.7), 5.8]], [[4, Y + (L === 3 ? 5.6 : 2.7), 0], [4, Y + (L === 3 ? 5.6 : 2.7), 5.8]]], '#dfe5eb', 1.2)
            + sc.box(-2.6, Y + 0.4, 6.7, 5.2, 0.8, 5.2, G, { lit: 1 }) + sc.cross('y', Y + 1.25, 0, 9.3, 2.4), [0, 8]);
    }
    const main = { 4: [-20, -12, 40, 18, 2], 5: [-20, -12, 40, 18, 2], 6: [-22, -14, 42, 20, 3], 7: [-24, -15, 44, 21, 4], 8: [-24, -16, 44, 22, 5] }[L];
    if(main) {
        const [x, y, w, d, fl] = main, fh = 6.4, Y = y + d, X = x + w, H = fl * fh;
        let s = sc.building(x, y, w, d, fl, fh, { wall: W, band: sc.main, win: { w: 3.2, gap: 1.5, lo: 0.28, hi: 0.78, on: 0.65 } });
        // Glazen entreehal met luifel
        const gw = L >= 7 ? 13 : 10, gh = L >= 7 ? Math.min(fl, 4) : fl;
        s += sc.building(-gw / 2, Y - 1, gw, 4, gh, fh, { glass: 1, wall: W, band: G }) + sc.door('y', Y + 3, 0, 5, 5.4);
        s += sc.box(-gw / 2 - 2, Y + 3, 6.2, gw + 4, 5, 0.9, sc.main, { lit: 0.5 }) + sc.line([[[-gw / 2 - 1, Y + 7.5, 0], [-gw / 2 - 1, Y + 7.5, 6.2]], [[gw / 2 + 1, Y + 7.5, 0], [gw / 2 + 1, Y + 7.5, 6.2]]], '#eef2f5', 1.3, { lit: 0.3 });
        // Kruis op de gevel
        s += sc.cross('y', Y + 0.1, x + 6.5, H - 5.6, 3.6) + (L >= 6 ? sc.cross('x', X + 0.1, y + d / 2, H - 5.6, 3.4) : '');
        if(L < 8) s += sc.airco(x + 4, y + 4, H + 0.6) + (L >= 5 ? sc.solar(x + w - 18, y + 3, H + 0.7, 3, 2) : '');
        sc.add('main', 0, s, [0, Y + 4]);
        if(L === 8) { // helikopterplatform op het dak
            const hx = -2, hy = y + 10.5, z = H + 0.6;
            sc.add('helipad', 0.2, sc.ellipse(hx, hy, z + 1.6, 10.8, '#8a95a3') + sc.ellipse(hx, hy, z + 2.4, 10.4, '#56616f', { stroke: '#ffffff', sw: 1.4, lit: 0.3 })
                + sc.dots(Array.from({ length: 12 }, (_, i) => [hx + Math.cos(i / 6 * Math.PI) * 10, hy + Math.sin(i / 6 * Math.PI) * 10, z + 2.6]), '#ffe27a', 1.7, { raw: 1 }) + helicopter(sc, hx + 1, hy, z + 2.6), [hx, hy]);
        }
    }
    // Revalidatiezaal rechts (level 5+): laag en van glas, vanaf 7 twee lagen
    if(L >= 5) {
        const x = L === 5 ? 21.5 : L === 6 ? 21.5 : 21.5, w = [0, 0, 0, 0, 0, 20, 23, 26, 28][L], fl = L >= 7 ? 2 : 1;
        sc.add('wing', 1, sc.building(x, -8, w, 16, fl, fl === 2 ? 6.4 : 8.5, { glass: 1, wall: '#e6ebf0', band: sc.main, mullion: 3.4 }) + (L >= 7 ? sc.airco(x + 5, -4, 13.6) + sc.airco(x + 12, -4, 13.6) : sc.solar(x + 4, -5, 9.2, 3, 2)), [x + w / 2, 10]);
    }
    // Extra vleugel links (level 7+)
    if(L >= 7) sc.add('wing-left', -0.5, sc.building(L === 8 ? -48 : -44, -8, L === 8 ? 23 : 19, 15, L === 8 ? 3 : 2, 6.4, { wall: '#dfe6ee', band: G, win: { w: 3.2, gap: 1.5 } }) + sc.solar(L === 8 ? -44 : -41, -5, (L === 8 ? 3 : 2) * 6.4 + 0.7, 4, 2), [-35, 8]);
    // Hersteltuin met bad (level 6+)
    if(L >= 6) {
        const x = L >= 7 ? 54 : 49;
        sc.add('pool', 2, sc.strip(x, -8, 18, 20, '#e8ecee') + sc.strip(x + 2.5, -5.5, 13, 15, '#49c2df', { lit: 0.65 }) + sc.line([0, 4, 8].map(t => [[x + 4, -3 + t, 0], [x + 14, -3 + t, 0]]), '#e6fbff', 0.8, { lit: 0.6 }) + sc.dots([[x + 8, 1, 0.4]], '#eec39a', 3), [x + 9, 4]);
    }
    if(L >= 3) sc.add('ambulance', 10, ambulance(sc, L >= 4 ? 8 : 9, 26.5), [14, 32]);
    if(L >= 7) sc.add('ambulance2', 10.1, ambulance(sc, 23, 26.5), [29, 32]);
    // Geparkeerde auto's
    if(L >= 4) { const n = [0, 0, 0, 0, 2, 3, 3, 4, 4][L], r = rng(15); let c = ''; for(let i = 0; i < n; i++) c += sc.car(-24 + i * 6, 26, CARS[Math.floor(r() * CARS.length)], 'y'); sc.add('parked', 9, c); }
    sc.add('cars', 30, sc.car(-34, roadY + 6.4, '#2c5f9e', 'x') + (L >= 5 ? sc.car(30, roadY + 1.2, '#e2e8f0', 'x') : ''));
    // Mensen
    if(L >= 2) sc.add('people', 8, [[-6, 14, '#f8fafc'], [6, 17, sc.main], [-9, 18, sc.main], [12, 13, '#f8fafc'], [-15, 15, '#5aa9a0'], [18, 18, sc.main]].slice(0, L).map(([x, y, c]) => sc.person(x, y, c, { h: 3.6 })).join(''));
    if(L >= 6) [[-29, 1], [-42, 2]].forEach(([x, k]) => sc.add('flag' + k, 8.5, sc.flag(x, 22, 15, k === 1 ? sc.main : G, '#f8fafc')));

    forest(sc, 8, 38, 4.2, (x, y) => {
        if(x > -54 && x < 84 && y > -22 && y < 40) return 0;
        if(y > roadY - 8 && y < roadY + 24) return 0;
        return y >= roadY + 24 ? 0.45 : 0.85;
    });
    [[-22, -6, 4.6, 0, 2], [-30, 4, 4.4, 2, 4], [18, -8, 4.8, 1, 2], [26, -2, 4.8, 0, 4], [34, 8, 4.4, 2, 4], [-34, -10, 5, 1, 6], [-44, 2, 5, 0, 6], [46, -12, 4.6, 0, 4], [52, 4, 4.4, 1, 4], [-16, 22, 3.6, 0, 2], [14, 22, 3.8, 2, 2], [60, -4, 4.8, 2, 5], [-52, 14, 4.8, 2, 8],
     [-36, 30, 4, 0, 8], [-46, 34, 4.4, 1, 8], [38, 31, 3.8, 0, 6], [48, 33, 4, 2, 8], [58, 26, 4.2, 0, 5], [64, 33, 4, 1, 8], [78, 30, 4.2, 0, 8], [-58, 26, 4.8, 0, 8]].forEach(([x, y, r, k, until], i) => {
        if(L > until) return;
        sc.add('tree' + i, (y < -20 || x < -50 ? -20 : y > 18 ? 12 : x > 20 ? 3 : -0.8) + (x + y) / 1000, sc.tree(x, y, r, k));
    });
}

// ---------------------------------------------------------------------------
const DRAW = { stadium: drawStadium, training: drawTraining, medical: drawMedical };
const CAMERA = {
    stadium:  { cx: PL / 2, cy: PW / 2, sy: 139, s: 1.44, elev: 46 },
    training: { cx: 54, cy: 42, sy: 140, s: 1.6, elev: 42 },
    medical:  { cx: 8, cy: 6, sy: 158, s: 2.75, elev: 34 }
};

export const Buildings = {
    stageName(type, level) { return STAGES[type][Math.max(1, Math.min(MAX_LEVEL, level)) - 1]; },

    _parts(type, level, ctx) {
        const sc = new Scene({ ...CAMERA[type], night: ctx.night, main: ctx.main, sec: ctx.sec });
        DRAW[type](sc, Math.max(1, Math.min(MAX_LEVEL, level)), ctx);
        return { sc, parts: sc.parts.map((p, i) => ({ ...p, i })).sort((a, b) => a.depth - b.depth || a.i - b.i) };
    },

    // ctx: { main, sec, name, night }. prevLevel = toon de bouwanimatie vanaf dat level.
    svg(type, level, ctx, prevLevel = null) {
        const { sc, parts } = this._parts(type, level, ctx);
        const defs = `<defs><radialGradient id="b-glow"><stop offset="0" stop-color="#fff6cf" stop-opacity=".95"/><stop offset=".25" stop-color="#ffedb0" stop-opacity=".45"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></radialGradient></defs>`;
        let body = '';
        if(prevLevel === null) body = parts.map(p => p.svg).join('');
        else {
            const old = this._parts(type, prevLevel, ctx).parts, oldBy = new Map(old.map(p => [p.key, p])), nowBy = new Map(parts.map(p => [p.key, p]));
            const all = [...old.filter(p => !nowBy.has(p.key) || nowBy.get(p.key).svg !== p.svg).map(p => ({ ...p, st: 'old' })),
                         ...parts.map(p => ({ ...p, st: oldBy.has(p.key) && oldBy.get(p.key).svg === p.svg ? 'same' : 'new' }))]
                .sort((a, b) => a.depth - b.depth || (a.st === 'old' ? 0 : 1) - (b.st === 'old' ? 0 : 1) || a.i - b.i);
            let n = 0;
            body = all.map(p => {
                if(p.st === 'same') return p.svg;
                if(p.st === 'old') return `<g class="b-old">${p.svg}</g>`;
                if(p.depth < -50) return `<g class="b-fade">${p.svg}</g>`; // grond, velden en paden: rustig overvloeien
                const i = Math.min(n++, 14), dust = p.at ? [-9, 0, 10].map((dx, k) => { const [u, v] = sc.xy(p.at[0], p.at[1]); return `<circle class="b-dust" style="--i:${i}; --k:${k}" cx="${(u + dx * 1.6).toFixed(1)}" cy="${(v - (k === 1 ? 4 : 0)).toFixed(1)}" r="${k === 1 ? 13 : 9}"/>`; }).join('') : '';
                return `<g class="b-new" style="--i:${i}">${p.svg}</g>${dust}`;
            }).join('');
        }
        const label = `${this.stageName(type, level)}, level ${level}`;
        return `<svg class="b-scene" viewBox="0 0 ${VW} ${VH}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid slice">${defs}${body}</svg>`;
    }
};
