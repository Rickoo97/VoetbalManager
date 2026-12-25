// Live wedstrijdweergave: 2D-veld met bal en spelers in clubkleuren, tribunes met publiek,
// momentumgrafiek met tijdlijn, live statistieken en een goal-animatie.
// De uitslag komt altijd uit de engine; kansen, gele kaarten en balbezit zijn 'sfeer'
// en worden per minuut vast (geseed) afgeleid van het verloop (flow) van de wedstrijd,
// zodat de eerste helft er na de rust precies hetzelfde uitziet.
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { CONFIG } from './config.js';
import { Engine } from './engine.js';

const esc = s => UTILS.escapeHtml(String(s ?? ''));

function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function colorDist(a, b) {
    const p = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const x = p(a), y = p(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
const textOn = hex => UTILS.lum(hex) > 0.4 ? '#0f172a' : '#ffffff';

export const SPEEDS = { 1: 140, 2: 70, 4: 35 };
const ICONS = { goal: '⚽', red: '🟥', yellow: '🟨', injury: '🚑', sub: '🔁' };

export const MatchView = {
    // Kleuren van beide ploegen. Donkergroen valt weg op het gras: dan de tweede kleur. Lijken ze te veel
    // op elkaar, dan speelt de uitploeg in wit/donker.
    teamColors(m) {
        const seen = c => colorDist(c, '#2f8a45') >= 60;
        const kits = [m.home, m.away].map(n => { const { main, sec } = UTILS.clubColors(n); return seen(main) ? [main, sec] : seen(sec) ? [sec, main] : ['#f8fafc', main]; });
        const [home] = kits[0], [away, spare] = kits[1];
        if(colorDist(home, away) >= 90) return { home, away };
        return { home, away: seen(spare) && colorDist(home, spare) >= 90 ? spare : UTILS.lum(home) > 0.5 ? '#1e293b' : '#f8fafc' };
    },

    // Vaste 'sfeer'-gebeurtenissen + balbezit/momentum per minuut
    buildFlavor(m, meta) {
        const seed = UTILS.hashString(`${m.home}|${m.away}|${m.day ?? ''}|${(meta.competition || '')}`);
        const flow = Array.isArray(m.flow) ? m.flow : [];
        const pAt = min => { const v = flow[Math.min(8, Math.max(0, Math.ceil(min / 10) - 1))]; return typeof v === 'number' ? v : 0.5; };
        const realMins = new Set((m.events || []).filter(e => e && e.type === 'goal').map(e => e.min));
        const mySide = meta.mySide;
        const lineup = mySide ? (Engine.getLineupPlayers() || []) : [];
        const attackers = lineup.filter(p => /^(SP|LB|RB|CAM|CM|VVM)$/.test(p.pos));
        const name = (side, r, forShot) => {
            if(side === mySide && lineup.length) {
                const pool = forShot && attackers.length ? attackers : lineup;
                return pool[Math.floor(r() * pool.length)].name;
            }
            return side === 'home' ? m.home : m.away;
        };
        const flavor = [], poss = [0], mom = [0];
        let prev = 0;
        for(let min = 1; min <= 90; min++) {
            const r = rng(seed + min * 7919);
            const p = pAt(min);
            poss[min] = Math.max(0.2, Math.min(0.8, 0.5 + (p - 0.5) * 0.9 + (r() - 0.5) * 0.12));
            let spike = 0;
            if(!realMins.has(min) && r() < 0.075) {
                const side = r() < p ? 'home' : 'away';
                const x = r(), who = name(side, r, true), isTeam = !(side === mySide && lineup.length);
                const outcome = x < 0.47 ? 'saved' : x < 0.86 ? 'wide' : 'post';
                const text = outcome === 'saved' ? `🧤 ${min}' Redding! ${isTeam ? 'Schot van ' + who : who + ' schiet'} wordt gekeerd`
                           : outcome === 'wide' ? `🎯 ${min}' ${who} schiet naast`
                           : `🥅 ${min}' Paal! ${who} raakt het aluminium`;
                flavor.push({ min, type: 'chance', side, outcome, text, flavor: true });
                spike = side === 'home' ? 0.7 : -0.7;
            }
            if(r() < 0.013) {
                const side = r() < (1 - p) ? 'home' : 'away'; // wie onder druk staat, maakt eerder overtredingen
                const who = name(side, r, false), isTeam = !(side === mySide && lineup.length);
                flavor.push({ min, type: 'yellow', side, text: `🟨 ${min}' Gele kaart${isTeam ? ' (' + who + ')' : ': ' + who}`, flavor: true });
            }
            if(realMins.has(min)) {
                const g = (m.events || []).find(e => e.type === 'goal' && e.min === min);
                spike = g && g.side === 'home' ? 1 : -1;
            }
            const raw = (p - 0.5) * 3.2 + (r() - 0.5) * 1.25 + spike;
            prev = Math.max(-1, Math.min(1, prev * 0.5 + raw * 0.6));
            mom[min] = spike ? Math.max(-1, Math.min(1, raw * 0.8)) : prev;
        }
        return { flavor, poss, mom, seed };
    },

    html(m, meta) {
        const col = this.teamColors(m);
        const crowd = typeof meta.crowd === 'number' ? meta.crowd : 0.7;
        const stand = (which) => {
            const r = rng(UTILS.hashString(m.home + which) + 17);
            let dots = '';
            for(let row = 0; row < 3; row++) {
                for(let i = 0; i < 64; i++) {
                    const x = 1 + i * 1.875 + (row % 2) * 0.9, y = 1.3 + row * 2.2;
                    if(r() < crowd) {
                        const c = r() < 0.18 ? col.away : r() < 0.65 ? col.home : (r() < 0.5 ? '#e2e8f0' : '#94a3b8');
                        dots += `<circle cx="${x.toFixed(2)}" cy="${y}" r="0.75" fill="${c}"/>`;
                    } else dots += `<circle cx="${x.toFixed(2)}" cy="${y}" r="0.45" fill="#334155"/>`;
                }
            }
            return `<svg class="lp-stand lp-stand-${which}" viewBox="0 0 121 7.6" preserveAspectRatio="none" aria-hidden="true"><g class="lp-crowd">${dots}</g></svg>`;
        };
        const fill = Math.round(crowd * 100);
        return `
        <div class="lp-wrap" style="--home:${col.home}; --away:${col.away}; --home-text:${textOn(col.home)}; --away-text:${textOn(col.away)}">
            ${stand('top')}
            <div class="lp-pitch" id="lp-pitch">
                <svg class="lp-lines" viewBox="0 0 105 68" preserveAspectRatio="none" aria-hidden="true">
                    ${Array.from({ length: 7 }, (_, i) => `<rect x="${i * 15}" y="0" width="7.5" height="68" fill="rgba(255,255,255,0.035)"/>`).join('')}
                    <g fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="0.4">
                        <rect x="1" y="1" width="103" height="66"/><line x1="52.5" y1="1" x2="52.5" y2="67"/>
                        <circle cx="52.5" cy="34" r="9.15"/><rect x="1" y="13.85" width="16.5" height="40.3"/><rect x="87.5" y="13.85" width="16.5" height="40.3"/>
                        <rect x="1" y="24.85" width="5.5" height="18.3"/><rect x="98.5" y="24.85" width="5.5" height="18.3"/>
                        <rect x="-1" y="30.35" width="2" height="7.3"/><rect x="104" y="30.35" width="2" height="7.3"/>
                    </g>
                </svg>
                <div id="lp-players"></div>
                <div class="lp-ball" id="lp-ball" style="left:50%; top:50%"></div>
                <div class="lp-goal" id="lp-goal" aria-live="polite"></div>
                <div class="lp-crowd-label">${meta.derby ? '🔥 Derby · ' : ''}${fill >= 97 ? 'Uitverkocht' : `${fill}% bezet`}</div>
            </div>
            ${meta.led && meta.led.length ? `<div class="led-board lp-led" aria-label="Reclameborden"><div class="led-track"><span>${meta.led.map(n => esc(n).toUpperCase()).join(' &nbsp;•&nbsp; ')}</span><span aria-hidden="true">${meta.led.map(n => esc(n).toUpperCase()).join(' &nbsp;•&nbsp; ')}</span></div></div>` : ''}
            ${stand('bottom')}
        </div>
        <div class="lp-momentum">
            <div class="lp-tl lp-tl-home" id="lp-tl-home"></div>
            <svg viewBox="0 0 90 30" preserveAspectRatio="none" class="lp-mom-svg" aria-label="Momentum">
                <line x1="45" y1="0" x2="45" y2="30" stroke="var(--border)" stroke-width="0.3" stroke-dasharray="1 1"/>
                <line x1="0" y1="15" x2="90" y2="15" stroke="var(--border)" stroke-width="0.25"/>
                <g id="lp-mom"></g>
            </svg>
            <div class="lp-tl lp-tl-away" id="lp-tl-away"></div>
        </div>`;
    },

    statsHtml() {
        const rows = [['poss', 'Balbezit'], ['shots', 'Schoten'], ['ont', 'Op doel'], ['yellow', 'Gele kaarten'], ['red', 'Rode kaarten']];
        return rows.map(([k, l]) => `<div class="lp-stat" data-stat="${k}">
            <div class="lp-stat-top"><span class="lp-sv-h">0</span><span class="lp-stat-label">${l}</span><span class="lp-sv-a">0</span></div>
            <div class="lp-stat-bar"><div class="lp-sb-h"></div><div class="lp-sb-a"></div></div></div>`).join('');
    },

    // Koppelt de weergave aan de DOM; geeft een controller terug
    init(box, m, meta) {
        const self = this;
        const pitch = box.querySelector('#lp-pitch');
        const ball = box.querySelector('#lp-ball');
        const playersEl = box.querySelector('#lp-players');
        const goalEl = box.querySelector('#lp-goal');
        const momG = box.querySelector('#lp-mom');
        const tlH = box.querySelector('#lp-tl-home'), tlA = box.querySelector('#lp-tl-away');
        const stands = box.querySelectorAll('.lp-stand');
        const statsEl = box.querySelector('#lp-stats');
        const col = this.teamColors(m);
        // Balken en grafiek staan op een donkere of lichte kaart: daar zou zwart of wit wegvallen
        const [barH, barA] = [col.home, col.away].map(c => UTILS.readable(c, Store.state.ui.theme === 'light'));
        let fl = this.buildFlavor(m, meta);
        box.style.setProperty('--home', barH); box.style.setProperty('--away', barA);
        let drawn = 0, lastPos = { x: 50, y: 50 };
        const st = { shots: [0, 0], ont: [0, 0], yellow: [0, 0], red: [0, 0], possSum: 0, possN: 0 };
        const reds = { home: 0, away: 0 };

        // Spelers: formaties van beide ploegen
        const formOf = side => {
            const key = side === meta.mySide ? Store.state.club.tactic : (meta.mySide ? meta.oppTactic : 'neutral');
            return (CONFIG.tactics[key] || CONFIG.tactics.neutral).formation;
        };
        const dots = [];
        ['home', 'away'].forEach(side => {
            const f = formOf(side);
            const lines = [[1, 5], [f.def, 21], [f.mid, 38], [f.att, 54]];
            lines.forEach(([n, x], li) => {
                for(let i = 0; i < n; i++) {
                    const y = n === 1 ? 50 : 12 + 76 * (i + 0.5) / n;
                    const el = document.createElement('div');
                    el.className = `lp-dot lp-dot-${side}${li === 0 ? ' lp-gk' : ''}`;
                    playersEl.appendChild(el);
                    dots.push({ el, side, bx: side === 'home' ? x : 100 - x, by: y, gk: li === 0, line: li });
                }
            });
        });

        const place = (x, y, quiet) => {
            ball.classList.toggle('lp-instant', !!quiet);
            ball.style.left = x + '%'; ball.style.top = y + '%';
            lastPos = { x, y };
            dots.forEach((d, i) => {
                if(d.gone) return;
                const pull = d.gk ? 0.08 : 0.3;
                let dx = (x - 50) * pull, dy = d.gk ? (y - 50) * 0.15 : (y - 50) * 0.12;
                const wob = Math.sin((x + y) * 0.7 + i * 1.3) * (d.gk ? 0.4 : 1.6);
                const px = Math.max(1.5, Math.min(98.5, d.bx + dx + wob));
                const py = Math.max(4, Math.min(96, d.by + dy + Math.cos(x * 0.3 + i) * 1.6));
                d.el.classList.toggle('lp-instant', !!quiet);
                d.el.style.left = px + '%'; d.el.style.top = py + '%';
            });
        };

        const ballFor = (min) => {
            const r = rng(fl.seed + min * 104729);
            const v = fl.mom[min] || 0;
            const attHome = v >= 0 ? r() < 0.5 + Math.abs(v) * 0.5 : r() < 0.5 - Math.abs(v) * 0.5;
            const depth = 8 + Math.abs(v) * 30 + r() * 14;
            return { x: attHome ? 50 + depth : 50 - depth, y: 18 + r() * 64 };
        };

        const drawMomentum = (upTo) => {
            let svg = '';
            for(let min = drawn + 1; min <= upTo; min++) {
                const v = fl.mom[min] || 0, h = Math.max(0.4, Math.abs(v) * 14);
                svg += `<rect x="${min - 1 + 0.1}" y="${v >= 0 ? 15 - h : 15}" width="0.8" height="${h.toFixed(2)}" fill="${v >= 0 ? barH : barA}" opacity="${0.55 + Math.abs(v) * 0.45}"/>`;
            }
            if(svg) momG.insertAdjacentHTML('beforeend', svg);
            drawn = Math.max(drawn, upTo);
        };

        const renderStats = (minute) => {
            if(!statsEl) return;
            const possH = st.possN ? Math.round(st.possSum / st.possN * 100) : 50;
            const vals = { poss: [possH, 100 - possH], shots: st.shots, ont: st.ont, yellow: st.yellow, red: st.red };
            statsEl.querySelectorAll('[data-stat]').forEach(row => {
                const [h, a] = vals[row.dataset.stat];
                row.querySelector('.lp-sv-h').textContent = row.dataset.stat === 'poss' ? h + '%' : h;
                row.querySelector('.lp-sv-a').textContent = row.dataset.stat === 'poss' ? a + '%' : a;
                const tot = h + a;
                row.querySelector('.lp-sb-h').style.width = (tot ? h / tot * 100 : 0) + '%';
                row.querySelector('.lp-sb-a').style.width = (tot ? a / tot * 100 : 0) + '%';
            });
        };

        const cheer = () => {
            stands.forEach(s => { s.classList.remove('cheer'); void s.getBoundingClientRect(); s.classList.add('cheer'); });
        };

        const showGoal = (ev, score) => {
            const side = ev.side;
            const bg = side === 'home' ? col.home : col.away;
            const team = side === 'home' ? m.home : m.away;
            const mine = side === meta.mySide;
            const p = mine && ev.scorerId ? Store.state.team.find(x => x.id === ev.scorerId) : null;
            const pic = p ? UTILS.getPlayerFace(p, 64, { club: Store.state.club.name }) : UTILS.getClubBadge(team, 56);
            goalEl.style.setProperty('--goal-bg', bg);
            goalEl.style.setProperty('--goal-fg', textOn(bg));
            goalEl.innerHTML = `<div class="lp-goal-inner"><div class="lp-goal-word">GOAL!</div><div class="lp-goal-pic">${pic}</div>
                <div class="lp-goal-name">${esc(ev.scorerName || team)} <span>${ev.min}'</span></div><div class="lp-goal-score">${score[0]} - ${score[1]}</div></div>`;
            goalEl.classList.remove('show'); void goalEl.offsetWidth; goalEl.classList.add('show');
            pitch.classList.add(mine || !meta.mySide ? 'lp-flash' : 'lp-flash-bad');
            setTimeout(() => { goalEl.classList.remove('show'); pitch.classList.remove('lp-flash', 'lp-flash-bad'); }, 1700);
        };

        const addIcon = (ev) => {
            const ic = ICONS[ev.type];
            if(!ic) return;
            const el = document.createElement('span');
            el.className = 'lp-tl-ic';
            el.style.left = Math.min(97, Math.max(1.5, (ev.min / 90) * 100)) + '%';
            el.textContent = ic;
            el.title = ev.text || '';
            (ev.side === 'away' ? tlA : tlH).appendChild(el);
        };

        return {
            flavor: () => fl.flavor,
            setMatch(nm) { m = nm; fl = self.buildFlavor(nm, meta); },
            // Naar een minuut (bal, spelers, momentum, balbezit)
            setMinute(min, quiet = false) {
                for(let k = Math.max(1, st.possN + 1); k <= min; k++) { st.possSum += fl.poss[k] ?? 0.5; st.possN = k; }
                drawMomentum(min);
                const pos = ballFor(min);
                place(pos.x, pos.y, quiet);
                renderStats(min);
            },
            // Een gebeurtenis afspelen; geeft terug hoe lang de klok moet pauzeren (ms)
            onEvent(ev, score, quiet = false, speedMode = '1') {
                const i = ev.side === 'away' ? 1 : 0;
                const attackRight = ev.side !== 'away';
                let pause = 0;
                if(ev.type === 'goal') {
                    st.shots[i]++; st.ont[i]++;
                    if(!quiet) {
                        place(attackRight ? 99 : 1, 44 + Math.random() * 12, false);
                        cheer(); showGoal(ev, score);
                        pause = speedMode === '4' ? 1000 : 1700;
                    }
                } else if(ev.type === 'chance') {
                    st.shots[i]++; if(ev.outcome === 'saved') st.ont[i]++;
                    if(!quiet) {
                        place(attackRight ? (ev.outcome === 'saved' ? 94 : 96) : (ev.outcome === 'saved' ? 6 : 4), ev.outcome === 'wide' ? (Math.random() < 0.5 ? 38 : 62) : 45 + Math.random() * 10, false);
                        if(ev.side === meta.mySide || !meta.mySide) cheer();
                        pause = speedMode === 'hl' ? 500 : 0;
                    }
                } else if(ev.type === 'yellow') { st.yellow[i]++; pause = !quiet && speedMode === 'hl' ? 350 : 0; }
                else if(ev.type === 'red') {
                    st.red[i]++;
                    const d = dots.find(x => x.side === (ev.side === 'away' ? 'away' : 'home') && !x.gk && !x.gone && x.line === 2) || dots.find(x => x.side === ev.side && !x.gk && !x.gone);
                    if(d) { d.gone = true; d.el.classList.add('lp-off'); }
                    reds[ev.side] = (reds[ev.side] || 0) + 1;
                    pause = !quiet && speedMode === 'hl' ? 500 : 0;
                } else if(ev.type === 'injury' || ev.type === 'sub') { pause = !quiet && speedMode === 'hl' ? 350 : 0; }
                addIcon(ev);
                renderStats();
                return pause;
            },
            resetBall() { place(50, 50, false); }
        };
    }
};
