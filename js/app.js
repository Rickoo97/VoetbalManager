// Alles wat het spel tot een app op je telefoon maakt: installeren, je carrière meenemen uit Safari,
// updates, de terugknop, het toetsenbord en netjes verdergaan na het wisselen van app.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { Engine } from './engine.js';
import { UI } from './ui.js';
import { icon } from './icons.js';

const media = q => !!(window.matchMedia && window.matchMedia(q).matches);
const DAY = 24 * 60 * 60 * 1000;

// Vraag aan de service worker; null als er binnen `wait` ms geen antwoord komt
const ask = (worker, msg, wait = 4000) => new Promise(done => {
    const ch = new MessageChannel();
    ch.port1.onmessage = e => done(e.data);
    setTimeout(() => done(null), wait);
    worker.postMessage(msg, [ch.port2]);
});

export const App = {
    update: null,   // { version, apply } zodra er een nieuwe versie klaarstaat

    init() {
        document.addEventListener('touchstart', () => {}, { passive: true }); // zonder luisteraar toont iOS geen :active
        this._initInstall();
        this._initBack();
        this._initKeyboard();
        this._initReturn();
        this._initUpdates().catch(err => console.warn('Service worker registratie mislukt:', err));
    },

    // ------------------------------------------------------------------
    // INSTALLEREN
    // ------------------------------------------------------------------
    isApp() { return navigator.standalone === true || media('(display-mode: standalone)') || media('(display-mode: fullscreen)'); },
    isApple() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); },
    isTouch() { return media('(pointer: coarse)'); },

    _initInstall() {
        if(this.isApp()) localStorage.setItem('ovm_app', '1'); // Android: browser en app delen hun opslag
        window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this._prompt = e; this.refresh(); });
        window.addEventListener('appinstalled', () => { this._prompt = null; this._installed = true; this.refresh(); });
    },

    // Hoe kan dit apparaat het spel installeren? null = al gedaan, of het kan hier niet
    installWay() {
        if(this.isApp() || this._installed) return null;
        if(this._prompt) return 'prompt';
        if(localStorage.getItem('ovm_app')) return null;
        return this.isApple() ? 'apple' : this.isTouch() ? 'menu' : null;
    },

    // Melding op het overzicht: na een paar duels, en hooguit twee keer
    installDue() {
        if(!this.isTouch() || !this.installWay() || (Store.state.career?.stats?.matches || 0) < 3) return false;
        const [times, at] = (localStorage.getItem('ovm_app_later') || '0|0').split('|').map(Number);
        return times < 2 && Date.now() - at > (times ? 30 * DAY : 0);
    },
    installLater() {
        const times = parseInt(localStorage.getItem('ovm_app_later') || '0', 10) || 0;
        localStorage.setItem('ovm_app_later', `${times + 1}|${Date.now()}`);
        UI.render();
    },

    async install() {
        const way = this.installWay();
        if(way === 'prompt') {
            const p = this._prompt;
            this._prompt = null; // mag maar één keer gebruikt worden
            p.prompt();
            this._installed = (await p.userChoice).outcome === 'accepted';
            return this.refresh();
        }
        const step = (n, t) => `<li><span class="app-nr">${n}</span><div>${t}</div></li>`;
        let steps;
        if(way === 'apple') {
            const save = Store.hasGames();
            steps = [
                ...(save ? [`<strong>Neem je carrière mee.</strong> De app begint leeg.<br><button type="button" class="primary" data-app="copy">Kopieer mijn spel</button>`] : []),
                `Tik op <strong>Deel</strong> ${icon('share-2', { size: 22 })}. Zie je dat niet? Tik dan eerst op de drie puntjes <strong>•••</strong>.`,
                `Kies <strong>Zet op beginscherm</strong> en tik op <strong>Voeg toe</strong>.`,
                `Open het spel vanaf je beginscherm${save ? ' en tik op <strong>Plak mijn spel</strong>' : ''}.`
            ];
        } else {
            steps = [`Open het menu van je browser (meestal drie puntjes).`, `Kies <strong>App installeren</strong> of <strong>Toevoegen aan startscherm</strong>.`, `Open het spel vanaf je startscherm. Je carrière staat er al in.`];
        }
        UI.modalQueue.push({ title: '📱 Zet het spel op je beginscherm', html: `<ol class="app-steps">${steps.map((t, i) => step(i + 1, t)).join('')}</ol>`, buttons: [{ label: 'Sluiten', class: 'secondary' }] });
        UI._processModalQueue();
    },

    // ------------------------------------------------------------------
    // JE CARRIÈRE MEENEMEN (iPhone en iPad): Safari en de app hebben elk hun eigen opslag
    // ------------------------------------------------------------------
    copyGame(btn) {
        const text = Store.exportGames();
        const ok = () => { btn.textContent = 'Gekopieerd ✓'; btn.className = 'secondary'; };
        const fail = () => UI.toast('Kopiëren lukt niet. Gebruik Instellingen → Back-up bewaren.');
        if(!navigator.clipboard?.writeText) return fail();
        navigator.clipboard.writeText(text).then(ok, fail);
    },
    async pasteGame() {
        let text = '';
        try { text = (await navigator.clipboard.readText()).trim(); } catch(e) { /* niet toegestaan of niet ondersteund */ }
        if(text.length > 1000) return Store.importGames(text); // korter is het nooit: dan staat er iets anders op het klembord
        UI.alert('📋 Geen spel gevonden', 'Verschijnt er een knopje <strong>Plak</strong>? Tik daar dan op.<br><br>Nog niets gekopieerd? Open het spel in Safari en ga naar <strong>Instellingen</strong>. Tik bij "App op je beginscherm" op <strong>Zo werkt het</strong> en dan op <strong>Kopieer mijn spel</strong>. Kom daarna hier terug.<br><br>Heb je een back-upbestand? Kies dan onderaan "Back-up terugzetten".');
    },

    // ------------------------------------------------------------------
    // BLOKKEN IN DE SCHERMEN: worden bijgewerkt zonder het hele scherm opnieuw te tekenen
    // ------------------------------------------------------------------
    refresh() { document.querySelectorAll('[data-app-slot]').forEach(el => { el.innerHTML = this.slot(el.dataset.appSlot); }); },
    slotHtml(name, cls = '') { return `<div class="${cls}" data-app-slot="${name}">${this.slot(name)}</div>`; },
    slot(name) {
        const way = this.installWay(), apple = way === 'apple';
        const start = way === 'prompt' ? 'Installeer' : 'Zo werkt het';
        const row = (emoji, text, buttons) => `<div class="alert-row info alert-backup">${emoji} <span>${text}</span><span class="alert-actions">${buttons}</span></div>`;
        if(name === 'dashboard') {
            return (this.update ? row('✨', '<strong>Er staat een nieuwe versie klaar.</strong> Je spel blijft bewaard.', '<button type="button" class="primary" data-app="update">Bijwerken</button>') : '')
                + (this.installDue() ? row('📱', `<strong>Zet het spel op je beginscherm.</strong> ${apple ? 'Je browser kan je carrière wissen als je een week niet speelt; de app doet dat niet.' : 'Dan speel je op volledig scherm en start het meteen.'}`, `<button type="button" class="primary" data-app="install">${start}</button><button type="button" class="secondary" data-app="later">Later</button>`) : '');
        }
        if(name === 'welcome') {
            if(Store.hasGames()) return '';
            if(this.isApp() && this.isApple()) return `<div class="app-tip"><strong>Speelde je al in Safari?</strong><span class="muted">Je carrière staat daar nog. Neem hem mee naar de app.</span><button type="button" class="primary" data-app="paste">Plak mijn spel</button></div>`;
            // Op een iPhone kun je dit het best meteen doen: een carrière uit Safari verhuist niet vanzelf mee
            return apple ? `<div class="app-tip"><strong>Tip: zet het spel eerst op je beginscherm</strong><span class="muted">Dan speel je op volledig scherm en blijft je carrière bewaard.</span><button type="button" class="secondary" data-app="install">${start}</button></div>` : '';
        }
        if(name === 'settings') return way ? `<div class="card"><h3>📱 App op je beginscherm</h3>
            <p class="muted" style="font-size:13px">Speel op volledig scherm, zonder adresbalk.${apple ? ' Je carrière blijft dan ook bewaard als je een tijdje niet speelt.' : ''}</p>
            <button type="button" class="primary" data-app="install">${start}</button></div>` : '';
        // Over (onderaan Instellingen)
        return `<div class="card"><h3>ℹ️ Over</h3>
                <p class="muted" style="font-size:13px">${CONFIG.gameTitle}, versie ${CONFIG.version}. Je spel wordt na elke actie vanzelf opgeslagen en werkt ook zonder internet.</p>
                <div class="btn-row"><button type="button" class="${this.update ? 'primary' : 'secondary'}" data-app="${this.update ? 'update' : 'check'}">${this.update ? 'Nieuwe versie: bijwerken' : 'Zoek naar een update'}</button>
                <a class="btn-coffee" href="https://buymeacoffee.com/rickdekker" target="_blank" rel="noopener">☕ Koop een koffie voor mij!</a></div></div>`;
    },
    handleClick(t) {
        const btn = t.closest('[data-app]');
        if(!btn) return false;
        ({ install: () => this.install(), later: () => this.installLater(), copy: () => this.copyGame(btn), paste: () => this.pasteGame(),
           update: () => this.applyUpdate(), check: () => this.checkUpdate(true) })[btn.dataset.app]();
        return true;
    },

    // ------------------------------------------------------------------
    // UPDATES: een app op je beginscherm heeft geen verversknop
    // ------------------------------------------------------------------
    async _initUpdates() {
        const sw = navigator.serviceWorker;
        if(!sw) return;
        if(document.readyState !== 'complete') await new Promise(ok => window.addEventListener('load', ok, { once: true }));
        let had = !!sw.controller; // bij het allereerste bezoek is er nog niets om te vervangen
        sw.addEventListener('controllerchange', () => {
            if(had && !this._sameVersion && !Engine._pendingMatch) this._restart();
            had = true; this._sameVersion = false;
        });
        const reg = this._reg = await sw.register('sw.js', { updateViaCache: 'none' });
        const watch = w => w && w.addEventListener('statechange', () => { if(w.state === 'installed' && sw.controller) this._found(w); });
        reg.addEventListener('updatefound', () => watch(reg.installing));
        if(reg.waiting && sw.controller) this._found(reg.waiting); else watch(reg.installing);
        setTimeout(() => this.checkUpdate(), 5000); // pas als het spel rustig draait
    },

    // Er staat een nieuwe service worker klaar
    async _found(worker) {
        const version = await ask(worker, 'versie');
        if(version === CONFIG.version) { this._sameVersion = true; return worker.postMessage('activeer'); } // deze pagina is al nieuw
        this.update = { version, apply: () => worker.postMessage('activeer') };
        // Net geopend en nog niets aangeraakt? Dan meteen de nieuwe versie; anders melden we het alleen
        if(performance.now() < 6000 && !navigator.userActivation?.hasBeenActive && !UI.modalOpen) this.applyUpdate();
        else this.refresh();
    },

    async checkUpdate(byHand = false) {
        const ctrl = navigator.serviceWorker?.controller;
        if(!byHand && (Date.now() - (+localStorage.getItem('ovm_check') || 0) < DAY / 24 || !navigator.onLine)) return;
        if(byHand) UI.toast('Even kijken...');
        const changed = this._reg && ctrl ? await ask(ctrl, 'controleer', 20000) : null;
        if(changed !== null) localStorage.setItem('ovm_check', Date.now());
        if(changed) { this.update = this.update || { version: null, apply: () => this._restart() }; this.refresh(); }
        if(!byHand) return;
        const busy = this._reg && (this._reg.installing || this._reg.waiting);
        UI.toast(this.update || busy ? '✨ Er staat een nieuwe versie klaar' : changed === null ? 'Controleren lukt nu niet. Heb je internet?' : '✅ Je hebt de nieuwste versie');
    },

    applyUpdate() {
        if(!this.update || Engine._pendingMatch) return;
        this.update.apply();
    },
    _restart() {
        const last = +sessionStorage.getItem('ovm_restart') || 0;
        if(Date.now() - last < 5000) return; // nooit in een kringetje herladen
        sessionStorage.setItem('ovm_restart', Date.now());
        Store._closing = true;
        location.reload();
    },

    // ------------------------------------------------------------------
    // TERUGKNOP (Android) EN TERUGVEGEN (iPhone)
    // Overzicht is het beginpunt; een ander scherm ligt daar één stap bovenop en een melding nog één.
    // Terug sluit dus eerst de melding, gaat dan naar Overzicht en verlaat pas daarna het spel.
    // ------------------------------------------------------------------
    _home() { const s = Store.state; return s.ui.currentTab === 'welcome' ? 'welcome' : s.manager?.unemployed ? 'jobmarket' : 'dashboard'; },
    _depth() { return (Store.state.ui.currentTab === this._home() ? 0 : 1) + (UI.modalOpen ? 1 : 0); },

    _initBack() {
        window.addEventListener('popstate', e => {
            if(this._stepping) { this._stepping = false; return this.sync(); } // eigen stap terug, zie hieronder
            const at = e.state?.depth || 0, tab = e.state?.tab;
            if(UI.modalOpen) { if(at < this._depth() && !UI.dismissModal()) UI.toast('Maak eerst je keuze'); }
            else if(at === 0 && this._depth() > 0) this._go(this._home());
            else if(at > 0 && tab && this._depth() === 0) this._go(tab); // vooruit
            this.sync();
        });
        document.addEventListener('keydown', e => { if(e.key === 'Escape' && UI.modalOpen) UI.dismissModal(); });
        this.sync();
    },
    _go(tab) { Store.state.ui.currentTab = tab; UI.render(); },

    // Zorg dat de geschiedenis van de browser past bij wat er open staat (even wachten: meldingen volgen elkaar vaak op)
    sync() {
        clearTimeout(this._syncTimer);
        this._syncTimer = setTimeout(() => {
            if(this._stepping || Store._closing) return; // het spel herlaadt al: nu geen stappen meer zetten
            const want = this._depth(), have = history.state?.depth || 0, tab = Store.state.ui.currentTab;
            if(want < have) {
                this._stepping = true;
                history.go(want - have);
                setTimeout(() => { this._stepping = false; }, 1000); // vangnet als de browser niets terugmeldt
            }
            else if(want > have) for(let d = have + 1; d <= want; d++) history.pushState({ depth: d, tab }, '');
            else if(history.state?.tab !== tab) history.replaceState({ depth: have, tab }, '');
        }, 30);
    },

    // ------------------------------------------------------------------
    // TOETSENBORD: een melding blijft boven het toetsenbord staan
    // ------------------------------------------------------------------
    _initKeyboard() {
        const vv = window.visualViewport, root = document.documentElement;
        if(!vv || !this.isTouch()) return;
        const fit = () => {
            const open = vv.scale < 1.05 && window.innerHeight - vv.height > 120;
            root.classList.toggle('kb-open', open);
            if(open) { root.style.setProperty('--vv-top', `${vv.offsetTop}px`); root.style.setProperty('--vv-height', `${vv.height}px`); }
        };
        vv.addEventListener('resize', fit);
        vv.addEventListener('scroll', fit);
        // iOS schuift de pagina omhoog voor het toetsenbord en zet hem niet altijd terug
        document.addEventListener('focusout', () => setTimeout(() => { if(!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) window.scrollTo(0, 0); }, 80));
    },

    // ------------------------------------------------------------------
    // WISSELEN VAN APP
    // ------------------------------------------------------------------
    _initReturn() {
        // Zelfde spel in een ander venster (tabblad én app): het venster dat het laatst speelde, is de baas.
        // _closing: niet nog eens herladen als er meer wijzigingen binnenkomen, en deze oude stand niet meer opslaan
        const follow = () => {
            if(Store._closing || !Store.changedElsewhere()) return false;
            Store._closing = true;
            location.reload();
            return true;
        };
        document.addEventListener('visibilitychange', () => {
            if(document.hidden) return Store.rememberTab(); // de telefoon kan de app nu afsluiten
            if(!follow()) this.checkUpdate();
        });
        window.addEventListener('storage', () => { if(!document.hidden) follow(); });
    }
};
