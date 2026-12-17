// Staf: assistent-trainer, keeperstrainer, fysiotherapeut, hoofd jeugdopleiding en hoofdscout.
// Elk stafslid heeft een kwaliteit (1-5 sterren), een salaris en een contract. Kandidaten
// verversen elk seizoen; betere staf wil pas komen als je club en reputatie groeien.
// Methodes worden in engine.js aan Engine toegevoegd: `this` = Engine.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';

export const STAFF_ROLES = {
    assistant: { icon: '🧠', name: 'Assistent-trainer', effect: q => `+${(q * 2).toFixed(1)} teamsterkte in wedstrijden · ${Math.round(q * 15)}% meer trainingsgroei · advies in de rust` },
    gk:        { icon: '🧤', name: 'Keeperstrainer',    effect: q => `keepers groeien sneller in training · keeper +${Math.round(q * 4)} bij strafschoppen` },
    physio:    { icon: '🩺', name: 'Fysiotherapeut',     effect: q => `${Math.round(q * 40)}% minder blessures · ${q >= 0.5 ? 'blessures 1 week korter · ' : ''}spelers herstellen sneller (+${Math.round(q * CONFIG.condition.recovery.physio * 100)}%)` },
    youth:     { icon: '🎓', name: 'Hoofd jeugdopleiding', effect: q => `betere lichtingen · jeugd groeit +${(q * CONFIG.youth.growth.staff).toFixed(1).replace('.', ',')} per seizoen · scoutreizen ${Math.round(q * 40)}% goedkoper${q >= 0.6 ? ' en één extra' : ''}` },
    scout:     { icon: '🔭', name: 'Hoofdscout',         effect: q => `schattingen ${Math.round(q * 50)}% nauwkeuriger · losse rapporten ${Math.round(q * 50)}% goedkoper` }
};

const FIRST = ['Henk', 'Ronald', 'Frank', 'Erik', 'Peter', 'Marco', 'John', 'Dick', 'Louis', 'Ruud', 'Arne', 'Jaap', 'Danny', 'Wim', 'Kees', 'Sandra', 'Vera', 'Mieke', 'Johan', 'Gert'];
const LAST = ['de Boer', 'Koeman', 'Stam', 'Bosz', 'Advocaat', 'Schreuder', 'Slot', 'van Bronckhorst', 'ten Hag', 'Jol', 'Rutten', 'Hiddink', 'Beenhakker', 'Wouters', 'Cocu', 'Steijn', 'Fraser', 'Bergkamp', 'Kluivert', 'Huntelaar'];

export const StaffMethods = {
    ensureStaff() {
        const s = Store.state;
        if(!s.staff || typeof s.staff !== 'object') s.staff = {};
        if(!s.staffMarket || typeof s.staffMarket !== 'object' || s.staffMarket.season !== s.game.season) this.refreshStaffMarket();
        return s.staff;
    },

    // 0..1 — hoe goed is dit stafslid (0 = vacature)
    staffQ(role) {
        const m = (Store.state.staff || {})[role];
        return m ? Math.max(0, Math.min(1, (m.stars - 1) / 4 * 0.85 + 0.15)) : 0;
    },

    staffWage(stars) {
        const div = Store.state.club.division || 5;
        return Math.round([0, 500, 1000, 1900, 3200, 5200][stars] * (1 + (5 - div) * 0.3) / 50) * 50;
    },

    maxStaffStars() {
        const rep = Store.state.manager ? Store.state.manager.reputation : 50;
        const div = Store.state.club.division || 5;
        return Math.max(2, Math.min(5, 1 + Math.floor((5 - div) / 1.5) + Math.floor(rep / 35)));
    },

    _staffCandidate(role, stars) {
        const name = `${UTILS.choice(FIRST)} ${UTILS.choice(LAST)}`;
        return { id: UTILS.rid(), role, name, stars, wage: this.staffWage(stars), years: UTILS.rand(1, 3), age: UTILS.rand(34, 64) };
    },

    refreshStaffMarket() {
        const max = this.maxStaffStars();
        const market = { season: Store.state.game.season };
        Object.keys(STAFF_ROLES).forEach(role => {
            const set = new Set();
            const list = [];
            [max, Math.max(1, max - 1), UTILS.rand(1, Math.max(1, max - 1))].forEach(st => { if(!set.has(st)) { set.add(st); list.push(this._staffCandidate(role, st)); } });
            market[role] = list.sort((a, b) => b.stars - a.stars);
        });
        Store.state.staffMarket = market;
    },

    hireStaff(role, id) {
        this.ensureStaff();
        const c = (Store.state.staffMarket[role] || []).find(x => x.id === id);
        if(!c) return;
        const fee = c.wage * 4;
        const current = Store.state.staff[role];
        const severance = current ? current.wage * Math.min(8, current.years * 4) : 0;
        if(Store.state.club.budget < fee + severance) return UI.toast(`Te weinig budget: tekengeld ${UTILS.fmtMoney(fee)}${severance ? ` + afkoop ${UTILS.fmtMoney(severance)}` : ''}`);
        UI.confirm(`${STAFF_ROLES[role].icon} ${c.name} aannemen?`,
            `${'★'.repeat(c.stars)}${'☆'.repeat(5 - c.stars)} ${STAFF_ROLES[role].name}<br><br>
             Effect: ${STAFF_ROLES[role].effect(Math.max(0, Math.min(1, (c.stars - 1) / 4 * 0.85 + 0.15)))}<br><br>
             Salaris: <strong>${UTILS.fmtMoney(c.wage)}/wk</strong> · contract ${c.years} seizoen${c.years > 1 ? 'en' : ''}<br>
             Tekengeld: <strong>${UTILS.fmtMoney(fee)}</strong>${current ? `<br>Afkoop ${UTILS.escapeHtml(current.name)}: <strong>${UTILS.fmtMoney(severance)}</strong>` : ''}`,
            () => {
                Store.state.club.budget -= fee + severance;
                Store.state.staff[role] = { ...c };
                Store.state.staffMarket[role] = Store.state.staffMarket[role].filter(x => x.id !== id);
                this.addNews(`👔 ${Store.state.club.name} stelt ${c.name} aan als ${STAFF_ROLES[role].name.toLowerCase()}.`);
                Store.save(); UI.render();
                UI.toast(`✅ ${c.name} is aangenomen`);
            }, { yesLabel: 'Aannemen' });
    },

    fireStaff(role) {
        const m = (Store.state.staff || {})[role];
        if(!m) return;
        const severance = m.wage * Math.min(8, m.years * 4);
        UI.confirm(`Ontslaan?`, `${UTILS.escapeHtml(m.name)} (${STAFF_ROLES[role].name}) ontslaan kost <strong>${UTILS.fmtMoney(severance)}</strong> afkoopsom.`, () => {
            if(Store.state.club.budget < severance) return UI.toast('Te weinig budget voor de afkoopsom');
            Store.state.club.budget -= severance;
            delete Store.state.staff[role];
            Store.save(); UI.render();
            UI.toast(`${m.name} is vertrokken`);
        }, { yesLabel: 'Ontslaan', danger: true });
    },

    // Wekelijkse salarissen (in de financiële afrekening)
    processStaffWeek(report) {
        const staff = this.ensureStaff();
        const total = Object.values(staff).reduce((s, m) => s + (m ? m.wage : 0), 0);
        if(total > 0) {
            report.expenses += total;
            report.breakdown.push({ txt: `Staf (${Object.values(staff).filter(Boolean).length})`, amt: -total });
        }
    },

    // Seizoenseinde: contracten aflopen, nieuwe kandidaten
    processStaffSeason() {
        const staff = this.ensureStaff();
        const gone = [];
        Object.entries(staff).forEach(([role, m]) => {
            if(!m) return;
            m.years--;
            if(m.years <= 0) {
                // Tevreden stafleden (club doet het goed) verlengen automatisch één jaar
                if(Math.random() < 0.6) { m.years = 1; m.wage = Math.round(m.wage * 1.08 / 50) * 50; }
                else { gone.push(`${m.name} (${STAFF_ROLES[role].name})`); delete staff[role]; }
            }
        });
        this.refreshStaffMarket();
        return gone;
    },

    // Rustadvies van de assistent (alleen met een assistent-trainer)
    assistantAdvice(info) {
        const q = this.staffQ('assistant');
        if(!q || !info) return '';
        const myTac = info.tactic, opp = info.oppStyle;
        const best = Object.keys(CONFIG.tactics).find(k => opp && this.getTacticBonus(k, opp) > 0);
        const right = Math.random() < 0.55 + q * 0.45; // betere assistent = vaker goed advies
        const pick = right ? best : UTILS.choice(Object.keys(CONFIG.tactics));
        const diff = (info.my ?? 0) - (info.their ?? 0);
        let talk = diff < 0 ? 'Moedig ze aan, we kunnen dit nog draaien.' : diff > 0 ? 'Houd ze rustig, niet te gretig worden.' : 'Een duwtje in de rug kan helpen.';
        // Iemand stuk en een frisse bankspeler op die positie? Dan is dat het belangrijkste advies
        const tired = [...(info.lineup || [])].filter(p => p.pos !== 'K' && p.cond < CONFIG.condition.tired - 10).sort((a, b) => a.cond - b.cond)[0];
        const fresh = tired && (info.bench || []).filter(p => this.getPosGroup(p.pos) === this.getPosGroup(tired.pos) && p.cond >= CONFIG.condition.fit && p.ovr >= tired.ovr - 8).sort((a, b) => b.ovr - a.ovr)[0];
        if(fresh) talk += ` ${UTILS.escapeHtml(tired.name)} is moe (${tired.cond}%): breng ${UTILS.escapeHtml(fresh.name)} erin.`;
        const m = Store.state.staff.assistant;
        if(!pick) return `🧠 ${UTILS.escapeHtml(m.name)}: "${talk}"`;
        return `🧠 ${UTILS.escapeHtml(m.name)}: "${pick === myTac ? 'Blijf bij deze tactiek.' : `Schakel over op ${CONFIG.tactics[pick].name}.`} ${talk}"`;
    }
};
