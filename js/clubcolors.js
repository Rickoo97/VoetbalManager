// Clubkleuren kiezen: op het startscherm en later bij je shirt op Sponsors.
// Kies je niets, dan horen de kleuren bij de clubnaam (UTILS.autoColors).
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { Engine } from './engine.js';
import { UI } from './ui.js';

const SWATCHES = {
    '#ef4444': 'Rood', '#9f1239': 'Bordeaux', '#f97316': 'Oranje', '#eab308': 'Geel', '#22c55e': 'Groen', '#166534': 'Donkergroen', '#06b6d4': 'Lichtblauw',
    '#3b82f6': 'Blauw', '#1e40af': 'Donkerblauw', '#a855f7': 'Paars', '#ec4899': 'Roze', '#1f2937': 'Zwart', '#f3f4f6': 'Wit'
};
const PARTS = { main: 'Hoofdkleur', sec: 'Tweede kleur' };

export const ClubColors = {
    // Waar je mee bezig bent: { name, main, sec, part: 'main' | 'sec', chosen, typed }
    draft: null,

    // Startscherm: de keuze blijft staan als het scherm opnieuw getekend wordt (bijv. bij een ander save-slot)
    startHtml() {
        if(!this.draft) { this.draft = { part: 'main', chosen: false }; this.rename('FC Breda'); }
        return this._html(true);
    },
    rename(typed) {
        const name = Store.cleanClubName(typed);
        Object.assign(this.draft, { typed, name }, this.draft.chosen ? {} : UTILS.autoColors(name));
        this.paint();
    },
    // Voor Store.startGame: niets gekozen = null, dan horen de kleuren bij de naam
    choice() { const d = this.draft; return d?.chosen ? { main: d.main, sec: d.sec } : null; },

    // Lopende carrière
    open() {
        const name = Store.state.club.name;
        this.draft = { name, ...UTILS.clubColors(name), part: 'main', chosen: true };
        UI.modalQueue.push({ title: '🎨 Clubkleuren', html: this._html(false), buttons: [
            { label: 'Annuleren', class: 'secondary', cancel: true },
            { label: 'Bewaar', class: 'primary', onClick: () => {
                Store.state.clubColors = { ...Store.state.clubColors, [name]: this.choice() };
                Store.save(); UI.render();
                UI.toast('Clubkleuren aangepast');
            } }
        ] });
        UI._processModalQueue();
    },

    _html(fresh) {
        const el = document.createElement('div');
        el.innerHTML = `<div class="cc" data-fresh="${fresh ? 1 : ''}">
            <div class="cc-top"><div class="cc-kit"></div>
                <div class="cc-side"><div class="cc-club"></div>${Object.entries(PARTS).map(([k, label]) =>
                    `<button type="button" class="cc-part" data-color-part="${k}"><span class="cc-dot"></span><span>${label}<small></small></span></button>`).join('')}</div></div>
            <div class="cc-grid" role="group">${Object.entries(SWATCHES).map(([hex, label]) =>
                `<button type="button" class="cc-swatch" data-color="${hex}" style="background:${hex}" aria-label="${label}" title="${label}"></button>`).join('')}
                <label class="cc-swatch cc-free" title="Eigen kleur"><input type="color" data-color-free aria-label="Eigen kleur"></label></div></div>`;
        this.paint(el);
        return el.innerHTML;
    },

    // Alleen bijwerken wat verandert: zo blijft de kleurkiezer van je telefoon open terwijl je schuift
    paint(root = document) {
        const d = this.draft, cc = root.querySelector('.cc');
        const badge = root.querySelector('[data-cc-badge]');
        if(badge) badge.innerHTML = UTILS.getClubBadge(d.name, 60, d);
        if(!cc) return;
        cc.querySelector('.cc-kit').innerHTML = Engine.renderKit('front', { size: 104, colors: d, club: cc.dataset.fresh ? d.name : '' });
        cc.querySelector('.cc-club').innerHTML = `${UTILS.getClubBadge(d.name, 28, d)}<span>${UTILS.escapeHtml(d.name)}</span>`;
        const mark = (el, on) => { el.classList.toggle('active', on); el.setAttribute('aria-pressed', on); };
        cc.querySelectorAll('[data-color-part]').forEach(b => {
            const hex = d[b.dataset.colorPart];
            mark(b, b.dataset.colorPart === d.part);
            b.querySelector('.cc-dot').style.background = hex;
            b.querySelector('small').textContent = SWATCHES[hex] || 'Eigen kleur';
        });
        const now = d[d.part], free = cc.querySelector('.cc-free'), input = free.firstElementChild;
        cc.querySelector('.cc-grid').setAttribute('aria-label', PARTS[d.part]);
        cc.querySelectorAll('[data-color]').forEach(b => mark(b, b.dataset.color === now));
        free.classList.toggle('active', !SWATCHES[now]);
        free.style.background = SWATCHES[now] ? '' : now;
        input.value = now;
        input.setAttribute('value', now);
    },

    pick(hex) {
        Object.assign(this.draft, { [this.draft.part]: hex.toLowerCase(), chosen: true });
        this.paint();
    },
    handleClick(t) {
        const part = t.closest('[data-color-part]'), swatch = t.closest('[data-color]');
        if(part) { this.draft.part = part.dataset.colorPart; this.paint(); }
        else if(swatch) this.pick(swatch.dataset.color);
        else if(t.closest('[data-club-colors]')) this.open();
        else return false;
        return true;
    },
    handleInput(t) {
        if(t.id === 'inp-name') this.rename(t.value);
        else if(t.matches('[data-color-free]')) this.pick(t.value);
    }
};
