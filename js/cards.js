// Spelerskaarten in FIFA-stijl: rating groot, positie, vorm, gezicht, kerncijfers.
// Brons < 60, zilver 60-69, goud 70-79, elite 80+. Wordt gebruikt in de selectie
// (kaartweergave) en bij het onthullen van een nieuwe speler (aankoop of jeugd).
import { UTILS } from './utils.js';
import { Store } from './store.js';

const esc = (s) => UTILS.escapeHtml(s);

export const Cards = {
    tier(ovr) {
        if(ovr >= 80) return 'elite';
        if(ovr >= 70) return 'gold';
        if(ovr >= 60) return 'silver';
        return 'bronze';
    },

    tierLabel(t) {
        return { elite: 'Elite', gold: 'Goud', silver: 'Zilver', bronze: 'Brons' }[t] || '';
    },

    formIcon(form) {
        const f = form || 0;
        if(f >= 2) return `<span class="pc-form up" title="Topvorm">▲▲</span>`;
        if(f === 1) return `<span class="pc-form up" title="Goede vorm">▲</span>`;
        if(f === -1) return `<span class="pc-form down" title="Matige vorm">▼</span>`;
        if(f <= -2) return `<span class="pc-form down" title="Slechte vorm">▼▼</span>`;
        return '';
    },

    // Groeiruimte op de kaart: 3 blokjes, of een donkere balk zodra de speler aan zijn plafond zit
    growthHtml(level) {
        if(level <= 0) return `<div class="pc-growth pc-growth-max" title="Kan niet verder groeien">Plafond</div>`;
        const label = ['', 'weinig', 'redelijk', 'veel'][level];
        return `<div class="pc-growth" title="Groeiruimte: ${label}"><span>Groei</span><span class="pc-growth-bars" role="img" aria-label="Groeiruimte: ${label}">${[1, 2, 3].map(i => `<i class="${i <= level ? 'on' : ''}"></i>`).join('')}</span></div>`;
    },

    // opts: { size: 'sm'|'md'|'lg', ovrLabel: tekst i.p.v. de rating (bijv. "60-70"), growth: 0-3 (Engine.growthLevel), cond: html (Engine.condHtml), footer: html, badge: html }
    render(p, opts = {}) {
        const t = this.tier(p.ovr);
        const size = opts.size || 'md';
        const surname = String(p.name || '').split(' ').slice(-1)[0];
        const ovr = opts.ovrLabel || p.ovr;
        const faceSize = size === 'lg' ? 76 : size === 'sm' ? 40 : 54;
        return `<div class="pcard pcard-${t} pcard-${size}" title="${esc(p.name)} — ${this.tierLabel(t)}">
            <div class="pc-top">
                <div class="pc-ovr-block">
                    <div class="pc-ovr${opts.ovrLabel ? ' pc-ovr-range' : ''}">${ovr}</div>
                    <div class="pc-pos">${esc(p.pos)}</div>
                    <div class="pc-flag">${p.flag || ''}</div>
                    <div class="pc-agebox">${p.age} jr</div>
                </div>
                <div class="pc-face">${UTILS.getPlayerFace(p, faceSize, { club: opts.club || Store.state.club.name })}</div>
                ${opts.badge ? `<div class="pc-badge">${opts.badge}</div>` : ''}
            </div>
            <div class="pc-name">${esc(surname)} ${this.formIcon(p.form)}</div>
            <div class="pc-stats">
                <div><span>AAN</span><b>${opts.ovrLabel ? '?' : (p.att ?? '-')}</b></div>
                <div><span>VER</span><b>${opts.ovrLabel ? '?' : (p.def ?? '-')}</b></div>
                <div><span>SNL</span><b>${opts.ovrLabel ? '?' : (p.spd ?? '-')}</b></div>
            </div>
            ${opts.growth !== undefined ? this.growthHtml(opts.growth) : ''}
            ${opts.cond ? `<div class="pc-cond"><span>Conditie</span>${opts.cond}</div>` : ''}
            ${opts.footer ? `<div class="pc-footer">${opts.footer}</div>` : ''}
        </div>`;
    },

    // Onthullingsmoment: kaart draait om (CSS-animatie) in een melding
    revealHtml(p, intro = '', extra = '') {
        return `<div class="pc-reveal">
            ${intro ? `<div class="pc-reveal-intro">${intro}</div>` : ''}
            <div class="pc-flip"><div class="pc-flip-inner">
                <div class="pc-flip-back"><div class="pcard pcard-back pcard-lg"><div class="pc-back-logo">VM</div></div></div>
                <div class="pc-flip-front">${this.render(p, { size: 'lg' })}</div>
            </div></div>
            <div class="pc-reveal-tier pc-tier-${this.tier(p.ovr)}">${this.tierLabel(this.tier(p.ovr))}kaart</div>
            ${extra ? `<div class="pc-reveal-extra">${extra}</div>` : ''}
        </div>`;
    },
};
