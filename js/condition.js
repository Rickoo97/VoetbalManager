// Conditie: spelers worden moe van wedstrijden en herstellen elke week een deel.
// Alleen voor je eigen selectie; p.cond loopt van 0 tot 100 (ontbreekt = 100, ook in oude saves).
// Instellingen staan in CONFIG.condition. Methodes worden in engine.js aan Engine toegevoegd: `this` = Engine.
import { CONFIG } from './config.js';
import { Store } from './store.js';
import { UI } from './ui.js';

export const ConditionMethods = {
    condOf(p) { return Math.round(Math.max(0, Math.min(100, p.cond ?? 100))); },

    // 'ok' = fit, 'mid' = wordt moe (iets minder sterk), 'low' = moe (laat hem rusten)
    condLevel(p) {
        const c = this.condOf(p), C = CONFIG.condition;
        return c >= C.fit ? 'ok' : c >= C.tired ? 'mid' : 'low';
    },
    isTired(p) { return this.condLevel(p) === 'low'; },

    // Hoeveel ratingpunten een speler inlevert door vermoeidheid
    condPenalty(p) {
        const C = CONFIG.condition;
        return Math.round(Math.max(0, C.fit - this.condOf(p)) * C.penaltyPerPoint);
    },

    // Wat één wedstrijd kost: ouder = zwaarder, keepers lopen minder
    matchLoad(p) {
        const L = CONFIG.condition.load;
        const base = p.age <= 23 ? L.young : p.age <= 29 ? L.prime : p.age <= 32 ? L.older : L.veteran;
        return base * (p.pos === 'K' ? CONFIG.condition.keeperFactor : 1);
    },

    // Deel van de vermoeidheid dat per speelronde verdwijnt: beter met medische staf en fysiotherapeut
    recoveryRate(medicalLevel = Store.state.club.facilities.medical) {
        const R = CONFIG.condition.recovery;
        return R.base + R.perMedicalLevel * medicalLevel + R.physio * this.staffQ('physio');
    },

    // Na elke eigen wedstrijd (competitie, beker, Europa). Bij een wissel in de rust delen
    // de twee spelers de belasting.
    applyMatchLoad() {
        const sub = this._halftimeSub;
        this._halftimeSub = null;
        const tire = (p, share) => { p.cond = Math.max(0, this.condOf(p) - Math.round(this.matchLoad(p) * share)); };
        this.getLineupPlayers().forEach(p => tire(p, sub && sub.in === p.id ? 0.5 : 1));
        const off = sub && Store.state.team.find(p => p.id === sub.out);
        if(off) tire(off, 0.5);
    },

    recoverSquad() {
        const rate = this.recoveryRate();
        Store.state.team.forEach(p => {
            const c = this.condOf(p);
            p.cond = Math.min(100, Math.round(c + (100 - c) * rate));
        });
    },

    // Beker of Europa in deze speelronde? Dan speel je twee keer.
    midweekMatch() {
        const s = Store.state, day = s.game.day;
        if(s.cup && s.cup.inTournament && [5, 10, 15, 20].includes(day)) return { icon: '🏆', name: 'KNVB Beker' };
        const eu = this.getNextEuropeMatch();
        if(eu && eu.day === day) return { icon: '🇪🇺', name: 'Europa Cup' };
        return null;
    },

    lineupIds(l = Store.state.lineup) {
        return l ? [l.gk, ...(l.def || []), ...(l.mid || []), ...(l.att || [])].filter(Boolean) : [];
    },

    // Elftal waarin de basisspelers zoveel mogelijk rust krijgen (voor beker en Europa)
    pickRestLineup() { return this.autoPickLineup(null, this.lineupIds()); },

    // Sterkte van beide keuzes, zonder je opstelling te veranderen
    midweekStrengths() {
        this.validateLineup();
        const saved = JSON.stringify(Store.state.lineup);
        const strong = this.calculatePlayerTeamStrength(), first = new Set(this.lineupIds());
        this.pickRestLineup();
        const rest = this.calculatePlayerTeamStrength();
        const resting = first.size - this.lineupIds().filter(id => first.has(id)).length;
        Store.state.lineup = JSON.parse(saved);
        return { strong, rest, resting };
    },

    setMidweek(choice) {
        Store.state.club.midweek = choice === 'rest' ? 'rest' : 'strong';
        Store.save(); UI.render();
    },

    // Assistent stelt elke speelronde het beste elftal op (conditie, vorm en blessures tellen mee)
    setAutoLineup(on) {
        Store.state.club.autoLineup = !!on;
        if(on) this.autoPickLineup();
        Store.save(); UI.render();
        UI.toast(on ? 'Je assistent stelt voortaan op' : 'Je stelt weer zelf op');
    },
    // Zelf een speler verzet? Dan niet bij de volgende ronde alles terugdraaien.
    manualLineupChange() {
        if(!Store.state.club.autoLineup) return;
        Store.state.club.autoLineup = false;
        UI.toast('Automatisch opstellen staat uit: je koos zelf');
    },

    averageCondition() {
        const xi = this.getLineupPlayers();
        return xi.length ? Math.round(xi.reduce((s, p) => s + this.condOf(p), 0) / xi.length) : 100;
    },

    // Balkje + percentage, overal hetzelfde
    condHtml(p, opts = {}) {
        const c = this.condOf(p);
        return `<span class="cond cond-${this.condLevel(p)}" title="Conditie ${c}%"><span class="cond-bar"><i style="width:${c}%"></i></span>${opts.noText ? '' : `<b>${c}%</b>`}</span>`;
    }
};
