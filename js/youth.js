// Jeugdacademie: drie elftallen (onder 15, onder 18, onder 20) met een eigen competitie, elke zomer
// een nieuwe lichting, een paar scoutreizen per seizoen en training waarbij talenten tijdens het
// seizoen groeien. Instellingen staan in CONFIG.youth.
// Methodes worden in engine.js aan Engine toegevoegd: `this` = Engine.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';
import { Cards } from './cards.js';

const esc = s => UTILS.escapeHtml(String(s ?? ''));
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
// Normaal verdeeld getal rond 0 (ongeveer -3 tot 3)
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() + Math.random() + Math.random() - 3) * 1.41;
const KEYS = ['o15', 'o18', 'o20'];
const FOCUS = { all: 'Compleet', att: 'Aanval', def: 'Verdediging', spd: 'Snelheid' };
// Wie er scoort: spitsen het vaakst, keepers nooit
const SCORE_WEIGHT = { ATT: 5, MID: 2.4, DEF: 0.7, GK: 0 };

export const YouthMethods = {
    YOUTH_KEYS: KEYS,
    YOUTH_FOCUS: FOCUS,

    youthOpen() { return Store.state.club.facilities.training >= CONFIG.youth.unlockLevel; },
    youthTeamOf(p) { return KEYS.find(k => p.age <= CONFIG.youth.teams[k].to) || 'o20'; },
    youthSquad(k) { return (Store.state.youthAcademy || []).filter(p => this.youthTeamOf(p) === k).sort((a, b) => b.ovr - a.ovr); },
    youthRoom(k) { return Math.max(0, CONFIG.youth.teams[k].cap - this.youthSquad(k).filter(p => !p.keep).length); },

    // ------------------------------------------------------------------
    // NIVEAU EN NIEUWE TALENTEN
    // ------------------------------------------------------------------
    // Hoeveel punten een talent gemiddeld per seizoen groeit
    youthGrowthPerSeason(lvl = Store.state.club.facilities.training, q = this.staffQ('youth')) {
        const G = CONFIG.youth.growth;
        return G.base + G.perLevel * lvl + G.staff * q;
    },
    // Normale rating op een bepaalde leeftijd bij een trainingscomplex van dit niveau
    youthLevelAt(age, lvl) {
        const Y = CONFIG.youth;
        return Y.startAt13.base + Y.startAt13.perLevel * lvl + (age - 13) * (Y.growth.base + Y.growth.perLevel * lvl);
    },

    createTalent(age, bonus = 0) {
        const P = CONFIG.youth.potential, lvl = Store.state.club.facilities.training, q = this.staffQ('youth');
        const mean = P.base + P.perLevel * lvl + P.staff * q + bonus;
        let pot = mean + gauss() * P.spread;
        if(Math.random() < P.wonderChance) pot += P.wonderBonus;
        const target = this.youthLevelAt(age, lvl) + 2 * q + (pot - mean) / 5 + UTILS.rand(-3, 3);

        const p = this.createPlayer(null, age);
        const scale = target / Math.max(1, p.ovr), c = n => clamp(Math.round(n * scale), 10, 99);
        p.att = c(p.att); p.def = c(p.def); p.spd = c(p.spd);
        this.recalcPlayer(p);
        p.potential = Math.round(clamp(pot, p.ovr + 5, 94));
        p.value = 10000; p.wage = 100; p.contractYears = 3;
        p.ovrHistory = [];
        this._youthDefaults(p);
        p.scoutGrade = this.scoutGradeFor(p, lvl);
        return p;
    },

    // Velden die alleen in de jeugd nodig zijn (ook voor talenten uit oude saves)
    _youthDefaults(p) {
        p.focus = p.focus || this.youthBestFocus(p);
        p.prog = p.prog || 0;
        p.joined = p.joined ?? p.age;
        p.y = p.y || { a: 0, g: 0, r: 0, s: p.ovr };
        p.yLog = p.yLog || [{ a: p.age, o: p.ovr }];
        return p;
    },

    youthBestFocus(p) { return { GK: 'def', DEF: 'def', MID: 'all', ATT: 'att' }[this.getPosGroup(p.pos)]; },
    // Past deze training bij zijn positie? 1 = ja, -1 = nee, 0 = neutraal
    youthFocusFit(p, f = p.focus) {
        if(f === 'all') return 0;
        return { GK: ['def'], DEF: ['def', 'spd'], MID: ['def', 'att'], ATT: ['att', 'spd'] }[this.getPosGroup(p.pos)].includes(f) ? 1 : -1;
    },

    // Scoutingcijfer A-D op basis van het (verborgen) plafond, met kans op één cijfer ernaast.
    // Die kans is kleiner bij een beter complex, en neemt af naarmate hij langer bij je speelt.
    scoutGradeFor(p, lvl) {
        const grades = ['A', 'B', 'C', 'D'];
        let idx = p.potential >= 80 ? 0 : p.potential >= 72 ? 1 : p.potential >= 64 ? 2 : 3;
        const years = Math.max(0, p.age - (p.joined ?? p.age));
        const err = Math.max(0.04, (0.4 - lvl * 0.03 - 0.08 * this.staffQ('youth')) * Math.pow(0.7, years));
        if(Math.random() < err) idx += Math.random() < 0.5 ? -1 : 1;
        return grades[clamp(idx, 0, 3)];
    },
    scoutGradeLabel(g) {
        return { A: 'A — Toptalent 🌟🌟🌟', B: 'B — Veelbelovend 🌟🌟', C: 'C — Degelijk 🌟', D: 'D — Beperkt' }[g] || 'Onbekend';
    },
    // Wat het cijfer in de praktijk betekent
    youthGradeMeaning(g) {
        return { A: 'kan Divisie 1 halen', B: 'kan Divisie 2 halen', C: 'kan Divisie 3 halen', D: 'haalt waarschijnlijk Divisie 4' }[g] || '';
    },

    // ------------------------------------------------------------------
    // SEIZOEN VOORBEREIDEN (ook: academie gaat open, of een save van vóór 3.28)
    // ------------------------------------------------------------------
    ensureYouth() {
        const s = Store.state;
        if(!s.club || !s.club.id || !this.youthOpen() || s.manager?.unemployed) return null;
        if(!Array.isArray(s.youthAcademy)) s.youthAcademy = [];
        if(!s.youth) this._openAcademy();
        const y = s.youth;
        if(y.season !== s.game.season || y.div !== s.club.division) this._startYouthSeason();
        return y;
    },

    _openAcademy() {
        const s = Store.state, done = Math.max(0, s.game.day - 1) / this.getSeasonLength();
        // Talenten uit een oude save: die vallen nooit af, en krijgen de groei van dit seizoen alsnog
        s.youthAcademy.forEach(p => { p.keep = 1; this._youthDefaults(p); this._addYouthGrowth(p, this.youthGrowthPerSeason() * done); });
        const want = { o15: 5, o18: 5, o20: 3 };
        KEYS.forEach(k => {
            const T = CONFIG.youth.teams[k];
            for(let n = this.youthSquad(k).length; n < want[k]; n++) s.youthAcademy.push(this.createTalent(UTILS.rand(T.from, T.to)));
        });
        s.youth = { season: 0, div: 0, trips: 0, cand: null, intake: null, opened: this._roundNr(), last: null, teams: {} };
    },

    _startYouthSeason() {
        const s = Store.state, y = s.youth, clubs = s.competitions[s.club.division] || [];
        y.season = s.game.season; y.div = s.club.division; y.trips = 0; y.last = null;
        KEYS.forEach(k => {
            const table = {};
            clubs.forEach(c => { table[c.id] = [0, 0, 0, 0, 0, 0]; }); // punten, winst, gelijk, verlies, voor, tegen
            // Clubjongens: vullen het elftal aan tot elf
            const fill = ['K', 'CV', 'CV', 'VL', 'VR', 'CM', 'DM', 'CAM', 'LB', 'RB', 'SP'].map(pos => ({ n: this.createPlayer(pos, 17).name, pos, g: 0 }));
            y.teams[k] = { table, fill, res: [] };
        });
        // Al een deel van het seizoen gespeeld? Dan die rondes zonder jouw talenten naspelen
        for(let d = 1; d < s.game.day; d++) KEYS.forEach(k => this._playYouthRound(k, d, true));
    },

    // ------------------------------------------------------------------
    // WEDSTRIJDEN
    // ------------------------------------------------------------------
    youthClubName(name) { return String(name || '').replace(/^Jong /, ''); },

    // Sterkte van een tegenstander: hoort bij het niveau van jouw divisie, met per club een vaste afwijking
    _youthOppLevel(k, club, avg) {
        const T = CONFIG.youth.teams[k], lvl = CONFIG.youth.oppLevel[Store.state.club.division];
        const luck = (UTILS.hashString(club.id + k + Store.state.game.season) % 13) - 6;
        return this.youthLevelAt((T.from + T.to + 1) / 2, lvl) + T.rivals + luck * 0.8 + clamp((club.strength - avg) * 0.25, -3, 3);
    },

    // Opstelling: talenten eerst op hun eigen linie, daarna op een open plek; clubjongens vullen aan
    youthLineup(k, withTalents = true) {
        const need = { GK: 1, DEF: 4, MID: 3, ATT: 3 }, xi = [], rest = [];
        const T = CONFIG.youth.teams[k], lvl = Store.state.club.facilities.training;
        if(withTalents) this.youthSquad(k).forEach(p => {
            const g = this.getPosGroup(p.pos);
            if(need[g] > 0) { need[g]--; xi.push({ p, g, ovr: p.ovr, att: p.att, def: p.def }); } else rest.push(p);
        });
        const subs = [];
        rest.forEach(p => {
            const g = p.pos === 'K' ? null : ['MID', 'DEF', 'ATT'].find(x => need[x] > 0);
            if(g) { need[g]--; xi.push({ p, g, ovr: p.ovr - 3, att: p.att, def: p.def }); } else subs.push(p);
        });
        const base = this.youthLevelAt((T.from + T.to + 1) / 2, lvl) - 3;
        const fill = [...(Store.state.youth?.teams[k]?.fill || [])];
        Object.entries(need).forEach(([g, n]) => { while(n-- > 0) { const i = fill.findIndex(f => this.getPosGroup(f.pos) === g); const f = i >= 0 ? fill.splice(i, 1)[0] : null; xi.push({ f, g, ovr: base, att: base + (g === 'ATT' ? 12 : 0), def: base }); } });
        return { xi, subs: subs.slice(0, 5) };
    },

    _youthGoals(diff) {
        let goals = 0, left = clamp(1.5 * Math.exp(diff / 13), 0.25, 6);
        const limit = Math.exp(-left); let prod = Math.random();
        while(prod > limit && goals < 12) { goals++; prod *= Math.random(); }
        return goals;
    },

    _playYouthRound(k, day, catchUp = false) {
        const s = Store.state, clubs = s.competitions[s.club.division] || [], t = s.youth.teams[k];
        const round = (s.schedules?.[s.club.division] || [])[day - 1];
        if(!round || !t) return null;
        const avg = clubs.reduce((a, c) => a + (c.strength || 0), 0) / Math.max(1, clubs.length);
        const add = (id, f, a) => { const r = t.table[id]; if(!r) return; r[0] += f > a ? 3 : f === a ? 1 : 0; r[f > a ? 1 : f === a ? 2 : 3]++; r[4] += f; r[5] += a; };
        let mine = null;
        round.forEach(m => {
            const h = clubs.find(c => c.id === m.h), a = clubs.find(c => c.id === m.a);
            if(!h || !a) return;
            if(m.h === s.club.id || m.a === s.club.id) { mine = { home: m.h === s.club.id, opp: m.h === s.club.id ? a : h }; return; }
            const diff = this._youthOppLevel(k, h, avg) - this._youthOppLevel(k, a, avg) + 1.5;
            const gh = this._youthGoals(diff), ga = this._youthGoals(-diff);
            add(h.id, gh, ga); add(a.id, ga, gh);
        });
        if(!mine) return null;

        // Jouw wedstrijd: aanval tegen hun niveau, verdediging tegen hun niveau
        const { xi, subs } = this.youthLineup(k, !catchUp), opp = this._youthOppLevel(k, mine.opp, avg), home = mine.home ? 1.5 : -1.5;
        const mean = a => a.reduce((x, n) => x + n, 0) / Math.max(1, a.length), ovr = mean(xi.map(x => x.ovr));
        const attack = ovr + 0.15 * (mean(xi.filter(x => x.g === 'ATT' || x.g === 'MID').map(x => x.att - x.ovr)) - 8);
        const defence = ovr + 0.15 * (mean(xi.filter(x => x.g === 'DEF' || x.g === 'GK').map(x => x.def - x.ovr)) - 8);
        const gf = this._youthGoals(attack - opp + home), ga = this._youthGoals(opp - defence - home);
        add(s.club.id, gf, ga); add(mine.opp.id, ga, gf);

        // Doelpuntenmakers
        const scorers = new Map(), pool = [...xi.map(x => ({ x, w: SCORE_WEIGHT[x.g] * Math.max(5, x.att) })), ...subs.map(p => ({ x: { p, g: this.getPosGroup(p.pos) }, w: SCORE_WEIGHT[this.getPosGroup(p.pos)] * p.att * 0.35 }))];
        const total = pool.reduce((a, e) => a + e.w, 0);
        for(let i = 0; i < gf; i++) { let r = Math.random() * total; const e = pool.find(q => (r -= q.w) <= 0) || pool[0]; scorers.set(e.x, (scorers.get(e.x) || 0) + 1); }
        const names = [];
        scorers.forEach((n, x) => {
            if(x.f) x.f.g += n;
            names.push(`${(x.p ? x.p.name : x.f?.n || 'Clubjongen').split(' ').slice(1).join(' ')}${n > 1 ? ` ${n}` : ''}`);
        });
        t.res.push({ d: day, o: this.youthClubName(mine.opp.name), h: mine.home ? 1 : 0, f: gf, a: ga, s: names.join(', ') });
        if(catchUp) return null;

        // Cijfers en speelminuten
        const played = new Map();
        const rate = (x, share) => {
            const goals = scorers.get(x) || 0;
            const r = clamp(6.3 + (gf > ga ? 0.4 : gf < ga ? -0.4 : 0) + goals * 0.9 + (ga === 0 && (x.g === 'DEF' || x.g === 'GK') ? 0.5 : 0) + (x.p.ovr - opp) * 0.04 + gauss() * 0.5, 4, 10);
            x.p.y.a++; x.p.y.g += goals; x.p.y.r += r;
            played.set(x.p.id, { share, r, goals });
        };
        xi.filter(x => x.p).forEach(x => rate(x, 1));
        subs.forEach(p => { const x = pool.find(e => e.x.p === p).x; rate(x, 0.4); });
        return { played, gf, ga, opp: this.youthClubName(mine.opp.name) };
    },

    // Elke speelronde: drie wedstrijden en training
    processYouthRound() {
        const y = this.ensureYouth();
        if(!y) return;
        const s = Store.state, day = s.game.day, len = this.getSeasonLength(), perSeason = this.youthGrowthPerSeason();
        const grown = [], stars = [];
        KEYS.forEach(k => {
            if(y.teams[k].res.some(r => r.d === day)) return; // deze ronde is al gespeeld
            const m = this._playYouthRound(k, day);
            this.youthSquad(k).forEach(p => {
                const pl = m?.played.get(p.id);
                const minutes = pl ? (pl.share === 1 ? 1.1 : 0.9) + (pl.r >= 7.5 ? 0.15 : 0) : 0.7;
                const up = this._addYouthGrowth(p, perSeason / len * minutes);
                if(up) grown.push({ id: p.id, n: p.name, o: p.ovr });
                if(day === Math.round(len / 2)) p.yLog.push({ a: p.age + 0.5, o: p.ovr });
                if(pl?.goals >= 3) stars.push(`🎩 ${p.name} (${CONFIG.youth.teams[k].short}) maakt ${pl.goals} goals tegen ${m.opp}.`);
            });
            if(m && m.gf - m.ga >= 6) stars.push(`🎓 ${CONFIG.youth.teams[k].short} van ${s.club.name} wint met ${m.gf}-${m.ga} van ${m.opp}.`);
        });
        y.last = { d: day, grown };
        if(day >= 3) y.intake = null;
        if(stars.length) this.addNews(stars[0]);
    },

    // ------------------------------------------------------------------
    // TRAINING EN GROEI
    // ------------------------------------------------------------------
    _addYouthGrowth(p, amount) {
        const Y = CONFIG.youth, room = p.potential - p.ovr;
        if(room <= 0) { p.prog = 0; return 0; }
        const fit = this.youthFocusFit(p);
        p.prog += amount * clamp(room / 24, 0.3, 1.75) * (p.extra ? Y.extraFactor : 1) * (fit > 0 ? 1.08 : fit < 0 ? 0.85 : 1);
        let up = 0;
        while(p.prog >= 1 && p.ovr < p.potential) { p.prog -= 1; this._raiseYouth(p); up++; }
        if(p.ovr >= p.potential) p.prog = 0;
        return up;
    },

    // Eén punt rating erbij = drie punten op aanval/verdediging/snelheid; de focus krijgt er twee
    _raiseYouth(p) {
        const before = p.ovr, stats = ['att', 'def', 'spd'];
        const order = p.focus === 'all' ? ['att', 'def', 'spd'] : [p.focus, p.focus, UTILS.choice(stats.filter(x => x !== p.focus))];
        order.forEach(st => {
            // Niemand wordt een extreme specialist: dan gaat het punt naar zijn zwakste kant
            const to = p[st] >= Math.min(99, before + 22) ? stats.reduce((a, b) => p[b] < p[a] ? b : a) : st;
            p[to] = Math.min(99, p[to] + 1);
        });
        this.recalcPlayer(p);
        p.value = 10000; p.wage = 100;
    },

    setYouthFocus(id, f) {
        const p = (Store.state.youthAcademy || []).find(x => x.id === id);
        if(!p || !FOCUS[f]) return;
        p.focus = f;
        Store.save(); UI.render();
        UI.toast(this.youthFocusFit(p) < 0 ? `${p.name}: past niet bij zijn positie, hij groeit iets langzamer` : `${p.name} traint nu op ${FOCUS[f].toLowerCase()}`);
    },

    youthExtraCount() { return (Store.state.youthAcademy || []).filter(p => p.extra).length; },
    toggleYouthExtra(id) {
        const p = (Store.state.youthAcademy || []).find(x => x.id === id), max = CONFIG.youth.extraSlots;
        if(!p) return;
        if(!p.extra && this.youthExtraCount() >= max) return UI.toast(`Er is plek voor ${max} talenten. Haal eerst iemand eruit.`);
        p.extra = p.extra ? 0 : 1;
        Store.save(); UI.render();
    },
    // De trainer kiest: beste cijfer eerst, daarna de meeste groei voor de boeg
    autoYouthExtra() {
        const list = Store.state.youthAcademy || [], rank = p => 'ABCD'.indexOf(p.scoutGrade || 'D');
        list.forEach(p => { p.extra = 0; });
        [...list].filter(p => p.ovr < p.potential).sort((a, b) => rank(a) - rank(b) || b.age - a.age || b.ovr - a.ovr).slice(0, CONFIG.youth.extraSlots).forEach(p => { p.extra = 1; });
        Store.save(); UI.render();
        UI.toast('De trainer heeft de extra training verdeeld');
    },

    // ------------------------------------------------------------------
    // SCOUTREIZEN: een paar per seizoen, kies één van drie talenten
    // ------------------------------------------------------------------
    youthTripsMax() { return CONFIG.youth.trips + (this.staffQ('youth') >= 0.6 ? 1 : 0); },
    youthTripsLeft() { return Math.max(0, this.youthTripsMax() - (Store.state.youth?.trips || 0)); },
    youthTripCost() {
        const Y = CONFIG.youth, lvl = Store.state.club.facilities.training;
        return Math.round((Y.tripBase + Y.tripPerLevel * Math.max(0, lvl - Y.unlockLevel)) * (1 - 0.4 * this.staffQ('youth')) / 500) * 500;
    },

    scoutYouth(k = Store.state.ui.youthTeam || 'o18') {
        const y = this.ensureYouth();
        if(!y) return UI.toast(`Je hebt trainingscomplex niveau ${CONFIG.youth.unlockLevel} nodig`);
        const T = CONFIG.youth.teams[k], cost = this.youthTripCost();
        if(y.cand) return UI.toast('Kies eerst iemand van je vorige scoutreis');
        if(!this.youthTripsLeft()) return UI.toast('Je scoutreizen voor dit seizoen zijn op');
        if(!this.youthRoom(k)) return UI.toast(`${T.short} zit vol. Laat eerst iemand gaan.`);
        if(Store.state.club.budget < cost) return UI.toast(`Een scoutreis kost ${UTILS.fmtMoney(cost)}`);
        Store.state.club.budget -= cost;
        y.trips++;
        y.cand = { k, list: Array.from({ length: CONFIG.youth.tripChoices }, () => this.createTalent(UTILS.rand(T.from, Math.min(T.to, T.from + 1)), CONFIG.youth.tripBonus)).sort((a, b) => b.ovr - a.ovr) };
        Store.state.ui.youthTeam = k;
        Store.save(); UI.render();
        UI.toast('🔎 De scout is terug: kies één talent');
    },

    pickScouted(id) {
        const y = Store.state.youth;
        if(!y?.cand) return;
        const p = y.cand.list.find(x => x.id === id);
        y.cand = null;
        if(p) { p.isNew = Store.state.game.season; Store.state.youthAcademy.push(p); }
        Store.save(); UI.render();
        UI.toast(p ? `🤝 ${p.name} komt bij je academie` : 'Je stuurt ze alle drie naar huis');
    },

    // ------------------------------------------------------------------
    // DOORSCHUIVEN EN AFSCHEID
    // ------------------------------------------------------------------
    promoteYouth(id) {
        const s = Store.state, idx = s.youthAcademy.findIndex(x => x.id === id), Y = CONFIG.youth;
        if(idx < 0) return;
        const p = s.youthAcademy[idx];
        if(p.age < Y.minAgePro) return UI.toast(`${p.name} is ${p.age}. Een profcontract mag vanaf ${Y.minAgePro} jaar.`);
        if(s.team.length >= 30) return UI.toast('Selectie is vol!');
        if(s.club.budget < Y.contractCost) return UI.toast('Te weinig geld');
        s.club.budget -= Y.contractCost;
        const grade = p.scoutGrade;
        s.youthAcademy.splice(idx, 1);
        ['prog', 'focus', 'extra', 'keep', 'y', 'yLog', 'isNew'].forEach(f => delete p[f]);
        p.academy = true;     // zelf opgeleid (voor de mijlpaal 'Eigen kweek')
        this.recalcPlayer(p); // echt salaris en marktwaarde zodra hij profvoetballer wordt
        this.recordOvrHistory(p);
        p.contractYears = 3; p.cond = 100;
        s.team.push(p);
        Store.save(); UI.render();
        UI.alert("🎓 Eigen kweek!", Cards.revealHtml(p, `<strong>${esc(p.name)}</strong> tekent zijn eerste profcontract!`, `Scoutingoordeel: ${this.scoutGradeLabel(grade)}`));
    },

    releaseYouth(id) {
        const p = Store.state.youthAcademy.find(x => x.id === id);
        if(!p) return;
        UI.confirm('👋 Talent laten gaan?', `<strong>${esc(p.name)}</strong> (${p.age} jr, rating ${p.ovr}) verlaat je academie. Dit kun je niet terugdraaien.`, () => {
            Store.state.youthAcademy = Store.state.youthAcademy.filter(x => x.id !== id);
            Store.save(); UI.render();
            UI.toast(`👋 ${p.name} verlaat de academie`);
        }, { yesLabel: 'Laten gaan' });
    },

    // Wie past er volgend seizoen niet meer bij? Laagste cijfer eerst; extra training en oude saves zijn veilig.
    youthSurplus(ageUp = 1) {
        const out = [], list = Store.state.youthAcademy || [], rank = p => 'ABCD'.indexOf(p.scoutGrade || 'D');
        KEYS.forEach(k => {
            const T = CONFIG.youth.teams[k];
            const squad = list.filter(p => !p.keep && p.age + ageUp <= 19 && (KEYS.find(x => p.age + ageUp <= CONFIG.youth.teams[x].to) || 'o20') === k);
            // Onder 15 houdt altijd plek vrij voor de nieuwe lichting
            const cap = k === 'o15' ? T.cap - CONFIG.youth.intake[0] : T.cap;
            const over = squad.length - cap;
            if(over > 0) out.push(...squad.filter(p => !p.extra).sort((a, b) => rank(b) - rank(a) || a.ovr - b.ovr).slice(0, over));
        });
        return out;
    },

    // ------------------------------------------------------------------
    // SEIZOENSWISSEL: eindstand, een jaar ouder, doorstromen en de nieuwe lichting
    // (game.season is dan al opgehoogd). Geeft HTML voor het seizoensrapport terug.
    // ------------------------------------------------------------------
    youthTable(k) {
        const t = Store.state.youth?.teams[k];
        if(!t) return [];
        const clubs = Object.values(Store.state.competitions).flat();
        return Object.entries(t.table).map(([id, r]) => ({ id, name: this.youthClubName(clubs.find(c => c.id === id)?.name || '?'), pts: r[0], w: r[1], d: r[2], l: r[3], gf: r[4], ga: r[5], played: r[1] + r[2] + r[3], you: id === Store.state.club.id }))
            .sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
    },

    youthTopScorers(k, n = 5) {
        const t = Store.state.youth?.teams[k];
        return [...this.youthSquad(k).filter(p => p.y?.g).map(p => ({ name: p.name, g: p.y.g, id: p.id })), ...(t?.fill || []).filter(f => f.g).map(f => ({ name: f.n, g: f.g }))].sort((a, b) => b.g - a.g).slice(0, n);
    },

    processYouthSeason() {
        const s = Store.state, y = s.youth;
        if(!y || !Array.isArray(s.youthAcademy) || !this.youthOpen()) return '';
        const lvl = s.club.facilities.training, season = s.game.season - 1, parts = [];

        // 1. Eindstand en titels
        const places = [];
        KEYS.forEach(k => {
            const T = CONFIG.youth.teams[k], table = this.youthTable(k), rank = table.findIndex(r => r.you) + 1;
            if(!rank || !table[rank - 1].played) return;
            places.push(`${T.short} ${rank}e`);
            if(rank === 1) {
                s.club.budget += T.prize;
                this.ensureClubHistory().trophies.push({ season, icon: '🎓', label: `Jeugdkampioen ${T.short}` });
                const st = this.ensureCareer().stats; st.youthTitles = (st.youthTitles || 0) + 1;
                this.addNews(`🎓 ${T.short} van ${s.club.name} is jeugdkampioen!`);
                parts.push(`🏆 <strong>${T.name} is kampioen!</strong> Premie: ${UTILS.fmtMoney(T.prize)}`);
            }
        });
        if(places.length) parts.push(`Eindstand: ${places.join(' · ')}`);

        // 2. Iedereen een jaar ouder; het plafond kan nog wat schuiven en de scout kijkt opnieuw
        const grew = s.youthAcademy.map(p => ({ p, d: p.ovr - (p.y?.s ?? p.ovr) })).filter(x => x.d > 0).sort((a, b) => b.d - a.d);
        if(grew.length) parts.push(`📈 Meeste groei: ${grew.slice(0, 3).map(x => `${esc(x.p.name)} (+${x.d}, nu ${x.p.ovr})`).join(', ')}`);
        const late = [];
        s.youthAcademy.forEach(p => {
            this._youthDefaults(p);
            p.age++; delete p.isNew;
            const r = Math.random();
            if(r < 0.10) { p.potential = Math.min(94, p.potential + UTILS.rand(2, 5)); late.push(p.name); }
            else if(r < 0.20) p.potential = Math.max(p.ovr, p.potential - UTILS.rand(2, 4));
            p.scoutGrade = this.scoutGradeFor(p, lvl);
            p.y = { a: 0, g: 0, r: 0, s: p.ovr };
            p.yLog.push({ a: p.age, o: p.ovr });
            if(p.yLog.length > 16) p.yLog.shift();
            this.recordOvrHistory(p);
        });
        if(late.length) parts.push(`🌟 Maakt een sprong: ${late.map(esc).join(', ')}`);

        // 3. Te oud, of geen plek meer in het volgende elftal
        const old = s.youthAcademy.filter(p => p.age >= 20);
        s.youthAcademy = s.youthAcademy.filter(p => p.age < 20);
        const cut = this.youthSurplus(0);
        s.youthAcademy = s.youthAcademy.filter(p => !cut.includes(p));
        if(old.length) parts.push(`🚪 Te oud voor de jeugd, vertrokken: ${old.map(p => esc(p.name)).join(', ')}`);
        if(cut.length) parts.push(`👋 Afgevallen (geen plek): ${cut.map(p => esc(p.name)).join(', ')}`);

        // 4. Nieuwe lichting van 13-jarigen
        const [lo, hi] = CONFIG.youth.intake, boys = Array.from({ length: Math.min(this.youthRoom('o15'), UTILS.rand(lo, hi)) }, () => this.createTalent(13));
        boys.forEach(p => { p.isNew = s.game.season; s.youthAcademy.push(p); });
        y.cand = null;
        y.intake = { n: boys.length, best: boys.map(p => p.scoutGrade).sort()[0] || null };
        if(boys.length) parts.push(`✨ Nieuwe lichting: ${boys.length} jongens van 13${y.intake.best === 'A' ? ', met een toptalent!' : ''}`);
        const last = s.youthAcademy.filter(p => p.age === 19);
        if(last.length) parts.push(`⏳ Laatste jaar in de jeugd: ${last.map(p => esc(p.name)).join(', ')}`);
        return parts.length ? `<br><br>🎓 <strong>Jeugdacademie</strong><br>- ${parts.join('<br>- ')}` : '';
    },

    // ------------------------------------------------------------------
    // PROFIEL VAN EEN TALENT
    // ------------------------------------------------------------------
    youthChart(p) {
        const pts = [...p.yLog], lastA = pts[pts.length - 1]?.a ?? p.age;
        const now = p.age + Math.min(0.95, (Store.state.game.day - 1) / this.getSeasonLength());
        if(now > lastA + 0.04) pts.push({ a: now, o: p.ovr, now: 1 });
        const band = { A: [80, 94], B: [72, 79], C: [64, 71], D: [55, 63] }[p.scoutGrade] || [p.ovr, p.ovr + 10];
        const W = 300, H = 150, L = 10, R = 10, a0 = Math.min(...pts.map(x => x.a)), a1 = Math.max(a0 + 2, 20);
        const min = Math.min(...pts.map(x => x.o)) - 6, max = Math.max(band[1], p.ovr + 2) + 3;
        const X = a => L + (a - a0) / (a1 - a0) * (W - L - R), Y = v => H - 18 - (v - min) / (max - min) * (H - 32);
        // Labels: eerste, laatste en hele leeftijden daartussen
        const label = (x, i) => i === 0 || i === pts.length - 1 || (Number.isInteger(x.a) && X(pts[pts.length - 1].a) - X(x.a) > 24);
        let axis = ''; for(let a = Math.ceil(a0); a <= a1; a++) axis += `<text x="${clamp(X(a), 12, W - 12).toFixed(1)}" y="${H - 4}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${a}</text>`;
        return `<svg viewBox="0 0 ${W} ${H}" class="prof-chart" role="img" aria-label="Groei van ${pts[0].o} naar ${p.ovr}">
            <rect x="0" y="${Y(band[1]).toFixed(1)}" width="${W}" height="${(Y(band[0]) - Y(band[1])).toFixed(1)}" fill="var(--accent)" opacity="0.14"/>
            <text x="${W - 4}" y="${(Y(band[1]) + 12).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--accent-text)">Verwacht plafond (${p.scoutGrade || '?'})</text>
            <polyline points="${pts.map(x => `${X(x.a).toFixed(1)},${Y(x.o).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--text-main)" stroke-width="2" stroke-linejoin="round"/>
            ${pts.map((x, i) => `<circle cx="${X(x.a).toFixed(1)}" cy="${Y(x.o).toFixed(1)}" r="${x.now ? 4 : 2.5}" fill="${x.now ? 'var(--accent)' : 'var(--text-main)'}"/>${label(x, i) ? `<text x="${clamp(X(x.a), 10, W - 10).toFixed(1)}" y="${(Y(x.o) - 8).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--text-main)">${x.o}</text>` : ''}`).join('')}
            ${axis}</svg>`;
    },

    showYouthProfile(p) {
        this._youthDefaults(p);
        const k = this.youthTeamOf(p), T = CONFIG.youth.teams[k], Y = CONFIG.youth, d = p.ovr - p.y.s;
        const row = (l, v) => `<div class="prof-row"><span>${l}</span><strong>${v}</strong></div>`;
        const canPro = p.age >= Y.minAgePro;
        const advice = p.ovr >= p.potential ? '🧱 Hij zit aan zijn plafond en groeit hier niet meer verder.'
            : p.age >= 19 ? '⏳ Zijn laatste jaar in de jeugd. Geef hem een contract, anders vertrekt hij na dit seizoen.'
            : this.youthFocusFit(p) < 0 ? `🎯 Training op ${FOCUS[p.focus].toLowerCase()} past niet bij zijn positie: hij groeit iets langzamer.`
            : !p.extra && 'AB'.includes(p.scoutGrade) ? '⭐ Een talent als dit haalt veel uit extra training.'
            : '📈 Hij speelt elke ronde mee en groeit daarvan. Een beter trainingscomplex versnelt dat.';
        const html = `<div class="prof">
            <div class="prof-card">${Cards.render(p, { size: 'md' })}</div>
            <div class="prof-info">
                <div class="prof-pot"><div class="muted" style="font-size:11px; text-transform:uppercase; letter-spacing:.5px">Oordeel van de scout</div><div><span class="ya-grade ya-${p.scoutGrade}">${p.scoutGrade || '?'}</span> <strong>${this.scoutGradeLabel(p.scoutGrade).split('— ')[1] || ''}</strong></div><div class="muted" style="font-size:13px">${this.youthGradeMeaning(p.scoutGrade)}</div></div>
            </div>
        </div>
        <div class="prof-chart-wrap"><div class="muted" style="font-size:12px; margin-bottom:4px">Rating per leeftijd</div>${this.youthChart(p)}</div>
        <div class="prof-advice">${advice}</div>
        <div style="margin-top:10px">
                ${row('Elftal', T.name)}${row('Leeftijd', p.age + ' jr')}${row('Positie', p.pos)}${row('In de academie', `sinds zijn ${p.joined}e`)}
                ${row('Dit seizoen', `${d > 0 ? '+' : ''}${d} rating`)}${row('Wedstrijden', `${p.y.a} · ${p.y.g} goal${p.y.g === 1 ? '' : 's'}`)}${row('Gemiddeld cijfer', p.y.a ? (p.y.r / p.y.a).toFixed(1).replace('.', ',') : '-')}
        </div>`;
        const buttons = [{ label: 'Laten gaan', class: 'danger', onClick: () => this.releaseYouth(p.id) }];
        if(canPro) buttons.push({ label: 'Profcontract', class: 'secondary', onClick: () => this.promoteYouth(p.id) });
        buttons.push({ label: 'OK', class: 'primary' });
        UI.modalQueue.push({ title: `${p.flag || ''} ${esc(p.name)}`, html, buttons });
        UI._processModalQueue();
    }
};
