// Europa Cup: de top 4 van de Eredivisie (en de KNVB-bekerwinnaar) plaatst zich voor
// het volgende seizoen. Groepsfase (4 clubs, uit en thuis), daarna kwartfinale,
// halve finale en finale (één wedstrijd, bij gelijkspel strafschoppen).
// Methodes worden in engine.js aan Engine toegevoegd: `this` = Engine.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';

const FOREIGN = [
    { flag: '🇵🇹', names: ['Sporting Lissabon', 'Atlético Porto', 'Vitória Braga'] },
    { flag: '🇪🇸', names: ['Real Sevilla', 'Atlético Valencia', 'Deportivo Bilbao'] },
    { flag: '🇮🇹', names: ['AC Napoli', 'Inter Torino', 'Sporting Genua'] },
    { flag: '🇩🇪', names: ['Borussia Hamburg', 'FC Köln 04', 'Eintracht Leipzig'] },
    { flag: '🇫🇷', names: ['Olympique Lyon', 'Racing Marseille', 'Stade Lille'] },
    { flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', names: ['Northern Rovers', 'Leeds Athletic', 'Bristol United'] },
    { flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', names: ['Glasgow Rangers FC', 'Edinburgh Celtic'] },
    { flag: '🇧🇪', names: ['Club Brugge KV', 'Sporting Antwerpen', 'RSC Gent'] },
    { flag: '🇹🇷', names: ['Istanbul Spor', 'Ankara Gücü'] },
    { flag: '🇬🇷', names: ['Olympiakos Athene', 'PAOK Saloniki'] },
    { flag: '🇭🇷', names: ['Dinamo Zagreb SK', 'Hajduk Split FC'] },
    { flag: '🇨🇿', names: ['Slavia Praag', 'Sparta Brno'] },
    { flag: '🇦🇹', names: ['Rapid Wenen', 'Red Star Salzburg'] },
    { flag: '🇩🇰', names: ['FC Kopenhagen', 'Brøndby Aarhus'] }
];

export const EuropeMethods = {
    europeConfig() {
        return CONFIG.europe;
    },

    // Groepsdagen staan vast; knock-outdagen schuiven mee met de lengte van het seizoen
    europeDays() {
        const len = this.getSeasonLength();
        return { group: [3, 7, 11, 14, 18, 22], ko: [len - 6, len - 3, len - 1] };
    },

    _div1Avg() {
        const t = Store.state.competitions[1] || [];
        return t.length ? t.reduce((s, x) => s + x.strength, 0) / t.length : 60;
    },

    _foreignClub(strength, used) {
        let pick = null;
        for(let i = 0; i < 40 && !pick; i++) {
            const c = UTILS.choice(FOREIGN);
            const n = UTILS.choice(c.names);
            if(!used.has(n)) pick = { flag: c.flag, name: n };
        }
        used.add(pick.name);
        return { id: 'eu_' + UTILS.rid(), name: pick.name, flag: pick.flag, strength: Math.round(strength), style: UTILS.choice(Object.keys(CONFIG.tactics)),
                 pts: 0, played: 0, won: 0, draw: 0, lost: 0, gf: 0, ga: 0 };
    },

    // Aan het einde van het seizoen: plaatsing onthouden (startEuropeSeason maakt de groep)
    qualifyForEurope(reason) {
        this._europeQualify = { reason, club: Store.state.club.name };
    },

    startEuropeSeason() {
        const q = this._europeQualify;
        this._europeQualify = null;
        if(!q || q.club !== Store.state.club.name) { Store.state.europe = null; return; }
        const avg = this._div1Avg();
        const used = new Set();
        const me = { id: Store.state.club.id, name: Store.state.club.name, flag: '🇳🇱', strength: this.calculatePlayerTeamStrength(),
                     pts: 0, played: 0, won: 0, draw: 0, lost: 0, gf: 0, ga: 0, isYou: true };
        const group = [me, this._foreignClub(avg + 10 + UTILS.rand(-1, 2), used), this._foreignClub(avg + 6 + UTILS.rand(-1, 2), used), this._foreignClub(avg + 2 + UTILS.rand(-1, 2), used)];
        // Dubbele round-robin: 6 speelrondes van 2 wedstrijden
        const [A, B, C, D] = group.map(t => t.id);
        const pairs = [[[A, B], [C, D]], [[C, A], [D, B]], [[A, D], [B, C]], [[B, A], [D, C]], [[A, C], [B, D]], [[D, A], [C, B]]];
        const days = this.europeDays();
        const fixtures = [];
        pairs.forEach((round, i) => round.forEach(([h, a]) => fixtures.push({ day: days.group[i], h, a, score: null })));
        Store.state.europe = { season: Store.state.game.season, club: Store.state.club.name, reason: q.reason, stage: 'group',
                               group, fixtures, ko: [], prize: 0, used: [...used] };
        Store.state.club.budget += CONFIG.europe.participation;
        Store.state.europe.prize += CONFIG.europe.participation;
        this.addNews(`🇪🇺 ${Store.state.club.name} speelt dit seizoen Europa Cup (${q.reason})! Startpremie ${UTILS.fmtMoney(CONFIG.europe.participation)}.`);
    },

    isInEurope() {
        const e = Store.state.europe;
        return !!(e && e.club === Store.state.club.name && e.season === Store.state.game.season);
    },

    // Volgende Europese wedstrijd (voor dashboard en de Europa-pagina)
    getNextEuropeMatch() {
        if(!this.isInEurope()) return null;
        const e = Store.state.europe, day = Store.state.game.day, myId = Store.state.club.id;
        if(e.stage === 'group') {
            const f = e.fixtures.find(x => !x.score && (x.h === myId || x.a === myId));
            if(!f) return null;
            const opp = e.group.find(t => t.id === (f.h === myId ? f.a : f.h));
            return { day: f.day, opp, isHome: f.h === myId, label: `Groep — speeldag ${e.fixtures.filter(x => x.h === myId || x.a === myId).indexOf(f) + 1}` };
        }
        if(e.stage === 'ko') {
            const k = e.ko.find(x => !x.score);
            return k ? { day: k.day, opp: k.opp, isHome: k.isHome, label: k.round } : null;
        }
        return null;
    },

    _transientSquad(t) {
        return this.aiSquadTemplate.map(pos => {
            const nat = t.flag === '🇳🇱' ? 'NL' : UTILS.choice(Object.keys(CONFIG.nations).filter(k => k !== 'NL'));
            const n = CONFIG.nations[nat];
            return { id: null, name: `${UTILS.choice(n.first)} ${UTILS.choice(n.last)}`, pos, ovr: Math.max(30, t.strength + UTILS.rand(-6, 6)) };
        });
    },

    _applyGroupResult(f, hg, ag) {
        const e = Store.state.europe;
        const h = e.group.find(t => t.id === f.h), a = e.group.find(t => t.id === f.a);
        f.score = [hg, ag];
        [[h, hg, ag], [a, ag, hg]].forEach(([t, gf, ga]) => {
            t.played++; t.gf += gf; t.ga += ga;
            if(gf > ga) { t.won++; t.pts += 3; } else if(gf === ga) { t.draw++; t.pts++; } else t.lost++;
        });
    },

    sortedGroup() {
        const e = Store.state.europe;
        return [...(e ? e.group : [])].sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
    },

    // Wordt elke speelronde aangeroepen (vóór de competitiewedstrijd)
    processEuropeDay() {
        if(!this.isInEurope()) return;
        const e = Store.state.europe, day = Store.state.game.day, myId = Store.state.club.id;
        const P = CONFIG.europe;
        if(e.stage === 'group') {
            const today = e.fixtures.filter(f => f.day === day && !f.score);
            if(!today.length) return;
            today.forEach(f => {
                const h = e.group.find(t => t.id === f.h), a = e.group.find(t => t.id === f.a);
                if(f.h !== myId && f.a !== myId) {
                    const r = this.playMatch({ ...h, squad: null }, { ...a, squad: null });
                    this._applyGroupResult(f, r.score[0], r.score[1]);
                }
            });
            const mine = today.find(f => f.h === myId || f.a === myId);
            if(mine) {
                const isHome = mine.h === myId;
                const opp = e.group.find(t => t.id === (isHome ? mine.a : mine.h));
                const res = this._playEuropeMatch(opp, isHome, `Europa Cup — Groepsfase`);
                this._applyGroupResult(mine, res.score[0], res.score[1]);
                const [my, th] = isHome ? res.score : [res.score[1], res.score[0]];
                const prize = my > th ? P.groupWin : my === th ? P.groupDraw : 0;
                if(prize) { Store.state.club.budget += prize; e.prize += prize; }
                const played = e.fixtures.filter(f => (f.h === myId || f.a === myId) && f.score).length;
                if(played === 6) this._finishGroup();
                else UI.toast(`🇪🇺 Europa Cup: ${my}-${th} tegen ${opp.name}${prize ? ` (+${UTILS.fmtMoney(prize)})` : ''}`);
            }
            return;
        }
        if(e.stage === 'ko') {
            const k = e.ko.find(x => x.day === day && !x.score);
            if(!k) return;
            const res = this._playEuropeMatch(k.opp, k.isHome, `Europa Cup — ${k.round}`);
            const [my, th] = k.isHome ? res.score : [res.score[1], res.score[0]];
            k.score = [my, th];
            let win = my > th, extra = '';
            if(my === th) {
                const so = this.penaltyShootout(this.calculatePlayerTeamStrength(), { ...k.opp, squad: this._transientSquad(k.opp) });
                k.shootout = [so.me, so.them]; win = so.win;
                extra = `<br>Strafschoppen: <strong>${so.me}-${so.them}</strong>${so.hero ? `<br>${so.hero}` : ''}`;
            }
            k.win = win;
            const idx = e.ko.indexOf(k);
            if(!win) {
                e.stage = 'out';
                if(k.round === 'Finale') { Store.state.club.budget += P.runnerUp; e.prize += P.runnerUp; }
                e.result = k.round === 'Finale' ? 'Finalist' : k.round;
                UI.alert(`🇪🇺 Europa Cup — ${k.round}`, `${my}-${th} tegen ${UTILS.escapeHtml(k.opp.name)}.${extra}<br><br>${k.round === 'Finale' ? `Verloren finale, maar als finalist ontvang je <strong>${UTILS.fmtMoney(P.runnerUp)}</strong>.` : 'Je bent uitgeschakeld. Wat een Europese avonturen!'}`);
                return;
            }
            const prize = P.koWins[idx];
            Store.state.club.budget += prize; e.prize += prize;
            if(k.round === 'Finale') {
                e.stage = 'won'; e.result = 'Winnaar';
                const cs = this.ensureCareer().stats;
                cs.europeTitles = (cs.europeTitles || 0) + 1;
                this.adjustReputation(12);
                this.boostSponsorSatisfaction(15);
                this.addNews(`🏆 ${Store.state.club.name} wint de Europa Cup!`);
                UI.alert('🏆🇪🇺 Europa Cup-winnaar!', `${my}-${th} tegen ${UTILS.escapeHtml(k.opp.name)}.${extra}<br><br>Je schrijft geschiedenis! Premie: <strong>${UTILS.fmtMoney(prize)}</strong> en +12 reputatie.`);
            } else {
                this.adjustReputation(2);
                this._drawNextKo(idx + 1);
                UI.alert(`🇪🇺 Europa Cup — ${k.round}`, `${my}-${th} tegen ${UTILS.escapeHtml(k.opp.name)}.${extra}<br><br>Door naar de <strong>${e.ko[idx + 1].round.toLowerCase()}</strong>! Premie: <strong>${UTILS.fmtMoney(prize)}</strong>`);
            }
        }
    },

    _playEuropeMatch(opp, isHome, competition) {
        const me = { id: Store.state.club.id, name: Store.state.club.name, strength: this.calculatePlayerTeamStrength() };
        const o = { ...opp, squad: this._transientSquad(opp) };
        const h = isHome ? me : o, a = isHome ? o : me;
        const res = this.playMatch(h, a);
        const [my, th] = isHome ? res.score : [res.score[1], res.score[0]];
        this.updateFormAndMorale(my, th, opp.strength, res.events, { cup: true, comp: 'Europa Cup', oppName: opp.name });
        const cs = this.ensureCareer().stats;
        if(my > th) cs.europeWins = (cs.europeWins || 0) + 1;
        const e = Store.state.europe;
        e.history = e.history || [];
        e.history.push({ opp: opp.name, flag: opp.flag, score: [my, th], isHome, comp: competition, day: Store.state.game.day });
        UI.showLiveMatch({ home: h.name, away: a.name, score: res.score, events: res.events, note: res.note, flow: res.flow, day: Store.state.game.day }, {
            competition, stadium: isHome ? this.getStadiumName() : `${opp.name} Stadion`, led: this.getLedNames(isHome),
            mySide: isHome ? 'home' : 'away', oppTactic: opp.style || 'neutral', crowd: 1, derby: false
        });
        return res;
    },

    _finishGroup() {
        const e = Store.state.europe, P = CONFIG.europe;
        const table = this.sortedGroup();
        const pos = table.findIndex(t => t.isYou) + 1;
        if(pos <= 2) {
            e.stage = 'ko';
            Store.state.club.budget += P.advance; e.prize += P.advance;
            this.adjustReputation(3);
            this._drawNextKo(0);
            UI.alert('🇪🇺 Groepsfase overleefd!', `Je eindigt als <strong>${pos}e</strong> in de groep en gaat door naar de kwartfinale.<br>Premie: <strong>${UTILS.fmtMoney(P.advance)}</strong> en +3 reputatie.`);
        } else {
            e.stage = 'out'; e.result = 'Groepsfase';
            UI.alert('🇪🇺 Einde Europees avontuur', `Je eindigt als <strong>${pos}e</strong> in de groep. Alleen de top 2 gaat door.<br>Totaal verdiend in Europa: <strong>${UTILS.fmtMoney(e.prize)}</strong>.`);
        }
    },

    _drawNextKo(idx) {
        const e = Store.state.europe;
        const rounds = ['Kwartfinale', 'Halve finale', 'Finale'];
        const days = this.europeDays().ko;
        const used = new Set([...(e.used || []), ...e.ko.map(k => k.opp.name)]);
        const opp = this._foreignClub(this._div1Avg() + [6, 9, 12][idx] + UTILS.rand(-2, 2), used);
        e.used = [...used];
        e.ko.push({ round: rounds[idx], day: Math.max(Store.state.game.day + 1, days[idx]), opp, isHome: idx === 2 ? Math.random() < 0.5 : Math.random() < 0.5, score: null });
    },

    // Voor de seizoenshistorie
    europeSeasonResult() {
        if(!this.isInEurope()) return null;
        const e = Store.state.europe;
        if(e.stage === 'won') return '🏆 Winnaar';
        if(e.result) return e.result;
        if(e.stage === 'group') return 'Groepsfase';
        return e.ko.length ? e.ko[e.ko.length - 1].round : 'Groepsfase';
    }
};
