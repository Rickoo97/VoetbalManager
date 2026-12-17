// Clubhistorie (prijzenkast, legendes, records) en het spelersprofiel met potentieel.
// Per club bijgehouden in Store.state.clubHistory[clubnaam], zodat elke club die je
// managet zijn eigen geschiedenis heeft. Methodes worden aan Engine toegevoegd.
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';
import { Cards } from './cards.js';

const esc = s => UTILS.escapeHtml(String(s ?? ''));

export const ClubHistoryMethods = {
    ensureClubHistory(name = Store.state.club.name) {
        if(!Store.state.clubHistory || typeof Store.state.clubHistory !== 'object') Store.state.clubHistory = {};
        const all = Store.state.clubHistory;
        if(!all[name]) all[name] = { trophies: [], players: {}, records: {}, seasonGoals: {}, since: Store.state.game.season };
        const h = all[name];
        h.trophies = h.trophies || []; h.players = h.players || {}; h.records = h.records || {}; h.seasonGoals = h.seasonGoals || {};
        return h;
    },

    // Na elke eigen wedstrijd (competitie, beker, Europa): apps, goals en records
    recordClubMatch(my, th, events, opts = {}) {
        if(!Store.state.club || !Store.state.club.name) return;
        const h = this.ensureClubHistory();
        const season = Store.state.game.season;
        const lineup = this.getLineupPlayers();
        const ids = new Set(lineup.map(p => p.id));
        const goals = {};
        (events || []).forEach(e => { if(e && e.type === 'goal' && e.scorerId && ids.has(e.scorerId)) goals[e.scorerId] = (goals[e.scorerId] || 0) + 1; });
        lineup.forEach(p => {
            const r = h.players[p.id] || (h.players[p.id] = { name: p.name, pos: p.pos, flag: p.flag || '', apps: 0, goals: 0, first: season });
            r.name = p.name; r.pos = p.pos; r.apps++; r.last = season;
            r.goals += goals[p.id] || 0;
            if(goals[p.id]) h.seasonGoals[p.id] = (h.seasonGoals[p.id] || 0) + goals[p.id];
            p.seasonApps = (p.seasonApps || 0) + 1;
        });
        const rec = h.records, diff = my - th;
        const entry = { score: `${my}-${th}`, opp: opts.oppName || '?', season, comp: opts.comp || 'Competitie', diff };
        if(diff > 0 && (!rec.bigWin || diff > rec.bigWin.diff || (diff === rec.bigWin.diff && my > parseInt(rec.bigWin.score)))) rec.bigWin = entry;
        if(diff < 0 && (!rec.bigLoss || diff < rec.bigLoss.diff)) rec.bigLoss = entry;
        if(my + th > 0 && (!rec.mostGoals || my + th > rec.mostGoals.total)) rec.mostGoals = { ...entry, total: my + th };
        rec.curStreak = diff > 0 ? (rec.curStreak || 0) + 1 : 0;
        if(rec.curStreak > (rec.bestStreak?.n || 0)) rec.bestStreak = { n: rec.curStreak, season };
        rec.curUnbeaten = diff >= 0 ? (rec.curUnbeaten || 0) + 1 : 0;
        if(rec.curUnbeaten > (rec.bestUnbeaten?.n || 0)) rec.bestUnbeaten = { n: rec.curUnbeaten, season };
    },

    // Aan het einde van het seizoen: prijzen en seizoensrecords
    recordSeasonForClub(info) {
        const h = this.ensureClubHistory();
        const season = Store.state.game.season;
        const league = UTILS.getLeagueName(info.division);
        if(info.result === 'Kampioen') h.trophies.push({ season, icon: '🏆', label: `Kampioen ${league}`, major: info.division === 1 });
        else if(info.result === 'Promotie') h.trophies.push({ season, icon: '⬆️', label: `Promotie uit ${league}` });
        if(info.cupWin) h.trophies.push({ season, icon: '🥇', label: 'KNVB Beker', major: true });
        if(info.europe === '🏆 Winnaar') h.trophies.push({ season, icon: '🌍', label: 'Europa Cup', major: true });
        const rec = h.records;
        if(!rec.mostPts || info.points > rec.mostPts.pts) rec.mostPts = { pts: info.points, season, league };
        if(!rec.bestRank || info.division < rec.bestRank.division || (info.division === rec.bestRank.division && info.rank < rec.bestRank.rank)) rec.bestRank = { division: info.division, rank: info.rank, season, league };
        const top = Object.entries(h.seasonGoals).sort((a, b) => b[1] - a[1])[0];
        if(top) {
            const name = h.players[top[0]]?.name || '?';
            if(!rec.seasonTopScorer || top[1] > rec.seasonTopScorer.goals) rec.seasonTopScorer = { name, goals: top[1], season };
        }
        h.seasonGoals = {};
    },

    isLegend(r) { return r.apps >= 100 || r.goals >= 40; },

    // ------------------------------------------------------------------
    // POTENTIEEL: schatting die nauwkeuriger wordt met een beter trainingscomplex
    // ------------------------------------------------------------------
    // Groeiruimte in stappen: 3 = veel, 2 = redelijk, 1 = weinig, 0 = plafond (training doet niets meer).
    // Vanaf 28 is groei op papier er vaak nog wel, maar in de praktijk nauwelijks: dan hooguit 'weinig'.
    growthLevel(p) {
        let room = (p.potential ?? p.ovr) - p.ovr;
        if(p.age >= 28) room = Math.min(room, 1);
        return room >= 10 ? 3 : room >= 4 ? 2 : room > 0 ? 1 : 0;
    },

    potentialEstimate(p) {
        if(p.potential === undefined) this.assignPotential(p);
        const lvl = Store.state.club.facilities?.training || 1;
        const width = Math.max(0, 8 - lvl * 2); // lvl 1: ±6, lvl 4+: exact
        const shift = width ? (UTILS.hashString(String(p.id) + 'pot') % (width + 1)) - Math.floor(width / 2) : 0;
        // Vanaf 30 groeit niemand meer: het plafond is dan de huidige rating
        const pot = p.age >= 30 ? p.ovr : p.age >= 28 ? Math.min(p.potential, p.ovr + 2) : p.potential;
        const mid = pot + shift;
        let lo = Math.max(p.ovr, mid - Math.ceil(width / 2)), hi = Math.max(lo, Math.min(99, mid + Math.ceil(width / 2)));
        const stars = v => v >= 84 ? 5 : v >= 77 ? 4 : v >= 70 ? 3 : v >= 62 ? 2 : 1;
        // Plafond bereikt: dat weet je zeker (de training meldt het ook), dus geen schatting meer
        if(this.growthLevel(p) === 0) return { lo: p.ovr, hi: p.ovr, stars: stars(p.ovr), exact: true };
        return { lo, hi, stars: stars((lo + hi) / 2), exact: width === 0 };
    },

    starHtml(n) {
        return `<span class="pot-stars" aria-label="${n} van 5 sterren">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
    },

    // Ontwikkeling aan het eind van het seizoen: speeltijd telt mee voor jonge spelers,
    // en het potentieel kan nog verschuiven (laatbloeiers en talenten die stagneren).
    seasonDevelopmentExtras(p, delta, seasonLen) {
        const apps = p.seasonApps || 0;
        const share = seasonLen ? apps / seasonLen : 0;
        let note = null;
        if(p.age <= 23) {
            if(share >= 0.5 && p.ovr < p.potential) { delta += 1; }
            else if(share < 0.15 && delta > 0) { delta -= 1; }
            const r = Math.random();
            if(r < 0.12) { p.potential = Math.min(94, p.potential + UTILS.rand(2, 5)); note = 'bloom'; }
            else if(r < 0.2) { p.potential = Math.max(p.ovr + delta, p.potential - UTILS.rand(2, 4)); note = 'stall'; }
        }
        return { delta, note, apps };
    },

    recordOvrHistory(p) {
        if(!Array.isArray(p.ovrHistory)) p.ovrHistory = [];
        const s = Store.state.game.season;
        const last = p.ovrHistory[p.ovrHistory.length - 1];
        if(last && last.s === s) last.o = p.ovr; else p.ovrHistory.push({ s, o: p.ovr });
        if(p.ovrHistory.length > 12) p.ovrHistory.shift();
    },

    // ------------------------------------------------------------------
    // SPELERSPROFIEL
    // ------------------------------------------------------------------
    showPlayerProfile(id) {
        const p = (Store.state.team || []).find(x => x.id === id) || (Store.state.youthAcademy || []).find(x => x.id === id);
        if(!p) return;
        if(Store.state.tutorial && Store.state.tutorial.flags) Store.state.tutorial.flags.profile = true;
        if(!(Store.state.team || []).includes(p)) return this.showYouthProfile(p); // talent uit de academie
        const est = this.potentialEstimate(p);
        const ch = this.ensureClubHistory().players[p.id] || { apps: 0, goals: 0 };
        const hist = [...(p.ovrHistory || [])];
        if(!hist.length || hist[hist.length - 1].s !== Store.state.game.season) hist.push({ s: Store.state.game.season, o: p.ovr });
        const seasonLen = this.getSeasonLength();
        const playedDays = Math.max(1, Store.state.game.day - 1);
        const share = Math.round(((p.seasonApps || 0) / playedDays) * 100);

        // Groeigrafiek (OVR per seizoen + potentieel als stippellijn)
        let chart = '';
        if(hist.length >= 1) {
            const W = 260, H = 90, pad = 18;
            const vals = hist.map(x => x.o).concat([est.hi]);
            const min = Math.min(...vals) - 3, max = Math.max(...vals) + 3;
            const X = i => hist.length === 1 ? W / 2 : pad + i * (W - 2 * pad) / (hist.length - 1);
            const Y = v => H - 14 - (v - min) / (max - min) * (H - 28);
            const pts = hist.map((x, i) => `${X(i).toFixed(1)},${Y(x.o).toFixed(1)}`).join(' ');
            chart = `<svg viewBox="0 0 ${W} ${H}" class="prof-chart" aria-label="Ontwikkeling">
                <rect x="0" y="${Y(est.hi).toFixed(1)}" width="${W}" height="${Math.max(1, Y(est.lo) - Y(est.hi)).toFixed(1)}" fill="var(--accent)" opacity="0.12"/>
                <line x1="0" x2="${W}" y1="${Y(est.hi).toFixed(1)}" y2="${Y(est.hi).toFixed(1)}" stroke="var(--accent)" stroke-dasharray="4 3" stroke-width="1"/>
                <text x="${W - 4}" y="${(Y(est.hi) - 4).toFixed(1)}" text-anchor="end" font-size="9" fill="var(--accent-text)">Potentieel</text>
                <polyline points="${pts}" fill="none" stroke="var(--text-main)" stroke-width="2"/>
                ${hist.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.o).toFixed(1)}" r="3" fill="var(--text-main)"/><text x="${X(i).toFixed(1)}" y="${(Y(x.o) - 7).toFixed(1)}" text-anchor="middle" font-size="9" fill="var(--text-main)">${x.o}</text><text x="${X(i).toFixed(1)}" y="${H - 2}" text-anchor="middle" font-size="8" fill="var(--text-muted)">S${x.s}</text>`).join('')}
            </svg>`;
        }
        let advice;
        const room = est.hi - p.ovr, growth = this.growthLevel(p);
        if(p.age >= 31) advice = `📉 Op zijn ${p.age}e gaat hij elk seizoen wat achteruit. Denk aan een opvolger.`;
        else if(growth === 0) advice = `🧱 Zit aan zijn plafond: training maakt hem niet meer beter.`;
        else if(room <= 0) advice = `🧱 Zit bijna aan zijn plafond. Op zijn leeftijd groeit hij nauwelijks nog.`;
        else if(p.age <= 23) advice = share >= 50 ? `🚀 Krijgt genoeg speeltijd (${share}%): jonge spelers groeien dan sneller.` : `⏱️ Speelt ${share}% van de wedstrijden. Met meer dan de helft groeit hij sneller; onder 15% remt zijn groei af.`;
        else advice = `📈 Nog ruimte tot ${est.exact ? est.hi : `±${est.hi}`}. Training helpt, maar op zijn leeftijd gaat het langzamer.`;
        const potTxt = est.exact ? `${est.hi}` : `${est.lo}-${est.hi}`;
        const row = (l, v) => `<div class="prof-row"><span>${l}</span><strong>${v}</strong></div>`;
        const html = `<div class="prof">
            <div class="prof-card">${Cards.render(p, { size: 'md', growth })}</div>
            <div class="prof-info">
                <div class="prof-pot"><div class="muted" style="font-size:11px; text-transform:uppercase; letter-spacing:.5px">Potentieel</div>${this.starHtml(est.stars)}<div style="font-size:13px">${potTxt}${est.exact ? '' : ' <span class="muted">(schatting)</span>'}${growth === 0 ? ' <span class="pot-max">Plafond bereikt</span>' : ''}</div></div>
                ${row('Leeftijd', p.age + ' jr')}${row('Positie', p.pos)}${Store.state.team.includes(p) ? row('Conditie', this.condHtml(p)) : ''}${row('Contract', (p.contractYears ?? '-') + ' jr')}${row('Salaris', UTILS.fmtMoney(p.wage || 0) + '/wk')}${row('Waarde', UTILS.fmtMoney(p.value || 0))}
                ${row('Voor de club', `${ch.apps} duels · ${ch.goals} goals`)}${row('Dit seizoen', `${p.seasonApps || 0} van ${seasonLen} duels`)}
            </div>
        </div>
        <div class="prof-chart-wrap">${chart}</div>
        <div class="prof-advice">${advice}</div>
        ${est.exact ? '' : `<div class="muted" style="font-size:11px; margin-top:6px">Een beter trainingscomplex maakt de schatting nauwkeuriger (vanaf niveau 4 exact).</div>`}`;
        // Acties links, OK blijft rechts staan: zo zet je niemand per ongeluk te koop bij het sluiten
        const sale = Store.state.team.includes(p) ? this.saleState(p) : null;
        const buttons = [];
        if(sale && sale.canSell) {
            if(sale.offer) buttons.push({ label: 'Bekijk bod', class: 'secondary', onClick: () => this.sellWithChoice(sale.offer.id) });
            else buttons.push({ label: sale.listed ? 'Niet meer te koop' : 'Verkoop', class: sale.listed ? 'secondary' : 'danger', onClick: () => this.toggleTransferList(p.id) });
            if((p.contractYears ?? 1) <= 1) buttons.push({ label: 'Verleng', class: 'secondary', onClick: () => this.extendContract(p.id) });
        }
        buttons.push({ label: 'OK', class: 'primary' });
        UI.modalQueue.push({ title: `${p.flag || ''} ${esc(p.name)}`, html, buttons });
        UI._processModalQueue();
    }
};
