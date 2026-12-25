import { Store } from './store.js';
import { Views } from './views.js';
import { Engine } from './engine.js';
import { UTILS } from './utils.js';
import { CONFIG } from './config.js';
import { MatchView, SPEEDS } from './matchview.js';
import { Tutorial } from './tutorial.js';
import { App } from './app.js';

export const UI = {
    elements: {},
    modalQueue: [],
    modalOpen: false,
    
    init() {
        this.elements.app = document.getElementById("view");
        // We luisteren op de body, zodat we alle dynamische knoppen ook vangen
        document.body.addEventListener('click', (e) => this.handleClicks(e));
        this.initLineupDrag();
        this.render();

        // Eenmalige uitleg voor saves van vóór de nieuwe economie
        const mig = Store.state._migrationNotice;
        if(mig) {
            delete Store.state._migrationNotice;
            Store.save();
            this.alert("📢 Grote update!", `Het spel heeft een nieuwe economie: salarissen hangen nu sterk af van de rating.<br><br>
                Je salariskosten gaan van <strong>${UTILS.fmtMoney(mig.oldWages)}</strong> naar <strong>${UTILS.fmtMoney(mig.newWages)}</strong> per week.<br>
                Als overgang krijg je eenmalig <strong>${UTILS.fmtMoney(mig.comp)}</strong> (15 weken verschil).<br><br>
                Tip: teken beide sponsors en verkoop dure reservespelers. Bekijk ook Vorm & Moraal, de Jeugd, de Beker en je nieuwe Carrière-pagina!`);
        }
    },

    handleClicks(e) {
        const t = e.target;
        if(Tutorial.handleClick(t) || App.handleClick(t)) return;

        // --- GLOBAL BUTTONS (ID Check met closest voor veiligheid) ---
        const playBtn = t.closest('#btn-continue, [data-play-match]');
        if(playBtn) {
            // Focus loslaten: anders start Enter/spatie (bijv. om een melding te sluiten)
            // nóg een speelronde. En niet doorspelen zolang er meldingen open staan.
            playBtn.blur();
            if(this.modalOpen || this.modalQueue.length > 0) return;
            if(Store.state.ui.currentTab !== 'welcome') Engine.processMatchday({ interactive: true });
            return;
        }
        if(t.closest('#btn-save')) { Store.save(true); return; }
        if(t.closest('#btn-reset')) { Store.reset(); return; }
        if(t.closest('#btn-theme-toggle')) { this.toggleTheme(); return; }
        const themeBtn = t.closest('[data-theme-set]');
        if(themeBtn) { if(themeBtn.dataset.themeSet !== Store.state.ui.theme) this.toggleTheme(); return; }
        const youthTab = t.closest('[data-youth-team]');
        if(youthTab) { Store.state.ui.youthTeam = youthTab.dataset.youthTeam; Store.save(); this.render(); return; }
        const mkFilter = t.closest('[data-market-filter]');
        if(mkFilter) { const [k, v] = mkFilter.dataset.marketFilter.split(':'); Engine.setMarketFilter(k, v); return; }
        const midweekBtn = t.closest('[data-midweek]');
        if(midweekBtn) { Engine.setMidweek(midweekBtn.dataset.midweek); return; }
        if(t.closest('[data-backup]')) {
            Store.saveBackup().then(ok => { if(ok) { this.render(); this.toast('Back-up bewaard 💾'); } });
            return;
        }
        if(t.closest('[data-backup-later]')) { Store.snoozeBackup(); this.render(); return; }
        if(t.closest('#btn-start')) { Store.startGame(document.getElementById("inp-name").value, this.startMode || 'easy'); return; }
        const loadSlot = t.closest('[data-load-slot]');
        if(loadSlot) { Store.switchSlot(parseInt(loadSlot.dataset.loadSlot, 10)); return; }
        const pickSlot = t.closest('[data-pick-slot]');
        if(pickSlot) {
            const n = parseInt(pickSlot.dataset.pickSlot, 10);
            if(n !== Store.currentSlot()) { Store.pickSlot(n); this.render(); }
            return;
        }
        const delSlot = t.closest('[data-delete-slot]');
        if(delSlot) {
            const n = parseInt(delSlot.dataset.deleteSlot, 10);
            this.confirm("🗑️ Slot wissen", `Weet je zeker dat je <strong>slot ${n}</strong> wilt wissen? Dit kan niet ongedaan gemaakt worden.`, () => Store.deleteSlot(n), { yesLabel: "Wissen", danger: true });
            return;
        }
        const sqv = t.closest('[data-squad-view]');
        if(sqv) { Store.state.ui.squadView = sqv.dataset.squadView; Store.save(); this.render(); return; }
        const profileEl = t.closest('[data-player-profile]');
        if(profileEl && !t.closest('button')) { Engine.showPlayerProfile(profileEl.dataset.playerProfile); return; }
        const reviewBtn = t.closest('[data-review-season]');
        if(reviewBtn) {
            const h = (Store.state.history || []).find(x => String(x.season) === reviewBtn.dataset.reviewSeason && x.review);
            if(h) Engine.showSeasonReview(h.review);
            return;
        }
        const modeBtn = t.closest('[data-start-mode]');
        if(modeBtn) {
            this.startMode = modeBtn.dataset.startMode;
            document.querySelectorAll('[data-start-mode]').forEach(el => el.classList.toggle('mode-active', el === modeBtn));
            return;
        }
        if(t.closest('#btn-scout')) { Engine.scoutYouth(); return; }

        // --- NAV VANUIT "MEER" MENU (mobiel) ---
        const navBtn = t.closest('[data-nav-tab]');
        if(navBtn) {
            e.preventDefault(); // ook voor <a href="#"> links
            Store.state.ui.currentTab = navBtn.dataset.navTab;
            const ov = t.closest('.modal-overlay');
            if(ov) this.closeModal(ov);
            this.render();
            return;
        }

        // --- VACATUREMARKT ---
        if(t.closest('#btn-browse-jobs')) { Engine.browseJobs(); return; }
        if(t.closest('#btn-cancel-browsing')) { Engine.cancelBrowsing(); return; }
        const applyBtn = t.closest('.btn-apply-job');
        if(applyBtn) {
            const clubName = applyBtn.dataset.clubName;
            this.confirm(
                "Solliciteren?",
                `Weet je zeker dat je de baan bij <strong>${clubName}</strong> wilt aannemen?`,
                () => Engine.acceptJobOffer(applyBtn.dataset.id),
                { yesLabel: "Solliciteer" }
            );
            return;
        }

        // --- OPSTELLING: speler kiezen in de picker (eerst, want rows hebben ook slot-data) ---
        const pickEl = t.closest('[data-pick-player]');
        if(pickEl) {
            const ov = t.closest('.modal-overlay');
            if(ov) this.closeModal(ov);
            Engine.assignToLineup(pickEl.dataset.slotKey, parseInt(pickEl.dataset.slotIndex), pickEl.dataset.pickPlayer);
            return;
        }

        // --- OPSTELLING: positie op het veld aanklikken ---
        const slotEl = t.closest('[data-slot-key]');
        if(slotEl) {
            if(this._justDragged) return; // klik na het slepen negeren
            this.showLineupPicker(slotEl.dataset.slotGroup, slotEl.dataset.slotKey, parseInt(slotEl.dataset.slotIndex));
            return;
        }

        if(t.closest('#btn-auto-lineup')) {
            Engine.autoPickLineup();
            Store.save();
            this.render();
            this.toast("Beste opstelling gekozen! ✨");
            return;
        }

        // --- SAVE EXPORT / IMPORT (Instellingen) ---
        if(t.closest('#btn-export-save')) {
            const area = document.getElementById('export-area');
            if(area) {
                area.value = Store.exportSave();
                area.style.display = 'block';
                area.select();
            }
            return;
        }
        if(t.closest('#btn-copy-save')) {
            const area = document.getElementById('export-area');
            if(area && area.value) {
                area.select();
                navigator.clipboard?.writeText(area.value).then(() => this.toast("Save-code gekopieerd! 📋"));
            }
            return;
        }
        if(t.closest('#btn-import-save')) {
            const area = document.getElementById('import-area');
            if(area && area.value.trim()) {
                this.confirm("Save importeren?", area.value.trim().startsWith(Store.BUNDLE) ? "Dit overschrijft je carrières in dit spel. Doorgaan?" : "Dit overschrijft je huidige spel. Doorgaan?", () => Store.importSave(area.value), { yesLabel: "Importeer" });
            } else {
                this.toast("Plak eerst een save-code.");
            }
            return;
        }

        // --- DYNAMISCHE BUTTONS (Class Check met closest) ---
        // We zoeken naar het dichtstbijzijnde <button> element
        const btn = t.closest('button');
        
        // Als er niet op een knop is geklikt, stoppen we hier
        if (!btn) return;

        // Nu kijken we naar de classes op de knop zelf
        if(btn.classList.contains('btn-list')) Engine.toggleTransferList(btn.dataset.id);
        if(btn.classList.contains('btn-bid')) Engine.placeBid(btn.dataset.id);
        if(btn.classList.contains('btn-acc')) Engine.sellWithChoice(btn.dataset.id);
        if(btn.classList.contains('btn-rej')) Engine.rejectOffer(btn.dataset.id);
        if(btn.classList.contains('btn-sign')) Engine.promoteYouth(btn.dataset.id);
        if(btn.classList.contains('btn-extend')) Engine.extendContract(btn.dataset.id);
    },

    // --- MODAL SYSTEEM (vervangt alert/confirm/prompt) ---
    // Modals worden in een wachtrij gezet zodat meerdere meldingen
    // (bv. contract verlopen + bekeruitslag) na elkaar getoond worden.

    _buildModal(cfg) {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        
        const content = document.createElement('div');
        content.className = 'modal-content';
        content.setAttribute('role', 'dialog');
        content.setAttribute('aria-modal', 'true');

        if(cfg.title) {
            const header = document.createElement('div');
            header.className = 'modal-header';
            header.innerHTML = `<h3 style="margin:0">${cfg.title}</h3>`;
            content.appendChild(header);
        }

        if(cfg.html) {
            const body = document.createElement('div');
            body.className = 'modal-body';
            body.innerHTML = cfg.html;
            content.appendChild(body);
        }

        let inputEl = null;
        if(cfg.input) {
            inputEl = document.createElement('input');
            inputEl.type = cfg.input.type || 'text';
            inputEl.value = cfg.input.value ?? '';
            inputEl.className = 'modal-input';
            inputEl.onfocus = () => setTimeout(() => inputEl.select?.(), 0); // meteen overtypen
            content.appendChild(inputEl);
            if(cfg.input.money) {
                // Cijfertoetsenbord, met het bedrag leesbaar eronder
                inputEl.inputMode = 'numeric';
                const readable = document.createElement('div');
                readable.className = 'modal-amount';
                inputEl.oninput = () => { readable.textContent = inputEl.value ? UTILS.fmtMoney(Math.round(+inputEl.value)) : ''; };
                inputEl.oninput();
                content.appendChild(readable);
            }
        }

        const footer = document.createElement('div');
        footer.className = 'modal-footer';
        (cfg.buttons || [{ label: 'OK', class: 'primary' }]).forEach(b => {
            const btnEl = document.createElement('button');
            btnEl.className = b.class || 'secondary';
            btnEl.textContent = b.label;
            // Hiermee sluit de terugknop de melding: een knop zonder gevolgen, of een die als 'cancel' is gemerkt
            if(b.cancel || (!b.onClick && b.class !== 'danger')) btnEl.dataset.cancel = '';
            btnEl.onclick = (ev) => {
                ev.stopPropagation();
                this.closeModal(overlay);
                if(b.onClick) b.onClick(inputEl ? inputEl.value : undefined);
            };
            footer.appendChild(btnEl);
        });
        content.appendChild(footer);
        overlay.appendChild(content);

        if(inputEl) {
            // Enter = eerste primaire knop
            inputEl.addEventListener('keydown', (ev) => {
                if(ev.key === 'Enter') {
                    const primary = footer.querySelector('button.primary');
                    if(primary) primary.click();
                }
            });
        }

        return { overlay, inputEl };
    },

    _processModalQueue() {
        if(this.modalOpen) return;
        const next = this.modalQueue.shift();
        if(!next) return;
        this.modalOpen = true;
        App.sync();
        if(next.liveMatch) {
            this._buildLiveMatch(next.liveMatch, next.meta || {});
            return;
        }
        const { overlay, inputEl } = this._buildModal(next);
        document.body.appendChild(overlay);
        if(inputEl && !App.isTouch()) inputEl.focus(); // op een telefoon zou het toetsenbord de uitleg meteen bedekken
    },

    // --- LIVE WEDSTRIJD WEERGAVE ---
    // Speelt een reeds gesimuleerde wedstrijd visueel af: tikkende klok,
    // score die live bijwerkt en events die verschijnen op hun minuut.
    showLiveMatch(matchEntry, meta) {
        this.modalQueue.push({ liveMatch: matchEntry, meta });
        this._processModalQueue();
    },

    _buildLiveMatch(m, meta = {}) {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';

        const homeBadge = UTILS.getClubBadge(m.home, 40);
        const awayBadge = UTILS.getClubBadge(m.away, 40);
        if(!Store.state.ui) Store.state.ui = {};
        let speedMode = String(Store.state.ui.liveSpeed || '1');
        if(!['1', '2', '4', 'hl'].includes(speedMode)) speedMode = '1';
        const speedBtns = [['1', '1x'], ['2', '2x'], ['4', '4x'], ['hl', '✨ Hoogtepunten']]
            .map(([k, l]) => `<button type="button" class="lp-speed-btn ${k === speedMode ? 'active' : ''}" data-live-speed="${k}">${l}</button>`).join('');

        const box = document.createElement('div');
        box.className = 'modal-content live-box';
        box.innerHTML = `
            <div class="live-competition">${meta.competition || 'Competitie'}</div>
            ${meta.stadium ? `<div class="live-stadium">🏟️ ${UTILS.escapeHtml(meta.stadium)}</div>` : ''}
            <div class="live-scoreboard">
                <div class="live-team">${homeBadge}<span class="live-team-name">${m.home}</span></div>
                <div class="live-score"><span id="live-h">0</span> - <span id="live-a">0</span></div>
                <div class="live-team">${awayBadge}<span class="live-team-name">${m.away}</span></div>
            </div>
            <div class="live-clock-row">
                <div class="live-minute" id="live-minute">0'</div>
                <div class="live-progress"><div class="live-progress-fill" id="live-fill"></div></div>
            </div>
            ${MatchView.html(m, meta)}
            <div class="lp-speed" id="live-speed" role="group" aria-label="Snelheid">${speedBtns}</div>
            <div class="halftime-panel" id="halftime-panel" style="display:none"></div>
            <div class="lp-tabs" role="tablist">
                <button type="button" class="lp-tab active" data-live-tab="feed">Verslag</button>
                <button type="button" class="lp-tab" data-live-tab="stats">Statistieken</button>
            </div>
            <div class="live-feed" id="live-feed"><div class="live-kickoff">🏟️ De wedstrijd begint...</div></div>
            <div class="lp-stats" id="lp-stats" style="display:none">${MatchView.statsHtml()}</div>
            <div class="modal-footer">
                <button class="secondary" id="live-skip">Overslaan</button>
                <button class="primary" id="live-done" style="display:none">Doorgaan</button>
            </div>`;
        overlay.appendChild(box);
        document.body.appendChild(overlay);

        const mv = MatchView.init(box, m, meta);

        // Events voorbereiden (kunnen strings zijn uit oude saves) + sfeer-gebeurtenissen
        const prep = list => (list || []).map(e => typeof e === 'string' ? { min: parseInt(e.match(/(\d+)'/)?.[1] || 0), type: 'other', side: 'home', text: e } : e);
        const merge = (match) => [...prep(match.events), ...mv.flavor()].sort((a, b) => a.min - b.min || (a.flavor ? 1 : 0) - (b.flavor ? 1 : 0));
        let events = merge(m);
        const applied = new Set();
        const keyOf = ev => `${ev.min}|${ev.type}|${ev.text}`;
        // Rustbeslissingen: na 45' pauzeren tot de speler gekozen heeft
        const ht = meta.halftime || null;
        let htState = ht ? 'first' : 'none'; // first -> waiting -> second

        let minute = 0;
        let eventIdx = 0;
        let hGoals = 0, aGoals = 0;
        let finished = false;
        const elMin = box.querySelector('#live-minute');
        const elFill = box.querySelector('#live-fill');
        const elH = box.querySelector('#live-h');
        const elA = box.querySelector('#live-a');
        const feed = box.querySelector('#live-feed');
        const statsPane = box.querySelector('#lp-stats');
        const speedRow = box.querySelector('#live-speed');
        const btnSkip = box.querySelector('#live-skip');
        const btnDone = box.querySelector('#live-done');
        const footer = box.querySelector('.modal-footer');
        let timer = null;
        const stop = () => { clearTimeout(timer); timer = null; };

        const applyEvent = (ev, quiet = false) => {
            const k = keyOf(ev);
            if(applied.has(k)) return 0;
            applied.add(k);
            if(ev.type === 'goal') {
                if(ev.side === 'home') hGoals++; else aGoals++;
                elH.textContent = hGoals; elA.textContent = aGoals;
            }
            const row = document.createElement('div');
            row.className = `live-event live-event-${ev.type || 'other'}`;
            row.textContent = ev.text;
            feed.prepend(row);
            return mv.onEvent(ev, [hGoals, aGoals], quiet, speedMode);
        };

        // Tabs: verslag / statistieken
        box.querySelectorAll('[data-live-tab]').forEach(b => b.onclick = () => {
            box.querySelectorAll('[data-live-tab]').forEach(x => x.classList.toggle('active', x === b));
            const stats = b.dataset.liveTab === 'stats';
            feed.style.display = stats ? 'none' : '';
            statsPane.style.display = stats ? '' : 'none';
        });

        // Snelheid: 1x/2x/4x of alleen hoogtepunten (rustige minuten vliegen voorbij)
        const delay = () => {
            if(speedMode !== 'hl') return SPEEDS[speedMode] || 140;
            const near = events.some(e => e.min > minute && e.min <= minute + 2 && e.type !== 'other');
            return near ? 230 : 12;
        };
        const schedule = (extra = 0) => { stop(); timer = setTimeout(tick, delay() + extra); };
        speedRow.querySelectorAll('[data-live-speed]').forEach(b => b.onclick = () => {
            speedMode = b.dataset.liveSpeed;
            Store.state.ui.liveSpeed = speedMode;
            speedRow.querySelectorAll('[data-live-speed]').forEach(x => x.classList.toggle('active', x === b));
            if(timer) schedule();
        });

        const panel = box.querySelector('#halftime-panel');

        const showHalftime = () => {
            stop();
            minute = 45;
            elMin.textContent = "45' — Rust";
            elFill.style.width = "50%";
            while(eventIdx < events.length && events[eventIdx].min <= 45) applyEvent(events[eventIdx++], true);
            mv.setMinute(45, true);
            mv.resetBall();
            htState = 'waiting';
            speedRow.style.display = 'none';
            footer.style.display = 'none'; // anders valt de lege knoppenbalk over 'Start tweede helft'
            const info = ht.info || {};
            const choice = { tactic: info.tactic, talk: 'none', subOut: '', subIn: '' };
            const hurt = (info.lineup || []).find(p => p.hurt);
            if(hurt) choice.subOut = hurt.id;
            const tactBtns = Object.entries(CONFIG.tactics).map(([k, t]) => {
                const b = info.oppStyle ? Engine.getTacticBonus(k, info.oppStyle) : 0;
                const tip = b > 0 ? ' ✅' : b < 0 ? ' ❌' : '';
                return `<button type="button" class="chip ${k === choice.tactic ? 'active' : ''}" data-ht-tactic="${k}">${t.name}${tip}</button>`;
            }).join('');
            const talks = [['none', 'Niets zeggen', 'Geen effect'], ['encourage', 'Aanmoedigen', 'Iets meer kracht (veel als je achter staat)'],
                           ['calm', 'Rustig blijven', 'Minder kansen tegen, iets minder aanval'], ['rant', 'Uitbrander', 'Gok: flink beter of juist slechter']];
            const talkBtns = talks.map(([k, l, d]) => `<button type="button" class="ht-talk ${k === 'none' ? 'active' : ''}" data-ht-talk="${k}"><strong>${l}</strong><span>${d}</span></button>`).join('');
            const outOpts = (info.lineup || []).map(p => `<option value="${p.id}" ${p.id === choice.subOut ? 'selected' : ''}>${p.hurt ? '🚑 ' : ''}${p.pos} · ${UTILS.escapeHtml(p.name)} (${p.ovr}) · ${p.cond}%</option>`).join('');
            const inOpts = (info.bench || []).map(p => `<option value="${p.id}">${p.pos} · ${UTILS.escapeHtml(p.name)} (${p.ovr}) · ${p.cond}%</option>`).join('');
            const score = `${info.my ?? 0} - ${info.their ?? 0}`;
            const verdictTxt = info.oppStyle ? `${UTILS.escapeHtml(info.oppName)} speelt <strong>${CONFIG.tactics[info.oppStyle].name}</strong>` : '';
            panel.innerHTML = `
                <div class="ht-title">⏸️ Rust — jij ${score}</div>
                <div class="ht-section"><div class="ht-label">Tactiek ${verdictTxt ? `<span class="muted">· ${verdictTxt}</span>` : ''}</div><div class="chips">${tactBtns}</div></div>
                <div class="ht-section"><div class="ht-label">Peptalk</div><div class="ht-talks">${talkBtns}</div></div>
                <div class="ht-section"><div class="ht-label">Wissel ${hurt ? `<span style="color:#ef4444">· ${UTILS.escapeHtml(hurt.name)} is geblesseerd</span>` : ''}</div>
                    <div class="ht-subs">
                        <select id="ht-out" aria-label="Speler eruit"><option value="">Geen wissel</option>${outOpts}</select>
                        <span class="muted">⇄</span>
                        <select id="ht-in" aria-label="Speler erin" ${inOpts ? '' : 'disabled'}><option value="">${inOpts ? 'Kies invaller' : 'Geen bankspelers'}</option>${inOpts}</select>
                    </div></div>
                ${info.advice ? `<div class="ht-advice">${info.advice}</div>` : ''}
                <button class="primary ht-go" id="ht-go">▶ Start tweede helft</button>`;
            panel.style.display = 'block';
            panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            panel.querySelectorAll('[data-ht-tactic]').forEach(b => b.onclick = () => {
                choice.tactic = b.dataset.htTactic;
                panel.querySelectorAll('[data-ht-tactic]').forEach(x => x.classList.toggle('active', x === b));
            });
            panel.querySelectorAll('[data-ht-talk]').forEach(b => b.onclick = () => {
                choice.talk = b.dataset.htTalk;
                panel.querySelectorAll('[data-ht-talk]').forEach(x => x.classList.toggle('active', x === b));
            });
            panel.querySelector('#ht-go').onclick = () => {
                choice.subOut = panel.querySelector('#ht-out').value;
                choice.subIn = panel.querySelector('#ht-in').value;
                if(!(choice.subOut && choice.subIn)) { choice.subOut = ''; choice.subIn = ''; }
                const full = ht.resolve(choice);
                panel.style.display = 'none';
                htState = 'second';
                if(full) {
                    m = full;
                    mv.setMatch(full);
                    events = merge(full);
                    eventIdx = 0;
                }
                speedRow.style.display = '';
                footer.style.display = '';
                box.scrollTop = 0;
                const row = document.createElement('div');
                row.className = 'live-event live-note';
                row.textContent = "▶ Tweede helft" + (full && full.note && full.note.includes('Na rust') ? ' — ' + full.note.split(' · ').filter(n => /Na rust|Wissel|💬/.test(n)).join(' · ') : '');
                feed.prepend(row);
                // Doelpunten uit 41'-45' die pas na de rust berekend werden, alsnog tonen
                while(eventIdx < events.length && events[eventIdx].min <= 45) applyEvent(events[eventIdx++], true);
                schedule();
            };
        };

        const finish = () => {
            if(htState === 'first') { showHalftime(); return; }
            if(htState === 'waiting' || finished) return;
            finished = true;
            stop();
            minute = 90;
            elMin.textContent = "90' — Einde";
            elFill.style.width = "100%";
            while(eventIdx < events.length) applyEvent(events[eventIdx++], true);
            mv.setMinute(90, true);
            mv.resetBall();
            // Eindscore forceren (voor het geval events niet compleet zijn)
            elH.textContent = m.score[0]; elA.textContent = m.score[1];
            if(m.note) {
                const noteRow = document.createElement('div');
                noteRow.className = 'live-event live-note';
                // Na rustkeuzes staan die al in de feed: toon dan alleen het tactiekoordeel
                noteRow.textContent = ht ? String(m.note).split(' · ')[0] : m.note;
                feed.prepend(noteRow);
            }
            speedRow.style.display = 'none';
            btnSkip.style.display = 'none';
            btnDone.style.display = 'inline-block';
            btnDone.dataset.cancel = '';
        };

        const tick = () => {
            if(!overlay.isConnected) { stop(); return; }
            minute++;
            if(htState === 'first' && minute >= 45) { showHalftime(); return; }
            if(minute > 90) { finish(); return; }
            elMin.textContent = minute + "'";
            elFill.style.width = (minute / 90 * 100) + "%";
            mv.setMinute(minute);
            let pause = 0;
            while(eventIdx < events.length && events[eventIdx].min <= minute) {
                pause = Math.max(pause, applyEvent(events[eventIdx++]));
            }
            schedule(pause);
        };

        // Even naar een andere app? Dan wacht de wedstrijd tot je terug bent
        let waiting = false;
        const onSwitch = () => {
            if(document.hidden && timer) { stop(); waiting = true; }
            else if(!document.hidden && waiting) { waiting = false; schedule(400); }
        };
        document.addEventListener('visibilitychange', onSwitch);
        if(meta.resume && ht) showHalftime(); else schedule();
        btnSkip.onclick = finish;
        btnDone.onclick = () => { stop(); document.removeEventListener('visibilitychange', onSwitch); this.closeModal(overlay); };
    },

    closeModal(overlay) {
        overlay.remove();
        this.modalOpen = false;
        this._processModalQueue();
        App.sync();
    },

    // Terugknop of Escape: sluit de bovenste melding alsof je op Annuleren, Sluiten of OK tikt.
    // Geeft false als je eerst een keuze moet maken (of de wedstrijd nog bezig is).
    dismissModal() {
        const btn = [...document.querySelectorAll('.modal-overlay')].pop()?.querySelector('[data-cancel]');
        if(!btn) return false;
        btn.click();
        return true;
    },

    // Melding met 1 OK-knop
    alert(title, html, onClose) {
        this.modalQueue.push({ title, html, buttons: [{ label: 'OK', class: 'primary', onClick: onClose, cancel: true }] });
        this._processModalQueue();
    },

    // Ja/Nee vraag
    confirm(title, html, onYes, opts = {}) {
        this.modalQueue.push({ title, html, buttons: [
            { label: opts.noLabel || 'Annuleren', class: 'secondary', onClick: opts.onNo, cancel: true },
            { label: opts.yesLabel || 'Bevestigen', class: opts.danger ? 'danger' : 'primary', onClick: onYes }
        ]});
        this._processModalQueue();
    },

    // Invoer vragen (bv. transferbod)
    prompt(title, html, defaultValue, onSubmit) {
        this.modalQueue.push({ title, html, input: { type: 'number', value: defaultValue, money: true }, buttons: [
            { label: 'Annuleren', class: 'secondary' },
            { label: 'Bevestig', class: 'primary', onClick: (v) => onSubmit(v) }
        ]});
        this._processModalQueue();
    },

    // Modal zonder annuleer-optie (bv. game over)
    forcedModal(title, html, buttonLabel, onClick) {
        this.modalQueue.push({ title, html, buttons: [{ label: buttonLabel, class: 'danger', onClick }] });
        this._processModalQueue();
    },

    // Spelerskeuze-modal voor een opstellingsplek
    // Slepen in de opstelling (muis en touch): veldspeler op een andere plek = ruilen,
    // bankspeler op een plek = erin (de oude speler gaat naar de bank).
    initLineupDrag() {
        let drag = null;
        const clear = () => document.querySelectorAll('.drop-target, .drop-hover').forEach(el => el.classList.remove('drop-target', 'drop-hover', 'fit-good', 'fit-ok', 'fit-bad'));
        const slotAt = (x, y) => {
            const el = document.elementFromPoint(x, y);
            return el ? el.closest('#pitch [data-slot-key]') : null;
        };
        document.addEventListener('pointerdown', (e) => {
            const src = e.target.closest('#pitch [data-drag-slot], #bench [data-drag-bench]');
            if(!src || e.button > 0) return;
            drag = { src, id: src.dataset.dragId, startX: e.clientX, startY: e.clientY, active: false, ghost: null, pointerId: e.pointerId };
        });
        document.addEventListener('pointermove', (e) => {
            if(!drag || e.pointerId !== drag.pointerId) return;
            const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
            if(!drag.active) {
                if(Math.hypot(dx, dy) < 8) return;
                drag.active = true;
                const g = drag.src.cloneNode(true);
                g.classList.add('drag-ghost');
                g.style.left = '0'; g.style.top = '0';
                document.body.appendChild(g);
                drag.ghost = g;
                drag.src.classList.add('drag-source');
                // Toon per plek hoe goed de speler daar past
                const p = Store.state.team.find(x => x.id === drag.id);
                document.querySelectorAll('#pitch [data-slot-key]').forEach(el => {
                    if(el === drag.src) return;
                    const fit = p ? Engine.roleFit(p.pos, el.dataset.slotRole) : 1;
                    el.classList.add('drop-target', fit >= 0.97 ? 'fit-good' : fit >= 0.85 ? 'fit-ok' : 'fit-bad');
                });
            }
            e.preventDefault();
            drag.ghost.style.transform = `translate(${e.clientX - 30}px, ${e.clientY - 30}px)`;
            document.querySelectorAll('.drop-hover').forEach(el => el.classList.remove('drop-hover'));
            drag.ghost.style.display = 'none';
            const target = slotAt(e.clientX, e.clientY);
            drag.ghost.style.display = '';
            if(target && target !== drag.src) target.classList.add('drop-hover');
        }, { passive: false });
        const end = (e) => {
            if(!drag || e.pointerId !== drag.pointerId) return;
            const d = drag; drag = null;
            if(!d.active) return; // gewone tik: de klik-handler opent de spelerslijst
            if(d.ghost) d.ghost.style.display = 'none';
            const target = e.type === 'pointerup' ? slotAt(e.clientX, e.clientY) : null;
            if(d.ghost) d.ghost.remove();
            d.src.classList.remove('drag-source');
            clear();
            this._justDragged = true; setTimeout(() => { this._justDragged = false; }, 50);
            if(!target || target === d.src) return;
            const toKey = target.dataset.slotKey, toIdx = parseInt(target.dataset.slotIndex);
            if(d.src.dataset.dragSlot) {
                const [fromKey, fromIdx] = d.src.dataset.dragSlot.split(':');
                Engine.swapLineupSlots(fromKey, parseInt(fromIdx), toKey, toIdx);
            } else {
                Engine.assignToLineup(toKey, toIdx, d.id);
            }
        };
        document.addEventListener('pointerup', end);
        document.addEventListener('pointercancel', end);
    },

    showLineupPicker(group, key, index) {
        const groupLabel = { GK: "Keeper", DEF: "Verdediger", MID: "Middenvelder", ATT: "Aanvaller" }[group] || group;
        const l = Store.state.lineup || {};
        const inLineup = new Set([l.gk, ...(l.def||[]), ...(l.mid||[]), ...(l.att||[])].filter(Boolean));

        const role = (Engine.getFormationRoles()[key] || [])[index] || null;
        const sorted = [...Store.state.team].sort((a, b) => Engine.effectiveOvr(b, group, role) - Engine.effectiveOvr(a, group, role));

        let rowsHtml = "";
        sorted.forEach(p => {
            const eff = Engine.effectiveOvr(p, group, role);
            const outOfPos = eff < p.ovr;
            const available = Engine.isAvailable(p);
            
            let status = "";
            if(p.injuredWeeks > 0) status = `<span style="color:#ef4444; font-size:11px">🚑 ${p.injuredWeeks} wk</span>`;
            else if(p.suspended > 0) status = `<span style="color:#ef4444; font-size:11px">🟥 geschorst</span>`;
            else if(inLineup.has(p.id)) status = `<span class="muted" style="font-size:11px">in basis</span>`;

            const effHtml = outOfPos 
                ? `<span style="color:#f97316">${eff}</span> <span class="muted" style="font-size:10px">(van ${p.ovr})</span>` 
                : `<strong style="color:var(--accent)">${eff}</strong>`;

            const disabled = !available ? 'style="opacity:0.45; pointer-events:none"' : '';
            rowsHtml += `
            <div class="player-select-row" data-pick-player="${p.id}" data-slot-key="${key}" data-slot-index="${index}" ${disabled}>
                <div style="display:flex; align-items:center; gap:8px">
                    ${UTILS.getPlayerFace(p, 32, { club: Store.state.club.name })}
                    <div><strong>${p.flag || ''} ${p.name}</strong> <span class="pill" style="margin-left:4px">${p.pos}</span></div>
                </div>
                <div style="display:flex; align-items:center; gap:10px">${status} ${Engine.condHtml(p)} ${effHtml}</div>
            </div>`;
        });

        this.modalQueue.push({
            title: `Kies ${groupLabel}${role ? ` (${role})` : ''}`,
            html: `<div style="max-height:50vh; overflow-y:auto">${rowsHtml}</div>`,
            buttons: [{ label: 'Sluiten', class: 'secondary' }]
        });
        this._processModalQueue();
    },

    // "Meer" menu op mobiel: alle tabs in een grid
    showMoreMenu(items) {
        let grid = `<div class="more-menu-grid">`;
        items.forEach(x => {
            const active = Store.state.ui.currentTab === x.id ? ' active' : '';
            grid += `<button class="more-menu-item${active}" data-nav-tab="${x.id}"><span>${x.i}</span>${x.l}</button>`;
        });
        grid += `</div>`;
        this.modalQueue.push({ title: 'Menu', html: grid, buttons: [{ label: 'Sluiten', class: 'secondary' }] });
        this._processModalQueue();
    },

    toggleTheme() { 
        Store.state.ui.theme = (Store.state.ui.theme==='dark'?'light':'dark'); 
        this.applyTheme(); 
        Store.save(); 
        this.updateThemeBtn(); 
        if(['club', 'settings'].includes(Store.state.ui.currentTab)) this.render(); // gebouwen hebben een dag- en avondversie
    },

    applyTheme() { 
        // Schakelt de CSS class op de body in/uit
        document.body.classList.toggle('light-mode', Store.state.ui.theme==='light'); 
        this.applyClubTheme();
    },

    // Clubkleuren als accentkleur van de hele app (knoppen, menu, header, live-score).
    // Te donkere of te lichte kleuren worden vervangen door de tweede clubkleur,
    // en de tekstkleur op een accentvlak wordt gekozen op basis van contrast.
    applyClubTheme() {
        const root = document.documentElement.style;
        const light = Store.state.ui.theme === 'light';
        const hasClub = Store.state.ui.currentTab !== 'welcome' && Store.state.team && Store.state.team.length > 0 && !(Store.state.manager && Store.state.manager.unemployed);
        const toRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
        const toHex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
        const lum = h => { const [r, g, b] = toRgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const mix = (h, target, amt) => { const a = toRgb(h), b = toRgb(target); return toHex(a.map((v, i) => v + (b[i] - v) * amt)); };
        const usable = h => { const L = lum(h); return L > 0.06 && L < 0.8; }; // niet bijna zwart of wit

        let main = '#22c55e', sec = '#1e293b';
        if(hasClub) {
            const c = Engine.getClubColors(Store.state.club.name);
            main = c.main; sec = c.sec;
        }
        const accent = usable(main) ? main : (usable(sec) ? sec : '#22c55e');
        const L = lum(accent);
        root.setProperty('--accent', accent);
        root.setProperty('--accent-hover', mix(accent, '#000000', 0.15));
        root.setProperty('--accent-contrast', L > 0.35 ? '#0b1220' : '#ffffff');
        // Accent als tekst: op een lichte achtergrond donkerder, op een donkere achtergrond lichter maken
        root.setProperty('--accent-text', light ? (L > 0.25 ? mix(accent, '#000000', 0.4) : accent) : (L < 0.12 ? mix(accent, '#ffffff', 0.35) : accent));
        const [r, g, b] = toRgb(accent);
        root.setProperty('--accent-soft', `rgba(${r},${g},${b},0.14)`);
        root.setProperty('--club-main', accent);
        root.setProperty('--club-sec', sec);
        const meta = document.querySelector('meta[name="theme-color"]');
        if(meta) meta.setAttribute('content', light ? '#ffffff' : '#0f172a');
    },

    updateThemeBtn() { 
        const btn = document.getElementById("btn-theme-toggle");
        if(btn) btn.innerText = Store.state.ui.theme==='light' ? "☀️" : "🌙"; 
    },

    toast(msg) { 
        const t = document.getElementById("toast"); 
        if(!t) return;
        t.innerText = msg; 
        t.classList.add("show"); 
        // Reset timer om te voorkomen dat hij te snel verdwijnt bij meerdere kliks
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => t.classList.remove("show"), 3000); 
    },

    render() {
        // Werkloos? Dan zijn alleen de vacatures, je carrière en de instellingen (save-slots, back-up) open.
        const unemployed = !!(Store.state.manager && Store.state.manager.unemployed);
        if(unemployed && !['jobmarket', 'history', 'settings'].includes(Store.state.ui.currentTab)) Store.state.ui.currentTab = 'jobmarket';

        this.renderNav(); 
        this.updateThemeBtn();
        this.applyClubTheme();
        
        const tab = Store.state.ui.currentTab;
        const cont = this.elements.app;

        // Toggle sidebar en header visibility op basis van of je ingelogd bent
        const sidebar = document.querySelector(".sidebar");
        const header = document.querySelector(".top-header");
        const continueBtn = document.getElementById("btn-continue");

        if(tab === 'welcome') { 
            if(sidebar) sidebar.style.display='none'; 
            if(header) header.style.display='none'; 
        } else { 
            if(sidebar) sidebar.style.display='flex'; 
            if(header) header.style.display='flex'; 
            this.renderTopbar(); 
        }

        if(continueBtn) {
            continueBtn.style.display = unemployed ? 'none' : '';
        }

        // Render de juiste View
        cont.innerHTML = "";
        switch(tab) {
            case 'welcome': cont.appendChild(Views.Welcome()); break;
            case 'dashboard': cont.appendChild(Views.Dashboard()); break;
            case 'squad': cont.appendChild(Views.Squad()); break;
            case 'training': cont.appendChild(Views.Training()); break;
            case 'transfers': cont.appendChild(Views.TransferMarket()); break;
            case 'youth': cont.appendChild(Views.YouthAcademy()); break;
            case 'tactics': cont.appendChild(Views.Tactics()); break;
            case 'league': cont.appendChild(Views.League()); break;
            case 'topscorers': cont.appendChild(Views.TopScorers()); break;
            case 'fixtures': cont.appendChild(Views.Fixtures()); break;
            case 'club': cont.appendChild(Views.Facilities()); break;
            case 'sponsors': cont.appendChild(Views.Sponsors()); break;
            case 'finance': cont.appendChild(Views.Finance()); break;
            case 'history': cont.appendChild(Views.History()); break;
            case 'news': cont.appendChild(Views.News()); break;
            case 'settings': cont.appendChild(Views.Settings()); break;
            case 'jobmarket': cont.appendChild(Views.JobMarket()); break;
            case 'beker': cont.appendChild(Views.Cup()); break;
            case 'europa': cont.appendChild(Views.Europe()); break;
            case 'staff': cont.appendChild(Views.Staff()); break;
            case 'clubhistory': cont.appendChild(Views.ClubHistory()); break;
            default: cont.innerHTML = "<p>Pagina niet gevonden</p>";
        }
        Tutorial.decorate(cont, tab);

        // Nieuw scherm = bovenaan beginnen; binnen hetzelfde scherm blijft je plek staan
        if(this._lastTab !== tab) {
            cont.scrollTop = 0;
            const main = document.querySelector('.main-content');
            if(main) main.scrollTop = 0;
            this._lastTab = tab;
            Store.rememberTab();
        }
        document.body.classList.toggle('is-welcome', tab === 'welcome');
        App.sync();
    },

    // Back-upbestand gekozen bij Instellingen
    importBackupFile(input) {
        const file = input.files && input.files[0];
        input.value = '';
        if(!file) return;
        file.text().then(code => {
            if(!Store.state.team || Store.state.team.length === 0) return Store.importSave(code); // leeg slot: niets te overschrijven
            this.confirm("Back-up terugzetten?", `<strong>${UTILS.escapeHtml(file.name)}</strong> vervangt je huidige spel in dit slot. Doorgaan?`, () => Store.importSave(code), { yesLabel: "Terugzetten" });
        }).catch(() => this.toast("❌ Dit bestand kan niet worden gelezen."));
    },

    renderNav() {
        const nav = document.getElementById("main-nav"); 
        if(!nav) return;
        nav.innerHTML = "";

        // Werkloos? Toon alleen de vacaturemarkt, historie en instellingen.
        if(Store.state.manager && Store.state.manager.unemployed) {
            const L = [
                {id:'jobmarket', i:'📋', l:'Vacatures'},
                {id:'history', i:'🏅', l:'Carrière'},
                {id:'settings', i:'⚙️', l:'Instellingen'}
            ];
            L.forEach(x => {
                const d = document.createElement('div');
                d.className = `nav-item nav-primary ${Store.state.ui.currentTab===x.id?'active':''}`;
                d.innerHTML = `<span style="margin-right:8px">${x.i}</span> ${x.l}`;
                d.onclick = () => { Store.state.ui.currentTab = x.id; this.render(); };
                nav.appendChild(d);
            });
            return;
        }
        
        const L = [
            {id:'dashboard',i:'🏠',l:'Overzicht'}, 
            {id:'squad',i:'👥',l:'Selectie'},
            {id:'training',i:'💪',l:'Training'}, 
            {id:'transfers',i:'💸',l:'Transfermarkt'}, 
            {id:'youth',i:'🎓',l:'Jeugd'},
            {id:'tactics',i:'📋',l:'Tactiek'}, 
            {id:'league',i:'🏆',l:'Competitie'}, 
            {id:'topscorers',i:'⚽',l:'Topscorers'},
            {id:'fixtures',i:'📅',l:'Programma'}, 
            {id:'club',i:'🏗️',l:'Faciliteiten'}, 
            {id:'staff',i:'👔',l:'Staf'},
            {id:'sponsors',i:'🤝',l:'Sponsors'}, 
            {id:'finance',i:'📊',l:'Financiën'},
            {id:'history',i:'🏅',l:'Carrière'},
            {id:'clubhistory',i:'🏛️',l:'Clubhistorie'},
            {id:'news', i:'📰', l:'Nieuws'},
            {id:'settings', i:'⚙️', l:'Instellingen'}
        ];

        // Voeg beker alleen toe als je divisie hoog genoeg is (Div 1, 2 of 3)
        if(Store.state.club.division <= 3) {
            L.push({id:'beker', i:'🏆', l:'KNVB Beker'});
        }
        if(Engine.isInEurope()) L.push({id:'europa', i:'🇪🇺', l:'Europa Cup'});

        // Op mobiel tonen we alleen deze 4 tabs + een "Meer" knop
        const primaryIds = ['dashboard', 'squad', 'transfers', 'league'];

        L.forEach(x => {
            const d = document.createElement('div'); 
            const isPrimary = primaryIds.includes(x.id);
            d.className = `nav-item ${isPrimary ? 'nav-primary' : 'nav-secondary'} ${Store.state.ui.currentTab===x.id?'active':''}`;
            d.innerHTML = `<span style="margin-right:8px">${x.i}</span> ${x.l}`; 
            d.onclick = () => { Store.state.ui.currentTab = x.id; this.render(); };
            nav.appendChild(d);
        });

        // "Meer" knop (alleen zichtbaar op mobiel via CSS)
        const more = document.createElement('div');
        const moreActive = !primaryIds.includes(Store.state.ui.currentTab) && Store.state.ui.currentTab !== 'welcome';
        more.className = `nav-item nav-more ${moreActive ? 'active' : ''}`;
        more.innerHTML = `<span style="margin-right:8px">☰</span> Meer`;
        more.onclick = () => this.showMoreMenu(L);
        nav.appendChild(more);
    },

    renderTopbar() {
        // Update stats bovenin
        const elBudget = document.getElementById("budget");
        const elName = document.getElementById("club-name");
        const elDiv = document.getElementById("club-division");
        const elMatch = document.getElementById("matchday");
        const rep = Store.state.manager ? Store.state.manager.reputation : 50;

        if(Store.state.manager && Store.state.manager.unemployed) {
            if(elName) elName.innerHTML = `🔍 <strong>Werkloos</strong>`;
            if(elDiv) elDiv.innerText = Engine.reputationLabel(rep);
            if(elBudget) elBudget.innerText = `⭐ ${rep}/100`;
            if(elMatch) elMatch.innerText = `Seizoen ${Store.state.game.season}`;
            return;
        }

        if(elName) {
            // Voeg badge toe aan de header
            const badge = UTILS.getClubBadge(Store.state.club.name, 24);
            elName.innerHTML = `<div style="display:flex; align-items:center; gap:8px">${badge} ${Store.state.club.name}</div>`;
        }
        if(elBudget) elBudget.innerText = UTILS.fmtMoney(Store.state.club.budget);
        if(elDiv) elDiv.innerText = UTILS.getLeagueShort(Store.state.club.division);
        
        let max = 0;
        if(Store.state.competitions[Store.state.club.division]) {
            max = (Store.state.competitions[Store.state.club.division].length-1)*2;
        }
        if(elMatch) elMatch.innerHTML = `<span class="wk">wk </span>${Store.state.game.day} / ${max}`;
    }
};
