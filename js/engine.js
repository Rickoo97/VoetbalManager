import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';
import { CareerMethods } from './career.js';
import { ConditionMethods } from './condition.js';
import { SponsorMethods } from './sponsorship.js';
import { Cards } from './cards.js';
import { ScoutingMethods } from './scouting.js';
import { EuropeMethods } from './europe.js';
import { ClubHistoryMethods } from './clubhistory.js';
import { StaffMethods } from './staff.js';
import { MarketMethods } from './market.js'; 

export const Engine = {
    generateSquad(n) { 
        let s=[]; 
        // Volg het sjabloon: 2 keepers + een dekkende veldbezetting
        for(let i=0;i<n;i++) {
            const pos = CONFIG.squadTemplate[i] || null;
            s.push(this.createPlayer(pos));
        }
        
        // NERF: Verzwak dit team omdat het een startende club in Div 5 is
        s.forEach(p => {
            // Trek willekeurig 5 tot 12 punten van alle stats af
            const penalty = 5 + Math.floor(Math.random() * 8);
            this.applyStatPenalty(p, penalty);
            // Geen uitschieters: een Div 5-club heeft geen spelers van 65+ (die
            // zouden met de nieuwe salarissen ook het budget opslokken)
            const cap = 52 + Math.floor(Math.random() * 7); // 52-58
            if(p.ovr > cap) this.applyStatPenalty(p, p.ovr - cap);
        });

        return s.sort((a,b)=>b.ovr-a.ovr); 
    },
    generateMarket(n) { let s=[]; for(let i=0;i<n;i++) s.push(this.createPlayer()); return s.sort((a,b)=>b.ovr-a.ovr); },

    // Verlaag alle stats consistent en herbereken OVR + waarde
    applyStatPenalty(p, penalty) {
        p.att = Math.max(10, p.att - penalty);
        p.def = Math.max(10, p.def - penalty);
        p.spd = Math.max(10, p.spd - penalty);
        this.recalcPlayer(p);
    },

    // Herbereken OVR, waarde en salaris op basis van de sub-stats
    recalcPlayer(p) {
        p.ovr = Math.round((p.att + p.def + p.spd) / 3);
        p.value = Math.round(p.ovr * p.ovr * 25);
        p.wage = this.calcWage(p);
    },

    // Salaris: groeit sterk met de rating (ovr^3.2), zodat lonen de grootste kostenpost zijn.
    // Richtwaarden: ovr 50 ≈ €1.950/wk, ovr 65 ≈ €4.500/wk, ovr 80 ≈ €8.800/wk, ovr 90 ≈ €12.800/wk.
    // Een startende Div 5-selectie kost ongeveer evenveel als beide sponsors + tickets opbrengen.
    calcWage(p) {
        const base = Math.pow(Math.max(1, p.ovr), CONFIG.economy.wageExponent) / CONFIG.economy.wageDivisor;
        return Math.round(base * (1 + (p.wageBonus || 0))); // wageBonus: opslag uit contractverlenging/eisen
    },

    isYouthTeam(name) {
        return name.toLowerCase().startsWith("jong ");
    },

    isTransferWindowOpen() {
        const d = Store.state.game.day;
        return (d >= 1 && d <= 6) || (d >= 17 && d <= 22);
    },

    // Wanneer gaat de volgende window open? (voor vooraf afgesproken deals)
    nextWindowLabel() {
        const d = Store.state.game.day;
        if(d < 17) return "de winterstop (speeldag 17)";
        return "de zomerstop (start van het volgende seizoen)";
    },

    // Voer vooraf overeengekomen transfers uit zodra de transferwindow opengaat.
    // Wordt elke speelronde aangeroepen; doet niets als de window dicht is.
    processPendingDeals() {
        if(!this.isTransferWindowOpen()) return;
        if(!Store.state.pendingSignings) Store.state.pendingSignings = [];
        if(!Store.state.pendingSales) Store.state.pendingSales = [];

        // Aankopen komen binnen
        const signings = Store.state.pendingSignings;
        if(signings.length > 0) {
            let lines = [];
            signings.forEach(s => {
                if(Store.state.team.length < 30) {
                    Store.state.team.push(s.player);
                    lines.push(`✅ ${s.player.name} (van ${s.from})`);
                } else {
                    // Selectie vol: transfersom terugstorten
                    Store.state.club.budget += s.fee;
                    lines.push(`↩️ ${s.player.name} — selectie was vol, transfersom teruggestort`);
                }
            });
            const arrived = signings.filter(s => Store.state.team.includes(s.player)).map(s => s.player);
            Store.state.pendingSignings = [];
            this.validateLineup();
            const cardsHtml = arrived.length ? `<div class="pc-grid pc-grid-sm" style="margin-top:12px">${arrived.map(pl => Cards.render(pl, { size: 'sm' })).join('')}</div>` : '';
            UI.alert("📥 Transferwindow open — aanwinsten gearriveerd!", lines.join("<br>") + cardsHtml);
        }

        // Verkochte spelers vertrekken (het geld komt nu pas binnen)
        const sales = Store.state.pendingSales;
        if(sales.length > 0) {
            let lines = [];
            sales.forEach(s => {
                const idx = Store.state.team.findIndex(p => p.id === s.playerId);
                if(idx > -1) {
                    Store.state.club.budget += s.amount;
                    const sold = Store.state.team.splice(idx, 1)[0];
                    this._moveSoldPlayer(sold, s.club);
                    lines.push(`💰 ${s.playerName} → ${s.club} (${UTILS.fmtMoney(s.amount)})`);
                }
                if(Store.state.training && Store.state.training.selected) {
                    Store.state.training.selected = Store.state.training.selected.filter(id => id !== s.playerId);
                }
            });
            Store.state.pendingSales = [];
            this.validateLineup();
            if(lines.length > 0) UI.alert("📤 Transferwindow open — spelers vertrokken", lines.join("<br>"));
        }
    },
    
createPlayer(posOverride, ageOverride) { 
        const pos = posOverride || UTILS.choice(CONFIG.positions); 
        const age = ageOverride || UTILS.rand(16,35);
        
        // --- STAP 1: KIES NATIONALITEIT ---
        // 60% kans op Nederland (NL), 40% kans op willekeurig ander land
        const allNations = Object.keys(CONFIG.nations); // ["NL", "BE", "DE", ...]
        let code = "NL";

        if(Math.random() > 0.60) {
            // Kies een random land dat NIET NL is
            const foreign = allNations.filter(k => k !== "NL");
            code = UTILS.choice(foreign);
        }

        // Haal de data op uit config (vlag en namenlijsten)
        const nationData = CONFIG.nations[code];
        
        // --- STAP 2: KIES NAAM ---
        const firstName = UTILS.choice(nationData.first);
        const lastName = UTILS.choice(nationData.last);
        const fullName = `${firstName} ${lastName}`;
        
        // --- STAP 3: GENERATE STATS ---
        let base = 40;
        if(age > 22) base = 55;
        if(age > 28) base = 60;
        
        let att, def, spd;
        const rand = (min, max) => base + UTILS.rand(min, max);

        if(pos === "K") {
            // Keeper: 'def' staat voor keeperskwaliteit
            def = rand(15, 30); spd = rand(-5, 10); att = rand(-25, -10);
        } else if(["SP", "LB", "RB"].includes(pos)) {
            // Aanvallers (spits + buitenspelers)
            att = rand(10, 30); spd = rand(5, 25); def = rand(-10, 10);
        } else if(["CV", "VL", "VR"].includes(pos)) {
            // Verdedigers (centraal + backs)
            def = rand(10, 30); spd = rand(-5, 15); att = rand(-10, 10);
        } else if(["DM", "VVM"].includes(pos)) {
            // Verdedigende middenvelders
            def = rand(5, 25); spd = rand(0, 15); att = rand(-5, 10);
        } else {
            att = rand(0, 20); def = rand(0, 20); spd = rand(0, 20);
        }

        const clamp = (n) => Math.max(10, Math.min(99, Math.floor(n)));
        att = clamp(att); def = clamp(def); spd = clamp(spd);

        const ovr = Math.round((att + def + spd) / 3);
        const val = Math.round(ovr*ovr*25 + UTILS.rand(0,10000));
        const contractYears = UTILS.rand(1, 4);

        // --- STAP 4: RETURN OBJECT MET VLAG ---
        const p = { 
            id: UTILS.rid(), 
            name: fullName,     // De gekozen naam
            nat: code,          // De landcode (bijv "NL")
            flag: nationData.flag, // De emoji vlag (bijv "🇳🇱")
            age, pos, ovr, att, def, spd, value: val, wage: 0, contractYears,
            injuredWeeks: 0, suspended: 0
        }; 
        p.wage = this.calcWage(p);
        this.assignPotential(p);
        return p;
    },

    // --- SPELERONTWIKKELING (potentieel, groei, veroudering, pensioen) ---

    // Verborgen potentieel: jonge spelers hebben veel groeiruimte, ouderen nauwelijks
    assignPotential(p) {
        if(p.age <= 21) p.potential = Math.min(94, p.ovr + UTILS.rand(8, 25));
        else if(p.age <= 25) p.potential = Math.min(92, p.ovr + UTILS.rand(3, 12));
        else if(p.age <= 29) p.potential = Math.min(90, p.ovr + UTILS.rand(0, 5));
        else p.potential = p.ovr;
    },

    // Gedeelde groei/verval-curve: geeft alleen de OVR-delta voor dit seizoen
    // terug (groei richting potentieel bij jonge spelers, verval na de dertig).
    // Wordt door twee varianten gebruikt omdat volledige spelers (att/def/spd)
    // en lichte AI-selecties (alleen ovr) verschillend moeten worden bijgewerkt.
    growthDelta(p) {
        if(p.potential === undefined) this.assignPotential(p);

        let delta = 0;
        if(p.age <= 21) delta = UTILS.rand(1, 3);
        else if(p.age <= 25) delta = UTILS.rand(0, 2);
        else if(p.age <= 29) delta = UTILS.rand(-1, 1);
        else if(p.age <= 32) delta = -UTILS.rand(1, 2);
        else delta = -UTILS.rand(2, 4);

        // Groei stopt bij het potentieel; verval mag altijd doorzetten
        if(delta > 0) {
            const room = p.potential - p.ovr;
            delta = Math.min(delta, Math.max(0, room));
        }
        return delta;
    },

    // Seizoensontwikkeling voor VOLLEDIGE spelers (met att/def/spd) —
    // gebruikt voor jouw eigen selectie. Geeft de OVR-verandering terug.
    developPlayer(p) {
        const delta = this.growthDelta(p);
        if(delta !== 0) {
            const clamp = (n) => Math.max(10, Math.min(99, n));
            p.att = clamp(p.att + delta);
            p.def = clamp(p.def + delta);
            p.spd = clamp(p.spd + delta);
            this.recalcPlayer(p);
        }
        return delta;
    },

    // Eigen selectie aan het seizoenseinde: groei/verval + speeltijd + verschuivend potentieel
    developOwnPlayer(p, seasonLen) {
        if(!Array.isArray(p.ovrHistory) || !p.ovrHistory.length) p.ovrHistory = [{ s: Store.state.game.season - 1, o: p.ovr }];
        const base = this.growthDelta(p);
        const x = this.seasonDevelopmentExtras(p, base, seasonLen);
        let delta = x.delta;
        if(delta > 0) delta = Math.min(delta, Math.max(0, p.potential - p.ovr));
        if(delta !== 0) {
            const clamp = (n) => Math.max(10, Math.min(99, n));
            p.att = clamp(p.att + delta); p.def = clamp(p.def + delta); p.spd = clamp(p.spd + delta);
            this.recalcPlayer(p);
        }
        p.seasonApps = 0;
        this.recordOvrHistory(p);
        return { delta, note: x.note, apps: x.apps };
    },

    // Seizoensontwikkeling voor LICHTE AI-selecties (alleen ovr, geen
    // att/def/spd) — gebruikt in developAISquads(). Past ovr direct aan.
    developLightPlayer(p) {
        const delta = this.growthDelta(p);
        if(delta !== 0) {
            p.ovr = Math.max(20, Math.min(94, p.ovr + delta));
            p.value = Math.round(p.ovr * p.ovr * 25);
        }
        return delta;
    },

    // Kans dat een oudere speler aan het einde van het seizoen stopt
    retirementChance(age) {
        if(age < 34) return 0;
        if(age === 34) return 0.15;
        if(age === 35) return 0.35;
        if(age === 36) return 0.6;
        return 0.85;
    },

    // --- OPSTELLING & FORMATIE ---

    getFormation() {
        return CONFIG.tactics[Store.state.club.tactic].formation;
    },

    getPosGroup(pos) {
        for(const g in CONFIG.positionGroups) {
            if(CONFIG.positionGroups[g].includes(pos)) return g;
        }
        return "MID";
    },

    // Stelt een "Team van het Seizoen" samen voor een divisie: de best
    // beoordeelde spelers per linie uit alle clubs (inclusief die van jou).
    // Gebruikt in de seizoensafsluiting.
    buildTeamOfTheSeason(division) {
        const teams = Store.state.competitions[division] || [];
        let pool = [];
        teams.forEach(t => {
            const isMine = t.id === Store.state.club.id;
            const roster = isMine ? Store.state.team : (t.squad || []);
            (roster || []).forEach(p => {
                pool.push({ name: p.name, club: t.name, pos: p.pos, ovr: p.ovr, mine: isMine });
            });
        });
        if(pool.length === 0) return "";

        const byGroup = { GK: [], DEF: [], MID: [], ATT: [] };
        pool.forEach(p => byGroup[this.getPosGroup(p.pos)].push(p));
        Object.values(byGroup).forEach(arr => arr.sort((a,b) => b.ovr - a.ovr));

        const picks = [
            ...byGroup.GK.slice(0, 1),
            ...byGroup.DEF.slice(0, 4),
            ...byGroup.MID.slice(0, 4),
            ...byGroup.ATT.slice(0, 2),
        ];
        if(picks.length === 0) return "";

        const lines = picks.map(p => `${p.mine ? '⭐ ' : ''}${p.name} (${p.club}, ${p.pos})`);
        return `<br><br>🏅 <strong>Team van het Seizoen (Divisie ${division}):</strong><br>- ${lines.join("<br>- ")}`;
    },

    isAvailable(p) {
        return (p.injuredWeeks || 0) <= 0 && (p.suspended || 0) <= 0;
    },

    // Hoe goed past een speler (positie `pos`) op een plek met positie `role`? (0.5 - 1.0)
    // Zelfde positie = 1. Verwante posities kosten een beetje (CV op VL), een andere linie
    // meer (CM in de spits), verdediger in de aanval nog meer, en keeper <-> veld is een ramp.
    roleFit(pos, role) {
        if(!role || pos === role) return 1;
        const key = [pos, role].sort().join('|');
        const pairs = {
            'CV|VL': 0.92, 'CV|VR': 0.92, 'VL|VR': 0.9,
            'DM|VVM': 0.97, 'CM|VVM': 0.95, 'CM|DM': 0.93, 'CAM|CM': 0.93, 'CAM|VVM': 0.9, 'CAM|DM': 0.85,
            'LB|RB': 0.93, 'LB|SP': 0.9, 'RB|SP': 0.9,
            'CV|DM': 0.88, 'CV|VVM': 0.86, 'DM|VL': 0.84, 'DM|VR': 0.84,
            'CAM|SP': 0.88, 'CAM|LB': 0.87, 'CAM|RB': 0.87, 'CM|SP': 0.84,
            'LB|VL': 0.82, 'RB|VR': 0.82
        };
        if(pairs[key]) return pairs[key];
        const gp = this.getPosGroup(pos), gr = this.getPosGroup(role);
        if(gp === 'GK' || gr === 'GK') return 0.5;
        if(gp === gr) return 0.9;
        const order = { DEF: 0, MID: 1, ATT: 2 };
        return Math.abs(order[gp] - order[gr]) >= 2 ? 0.7 : 0.82;
    },

    // Effectieve rating van een speler op een plek in de opstelling.
    // Met `role` (bijv. "VL") telt de precieze positie; zonder alleen de linie.
    effectiveOvr(p, slotGroup, role = null) {
        const base = p.ovr + (p.form || 0) - this.condPenalty(p); // vorm: -3 t/m +3, min vermoeidheid
        if(role) return Math.round(base * this.roleFit(p.pos, role));
        const pGroup = this.getPosGroup(p.pos);
        if(pGroup === slotGroup) return base;
        if(slotGroup === "GK" || pGroup === "GK") return Math.round(base * 0.5);
        const order = { DEF: 0, MID: 1, ATT: 2 };
        const dist = Math.abs(order[pGroup] - order[slotGroup]);
        return Math.round(base * (dist >= 2 ? 0.7 : 0.85));
    },

    // Posities per plek voor de huidige formatie
    getFormationRoles() {
        const t = CONFIG.tactics[Store.state.club.tactic] || CONFIG.tactics.neutral;
        const f = t.formation;
        const r = t.roles || {};
        const fill = (arr, n, def) => Array.from({ length: n }, (_, i) => (arr && arr[i]) || def);
        return { gk: ['K'], def: fill(r.def, f.def, 'CV'), mid: fill(r.mid, f.mid, 'CM'), att: fill(r.att, f.att, 'SP') };
    },

    // --- VORM & MORAAL ---
    // Moraal (0-100, neutraal 60) geeft -4 t/m +4 op de teamsterkte.
    getMoraleBonus() {
        const m = Store.state.club.morale !== undefined ? Store.state.club.morale : 60;
        return Math.max(-4, Math.min(4, Math.round((m - 60) / 10)));
    },

    getMoraleLabel(m) {
        if(m >= 85) return "🔥 Euforisch";
        if(m >= 70) return "😃 Goed";
        if(m >= 50) return "🙂 Normaal";
        if(m >= 35) return "😕 Matig";
        return "😞 Slecht";
    },

    // Na elke eigen wedstrijd (competitie of beker): moraal en spelersvorm bijwerken
    updateFormAndMorale(myGoals, theirGoals, oppStrength, events, opts = {}) {
        this.recordCareerMatch(myGoals, theirGoals, opts);
        this.recordClubMatch(myGoals, theirGoals, events, opts);
        const club = Store.state.club;
        if(club.morale === undefined) club.morale = 60;
        const myStr = this.calculatePlayerTeamStrength();
        const underdog = (oppStrength || myStr) - myStr; // >0: tegenstander was sterker

        let delta = 0;
        if(myGoals > theirGoals) delta = 7 + Math.max(0, Math.min(6, Math.round(underdog / 2)));
        else if(myGoals < theirGoals) delta = -7 + Math.max(0, Math.min(4, Math.round(underdog / 2)));
        else delta = underdog > 3 ? 3 : 0;
        if(opts.derby) delta = Math.round(delta * 1.8); // derby's tellen dubbel voor de sfeer
        // Langzaam terug naar neutraal, zodat één wedstrijd niet alles bepaalt
        club.morale = Math.max(0, Math.min(100, Math.round(club.morale + delta + (60 - club.morale) * 0.1)));

        // Spelersvorm voor de opgestelde 11
        const scorers = {};
        (events || []).forEach(e => { if(e.type === 'goal' && e.scorerId) scorers[e.scorerId] = (scorers[e.scorerId] || 0) + 1; });
        const won = myGoals > theirGoals, lost = myGoals < theirGoals;
        this.getLineupPlayers().forEach(p => {
            let f = p.form || 0;
            if(f !== 0 && Math.random() < 0.3) f -= Math.sign(f);   // vorm zakt vanzelf weg
            if(won && Math.random() < 0.5) f++;
            if(lost && Math.random() < 0.5) f--;
            if(scorers[p.id]) f += 1;
            if(p.pos === 'K' && theirGoals === 0) f += 1;            // de nul gehouden
            p.form = Math.max(-3, Math.min(3, f));
        });
        // Bankzitters raken langzaam uit vorm (terug naar 0)
        const lineupIds = new Set(this.getLineupPlayers().map(p => p.id));
        Store.state.team.forEach(p => {
            if(!lineupIds.has(p.id) && p.form) p.form -= Math.sign(p.form);
        });
        this.applyMatchLoad(); // wedstrijden kosten conditie
    },

    // Kies automatisch de beste 11 voor de huidige formatie, per positie.
    // keepIds: spelers die liever in de ploeg blijven (bijv. bij een formatiewissel).
    // spareIds: spelers die liever rust krijgen (bijv. je basis in een bekerweek).
    autoPickLineup(keepIds = null, spareIds = null) {
        const roles = this.getFormationRoles();
        const slots = [{ key: 'gk', index: 0, role: 'K' }];
        ['def', 'mid', 'att'].forEach(k => roles[k].forEach((role, i) => slots.push({ key: k, index: i, role })));
        const pool = Store.state.team.filter(p => this.isAvailable(p));
        const keep = new Set(keepIds || []), spare = new Set(spareIds || []);
        // Eigen positie krijgt duidelijk voorrang: een verwante positie kost 3 extra punten,
        // een andere linie 7. Alleen een duidelijk betere speler wint het van een 'echte' VL/VR/SP.
        const penalty = (pos, role) => pos === role ? 0 : this.getPosGroup(pos) === this.getPosGroup(role) ? 3 : 7;
        const score = (p, slot) => this.effectiveOvr(p, this.getPosGroup(slot.role), slot.role) - penalty(p.pos, slot.role) + (keep.has(p.id) ? 4 : 0) - (spare.has(p.id) ? 20 : 0);

        // 1. Gretig: steeds het beste (speler, plek)-paar
        const assign = new Array(slots.length).fill(null);
        const used = new Set();
        const pairs = [];
        slots.forEach((sl, si) => pool.forEach(p => pairs.push({ si, p, v: score(p, sl) })));
        pairs.sort((a, b) => b.v - a.v);
        for(const pr of pairs) {
            if(assign[pr.si] || used.has(pr.p.id)) continue;
            assign[pr.si] = pr.p; used.add(pr.p.id);
        }
        // 2. Verbeteren: twee plekken ruilen of een bankspeler erin, zolang het beter wordt
        const val = (p, si) => p ? score(p, slots[si]) : 0;
        for(let iter = 0, improved = true; improved && iter < 50; iter++) {
            improved = false;
            for(let i = 0; i < slots.length; i++) {
                for(let j = i + 1; j < slots.length; j++) {
                    const a = assign[i], b = assign[j];
                    if(val(b, i) + val(a, j) > val(a, i) + val(b, j)) { assign[i] = b; assign[j] = a; improved = true; }
                }
                for(const p of pool) {
                    if(used.has(p.id)) continue;
                    if(val(p, i) > val(assign[i], i)) {
                        if(assign[i]) used.delete(assign[i].id);
                        assign[i] = p; used.add(p.id); improved = true;
                    }
                }
            }
        }
        const lineup = { gk: null, def: [], mid: [], att: [] };
        slots.forEach((sl, si) => {
            const id = assign[si] ? assign[si].id : null;
            if(sl.key === 'gk') lineup.gk = id; else lineup[sl.key][sl.index] = id;
        });
        ['def', 'mid', 'att'].forEach(k => { lineup[k] = lineup[k].map(x => x || null); });
        Store.state.lineup = lineup;
        return lineup;
    },

    // Repareer de opstelling: verwijder verkochte/geblesseerde/geschorste spelers,
    // pas de linies aan de formatie aan en vul gaten met de best passende speler per positie
    validateLineup() {
        if(!Store.state.lineup) return this.autoPickLineup();
        const l = Store.state.lineup;
        const roles = this.getFormationRoles();
        const seen = new Set();
        const ok = (id) => {
            if(!id || seen.has(id)) return null;
            const p = Store.state.team.find(x => x.id === id);
            if(!p || !this.isAvailable(p)) return null;
            seen.add(id); return id;
        };
        l.gk = ok(l.gk);
        ['def', 'mid', 'att'].forEach(k => {
            const arr = (l[k] || []).slice(0, roles[k].length).map(ok);
            while(arr.length < roles[k].length) arr.push(null);
            l[k] = arr;
        });
        // Gaten vullen, per positie de beste beschikbare speler
        const pool = () => Store.state.team.filter(p => this.isAvailable(p) && !seen.has(p.id));
        const best = (role) => pool().sort((a, b) => this.effectiveOvr(b, null, role) - this.effectiveOvr(a, null, role))[0];
        if(!l.gk) { const p = best('K'); if(p) { l.gk = p.id; seen.add(p.id); } }
        ['def', 'mid', 'att'].forEach(k => roles[k].forEach((role, i) => {
            if(!l[k][i]) { const p = best(role); if(p) { l[k][i] = p.id; seen.add(p.id); } }
        }));
        return l;
    },

    // Twee plekken in de opstelling omwisselen (slepen op het veld)
    swapLineupSlots(fromKey, fromIdx, toKey, toIdx) {
        const l = this.validateLineup();
        const get = (k, i) => k === 'gk' ? l.gk : l[k][i];
        const set = (k, i, v) => { if(k === 'gk') l.gk = v; else l[k][i] = v; };
        const a = get(fromKey, fromIdx), b = get(toKey, toIdx);
        set(fromKey, fromIdx, b); set(toKey, toIdx, a);
        this.manualLineupChange();
        Store.save(); UI.render();
    },

    // Zet een speler op een plek in de opstelling (haalt hem weg van zijn oude plek)
    assignToLineup(group, index, playerId) {
        const l = Store.state.lineup || this.autoPickLineup();
        const p = Store.state.team.find(x => x.id === playerId);
        if(!p) return;
        if(!this.isAvailable(p)) return UI.toast("Deze speler is niet beschikbaar!");

        // Verwijder van huidige plek
        if(l.gk === playerId) l.gk = null;
        ["def","mid","att"].forEach(g => { l[g] = l[g].map(id => id === playerId ? null : id); });

        // Zet neer (de oude bezetter gaat eruit)
        if(group === "gk") l.gk = playerId;
        else l[group][index] = playerId;
        this.manualLineupChange();

        Store.save();
        UI.render();
    },

    // Alle slots als platte lijst: [{group, id}]
    getLineupSlots() {
        const l = this.validateLineup();
        const r = this.getFormationRoles();
        const slots = [{ group: "GK", key: "gk", index: 0, id: l.gk, role: 'K' }];
        r.def.forEach((role, i) => slots.push({ group: "DEF", key: "def", index: i, id: l.def[i] || null, role }));
        r.mid.forEach((role, i) => slots.push({ group: "MID", key: "mid", index: i, id: l.mid[i] || null, role }));
        r.att.forEach((role, i) => slots.push({ group: "ATT", key: "att", index: i, id: l.att[i] || null, role }));
        return slots;
    },

    // Teamsterkte = gemiddelde effectieve rating van de opgestelde 11
    calculatePlayerTeamStrength() {
        if(Store.state.team.length === 0) return 30;
        const slots = this.getLineupSlots();
        let total = 0;
        slots.forEach(s => {
            const p = Store.state.team.find(x => x.id === s.id);
            total += p ? this.effectiveOvr(p, s.group, s.role) : 20; // leeg gat = zwakke amateur
        });
        return Math.round(total / slots.length) + this.getMoraleBonus();
    },

    // De opgestelde spelers (voor scorers/blessures)
    getLineupPlayers() {
        const slots = this.getLineupSlots();
        return slots.map(s => Store.state.team.find(x => x.id === s.id)).filter(Boolean);
    },

    // --- TACTIEK SYSTEEM (Rock-Paper-Scissors) ---
    // Geef elke AI-club een vaste speelstijl voor het seizoen. Sterke clubs spelen
    // vaker aanvallend, zwakke clubs vaker verdedigend. Zo kun je je tactiek
    // afstemmen op de tegenstander (zichtbaar bij 'Volgende wedstrijd').
    assignAIStyles(onlyMissing = false) {
        for(let d = 1; d <= 5; d++) {
            const teams = Store.state.competitions[d];
            if(!teams) continue;
            const sorted = [...teams].sort((a, b) => b.strength - a.strength);
            sorted.forEach((t, i) => {
                if(t.id === Store.state.club.id) return;
                if(onlyMissing && t.style) return;
                const pct = i / Math.max(1, sorted.length - 1);
                let style;
                if(Math.random() < 0.3) style = UTILS.choice(['neutral', 'attack', 'defense']);
                else if(pct < 0.3) style = 'attack';
                else if(pct > 0.7) style = 'defense';
                else style = 'neutral';
                t.style = style;
            });
        }
    },

    getTacticBonus(myTac, oppTac) {
        // AI kiest willekeurige tactiek als hij niet gedefinieerd is
        if(!oppTac) oppTac = UTILS.choice(['neutral', 'attack', 'defense']);
        
        const myConfig = CONFIG.tactics[myTac];
        
        if (myConfig.strongAgainst === oppTac) return 10; // +10% kracht
        if (myConfig.weakAgainst === oppTac) return -10;  // -10% kracht
        return 0; // Neutraal
    },

    // --- AI SELECTIES ---
    // Elke AI club krijgt een lichte selectie (naam, positie, leeftijd, OVR,
    // waarde — geen volledige stats) zodat de transfermarkt, topscorers en
    // wedstrijdverslagen over échte, individuele spelers gaan i.p.v. anonieme cijfers.

    aiSquadTemplate: ["K", "K", "CV", "CV", "CV", "VL", "VR", "DM", "VVM", "CM", "CM", "CAM", "LB", "RB", "SP", "SP"],

    generateAIPlayer(pos, teamStrength, ageOverride) {
        const allNations = Object.keys(CONFIG.nations);
        let code = "NL";
        if(Math.random() > 0.60) code = UTILS.choice(allNations.filter(k => k !== "NL"));
        const nationData = CONFIG.nations[code];

        const age = ageOverride || UTILS.rand(17, 34);
        let ovr = teamStrength + UTILS.rand(-6, 6);
        if(age <= 20) ovr -= UTILS.rand(2, 6); // jonkies zijn nog niet op niveau
        ovr = Math.max(25, Math.min(94, ovr));

        const p = {
            id: UTILS.rid(),
            name: `${UTILS.choice(nationData.first)} ${UTILS.choice(nationData.last)}`,
            nat: code,
            flag: nationData.flag,
            age, pos, ovr,
            value: Math.round(ovr * ovr * 25)
        };
        this.assignPotential(p);
        return p;
    },

    generateSquadForTeam(team) {
        team.squad = this.aiSquadTemplate.map(pos => this.generateAIPlayer(pos, team.strength));
        this.recalcTeamStrength(team);
    },

    generateAISquads() {
        for(let d = 1; d <= 5; d++) {
            if(!Store.state.competitions[d]) continue;
            Store.state.competitions[d].forEach(t => {
                if(t.id !== Store.state.club.id && !t.squad) this.generateSquadForTeam(t);
            });
        }
    },

    // Sterkte van een AI team = gemiddelde OVR van de beste 11 in de selectie.
    // Beschermt tegen corrupte (NaN) entries zodat een team nooit zonder
    // geldige sterkte (en dus zonder doelpunten) komt te zitten.
    recalcTeamStrength(team) {
        if(!team.squad || team.squad.length === 0) return;
        const valid = team.squad.filter(p => Number.isFinite(p.ovr));
        if(valid.length === 0) return; // behoud de vorige sterkte i.p.v. NaN
        const best = [...valid].sort((a, b) => b.ovr - a.ovr).slice(0, 11);
        const avg = Math.round(best.reduce((s, p) => s + p.ovr, 0) / best.length);
        if(Number.isFinite(avg)) team.strength = avg;
    },

    // Jaarlijkse ontwikkeling van AI selecties: leeftijd, groei/verval,
    // pensioen (met vervanging door een jong talent) en bijgewerkte sterkte.
    developAISquads() {
        for(let d = 1; d <= 5; d++) {
            const teams = Store.state.competitions[d];
            if(!teams) continue;
            teams.forEach(team => {
                if(team.id === Store.state.club.id || !team.squad) return;
                team.squad.forEach(p => { p.age++; });

                const staying = [];
                team.squad.forEach(p => {
                    if(Math.random() < this.retirementChance(p.age)) return; // stopt
                    this.developLightPlayer(p);
                    staying.push(p);
                });
                const retiredCount = team.squad.length - staying.length;
                for(let i = 0; i < retiredCount; i++) {
                    staying.push(this.generateAIPlayer(UTILS.choice(this.aiSquadTemplate), team.strength, 17 + UTILS.rand(0, 2)));
                }
                team.squad = staying;
                this.recalcTeamStrength(team);
            });
        }
    },

    // Zoek een AI speler in alle selecties (voor transfers/topscorer-koppeling)
    findAIPlayer(playerId) {
        for(let d = 1; d <= 5; d++) {
            const teams = Store.state.competitions[d];
            if(!teams) continue;
            for(const team of teams) {
                if(!team.squad) continue;
                const idx = team.squad.findIndex(p => p.id === playerId);
                if(idx > -1) return { team, player: team.squad[idx], index: idx, division: d };
            }
        }
        return null;
    },

    // Maak van een lichte AI speler een volwaardige speler voor jouw selectie
    hydrateAIPlayer(entry) {
        let attOff = 0, defOff = 0, spdOff = 0;
        if(entry.pos === "K") { defOff = 12; attOff = -12; }
        else if(["SP","LB","RB"].includes(entry.pos)) { attOff = 10; defOff = -10; }
        else if(["CV","VL","VR"].includes(entry.pos)) { defOff = 10; attOff = -10; }
        else if(["DM","VVM"].includes(entry.pos)) { defOff = 6; attOff = -6; }

        const clamp = (n) => Math.max(10, Math.min(99, Math.round(n)));
        const p = {
            id: entry.id,
            name: entry.name,
            nat: entry.nat,
            flag: entry.flag,
            age: entry.age,
            pos: entry.pos,
            att: clamp(entry.ovr + attOff),
            def: clamp(entry.ovr + defOff),
            spd: clamp(entry.ovr + spdOff),
            ovr: entry.ovr,
            value: entry.value,
            wage: 0,
            contractYears: Math.max(2, UTILS.rand(1, 4)),
            injuredWeeks: 0,
            suspended: 0,
            potential: entry.potential
        };
        p.ovr = Math.round((p.att + p.def + p.spd) / 3);
        p.value = Math.round(p.ovr * p.ovr * 25);
        p.wage = this.calcWage(p);
        if(p.potential === undefined) this.assignPotential(p);
        return p;
    },

    // Inverse van hydrateAIPlayer: maak van jouw volwaardige spelers weer een
    // lichte AI-selectie. Gebruikt wanneer je een club verlaat (ontslag of
    // vrijwillig vertrek) zodat die club met echte namen door blijft spelen.
    downgradeToAISquad(players) {
        return players.map(p => ({
            id: p.id,
            name: p.name,
            nat: p.nat,
            flag: p.flag,
            age: p.age,
            pos: p.pos,
            ovr: p.ovr,
            value: p.value,
            potential: p.potential
        }));
    },

    // De transfermarkt = een steekproef van spelers die AI-clubs in de etalage hebben
    refreshMarket(count) {
        const entries = [];
        let guard = 0;
        while(entries.length < count && guard++ < 200) {
            const d = UTILS.rand(1, 5);
            const teams = Store.state.competitions[d];
            if(!teams) continue;
            const team = UTILS.choice(teams);
            if(!team || team.id === Store.state.club.id || !team.squad || team.squad.length <= 12) continue;
            const p = UTILS.choice(team.squad);
            if(!p) continue;
            if(entries.some(e => e.id === p.id) || Store.state.market.some(e => e.id === p.id)) continue;
            entries.push({ ...p, fromClub: team.name, fromClubId: team.id });
        }
        return entries;
    },

    // --- TOPSCORERS ---
    // Houdt per speler het aantal doelpunten dit seizoen bij (alle divisies).
    recordGoals(events, homeTeam, awayTeam) {
        if(!events || events.length === 0) return;
        if(!Store.state.topScorers) Store.state.topScorers = {};

        events.forEach(ev => {
            if(ev.type !== 'goal' || !ev.scorerId) return;
            const club = ev.side === 'home' ? homeTeam : awayTeam;
            const existing = Store.state.topScorers[ev.scorerId];
            if(existing) {
                existing.goals++;
                existing.name = ev.scorerName || existing.name;
                existing.club = club.name;
                existing.division = this.findClubDivision(club.id);
            } else {
                Store.state.topScorers[ev.scorerId] = {
                    name: ev.scorerName,
                    club: club.name,
                    division: this.findClubDivision(club.id),
                    goals: 1
                };
            }
        });
    },

    findClubDivision(clubId) {
        for(let d = 1; d <= 5; d++) {
            if(Store.state.competitions[d] && Store.state.competitions[d].some(t => t.id === clubId)) return d;
        }
        return Store.state.club.division;
    },

    // --- SPONSOR ONDERHANDELINGEN ---
    // 'type' is 'shirt' of 'stadium'; elk heeft zijn eigen deal + aanbiedingenlijst.
    sponsorFieldKeys(type) {
        return type === 'stadium'
            ? { sponsor: 'stadiumSponsor', offers: 'stadiumSponsorOffers' }
            : { sponsor: 'shirtSponsor', offers: 'shirtSponsorOffers' };
    },

    negotiateSponsor(type, id, action) {
        const keys = this.sponsorFieldKeys(type);
        const offersArr = Store.state.club[keys.offers];
        const offerIdx = offersArr.findIndex(o => o.id === id);
        if(offerIdx === -1) return;
        const offer = offersArr[offerIdx];
        const label = type === 'stadium' ? 'Stadionsponsor' : 'Shirtsponsor';

        if(action === 'accept') {
            Store.state.club[keys.sponsor] = { name: offer.name, amount: offer.amount, weeksLeft: offer.duration };
            Store.state.club[keys.offers] = []; // Andere aanbiedingen vervallen
            Store.save();
            UI.render();
            UI.alert("🤝 Deal!", `${label}: je hebt getekend bij <strong>${offer.name}</strong> voor <strong>${UTILS.fmtMoney(offer.amount)}</strong> per week.`);
        } 
        else if(action === 'negotiate') {
            // Risico: 40% kans dat ze weglopen
            if(Math.random() < 0.4) {
                offersArr.splice(offerIdx, 1);
                Store.save();
                UI.render();
                UI.alert("😡 Onderhandeling mislukt", `${offer.name} vond je te hebberig en heeft het aanbod ingetrokken.`);
            } else {
                // Succes: 10% tot 25% meer geld
                const increase = 1.1 + (Math.random() * 0.15);
                offer.amount = Math.round(offer.amount * increase);
                // Markeer als 'onderhandeld' (zodat je niet oneindig doorgaat)
                offer.negotiated = true;
                Store.save();
                UI.render();
                UI.alert("📈 Succes!", `${offer.name} verhoogt het bod naar <strong>${UTILS.fmtMoney(offer.amount)}</strong>!`);
            }
        }
    },

    // Shirtsponsor: waarde schaalt met divisie (zichtbaarheid op tv/tribune)
    generateShirtSponsorOffers() {
        let offers = []; 
        const divFactor = (6 - Store.state.club.division); 
        let pool = Store.state.club.division <= 2 ? CONFIG.sponsors.global : (Store.state.club.division <= 3 ? CONFIG.sponsors.national : CONFIG.sponsors.local);
        
        for(let i=0; i<3; i++) {
            offers.push({ 
                id: UTILS.rid(), 
                name: UTILS.choice(pool), 
                amount: Math.round(15000 * divFactor + UTILS.rand(-2000, 5000)), 
                duration: UTILS.rand(10, 34),
                negotiated: false
            });
        }
        Store.state.club.shirtSponsorOffers = offers;
    },

    // Stadionsponsor (naamgevingsrechten): waarde schaalt met divisie ÉN met je
    // stadionniveau — een groter stadion is aantrekkelijker voor sponsors.
    generateStadiumSponsorOffers() {
        let offers = [];
        const divFactor = (6 - Store.state.club.division);
        const stadiumLevel = Store.state.club.facilities.stadium;
        let pool = Store.state.club.division <= 2 ? CONFIG.sponsors.global : (Store.state.club.division <= 3 ? CONFIG.sponsors.national : CONFIG.sponsors.local);
        const base = this.getStadiumSponsorBase(divFactor, stadiumLevel);

        for(let i=0; i<3; i++) {
            const company = UTILS.choice(pool);
            const suffix = UTILS.choice(CONFIG.stadiumSuffixes);
            offers.push({
                id: UTILS.rid(),
                name: `${company} ${suffix}`,
                amount: Math.round(base + UTILS.rand(-1500, 4000)),
                duration: UTILS.rand(15, 40), // naamgevingsrechten lopen doorgaans langer
                negotiated: false
            });
        }
        Store.state.club.stadiumSponsorOffers = offers;
    },

    // Basiswaarde voor stadionsponsor-aanbiedingen (gedeeld met de Faciliteiten-weergave
    // zodat de getoonde schatting altijd overeenkomt met de echte aanbiedingen)
    getStadiumSponsorBase(divFactor, stadiumLevel) {
        // +25% per stadionniveau (was +50%: een stadionupgrade verdiende zich dan in een paar weken terug)
        return Math.round(12000 * divFactor * (1 + 0.25 * (stadiumLevel - 1)));
    },

    scoutYouth() {
        if(Store.state.club.facilities.training < 3) return UI.toast("Je hebt Training Level 3 nodig!");
        const cost = Math.round(25000 * (1 - 0.4 * this.staffQ('youth')) / 500) * 500;
        if(Store.state.club.budget < cost) return UI.toast(`Scouten kost ${UTILS.fmtMoney(cost)}`);
        Store.state.club.budget -= cost;
        const lvl = Store.state.club.facilities.training;
        const talent = this.createPlayer(null, 15 + UTILS.rand(0,1));
        // Schaal de sub-stats naar het gewenste talentniveau, zodat OVR
        // en att/def/spd consistent blijven. Beter trainingscomplex = beter talent.
        const targetOvr = 33 + Math.round(lvl * 1.5) + UTILS.rand(0, 12) + Math.round(this.staffQ('youth') * 6);
        const scale = targetOvr / Math.max(1, talent.ovr);
        const clamp = (n) => Math.max(10, Math.min(99, Math.round(n)));
        talent.att = clamp(talent.att * scale);
        talent.def = clamp(talent.def * scale);
        talent.spd = clamp(talent.spd * scale);
        this.recalcPlayer(talent);
        // Potentieel pas NA het schalen bepalen (anders lag het plafond veel te laag)
        // Jeugdtalenten hebben veel groeiruimte; een beter complex trekt betere talenten aan
        talent.potential = Math.min(94, talent.ovr + UTILS.rand(10, 30) + Math.max(0, lvl - 3) * 3 + Math.round(this.staffQ('youth') * 6));
        talent.scoutGrade = this.scoutGradeFor(talent, lvl);
        talent.value = 10000; talent.wage = 100; talent.contractYears = 3;
        Store.state.youthAcademy.push(talent);
        Store.save(); UI.render();
        UI.alert("🔎 Scoutingrapport", `<strong>${talent.name}</strong> (${talent.age} jr, ${talent.pos}) — OVR ${talent.ovr}<br><br>Oordeel van de scout: <strong>${this.scoutGradeLabel(talent.scoutGrade)}</strong><br><small class="muted">Een scout kan zich vergissen. Hoe beter je trainingscomplex, hoe betrouwbaarder het rapport.</small>`);
    },

    // Scoutingcijfer A-D op basis van het (verborgen) potentieel, met een kans op een
    // vergissing van één cijfer. Die kans is kleiner bij een hoger trainingsniveau.
    scoutGradeFor(p, lvl) {
        const grades = ['A', 'B', 'C', 'D'];
        let idx = p.potential >= 80 ? 0 : p.potential >= 72 ? 1 : p.potential >= 64 ? 2 : 3;
        const errChance = Math.max(0.1, 0.35 - (lvl - 3) * 0.06);
        if(Math.random() < errChance) idx += Math.random() < 0.5 ? -1 : 1;
        return grades[Math.max(0, Math.min(3, idx))];
    },

    scoutGradeLabel(g) {
        return { A: "A — Toptalent 🌟🌟🌟", B: "B — Veelbelovend 🌟🌟", C: "C — Degelijk 🌟", D: "D — Beperkt" }[g] || "Onbekend";
    },

    promoteYouth(id) {
        const idx = Store.state.youthAcademy.findIndex(x=>x.id===id); if(idx<0) return;
        const p = Store.state.youthAcademy[idx];
        if(Store.state.team.length >= 30) return UI.toast("Selectie is vol!");
        if(Store.state.club.budget < 5000) return UI.toast("Te weinig geld");
        Store.state.club.budget -= 5000;
        p.academy = true;     // zelf opgeleid (voor de mijlpaal 'Eigen kweek')
        this.recalcPlayer(p); // echt salaris en marktwaarde zodra hij profvoetballer wordt
        p.contractYears = 3;
        Store.state.team.push(p); Store.state.youthAcademy.splice(idx, 1);
        Store.save(); UI.render();
        UI.alert("🎓 Eigen kweek!", Cards.revealHtml(p, `<strong>${p.name}</strong> tekent zijn eerste profcontract!`, `Scoutingoordeel: ${this.scoutGradeLabel ? this.scoutGradeLabel(p.scoutGrade) : '-'}`));
    },

    // Vaste vraagprijs per speler per seizoen (niet herrolbaar door opnieuw te bieden)
    getRequiredBid(p) {
        const seed = UTILS.hashString(p.id + "s" + Store.state.game.season);
        let greedFactor = 0.95 + (seed % 31) / 100; // 0.95 - 1.25
        if(p.age < 23) greedFactor += 0.1; // Jong talent is duurder
        if(p.age > 32) greedFactor -= 0.1; // Oude rot is goedkoper
        if(p.bargain) greedFactor *= 0.85;  // deadline day-koopje
        return Math.round(p.value * greedFactor);
    },

placeBid(id) {
        const p = Store.state.market.find(x=>x.id===id); if(!p) return;
        if(Store.state.club.budget < 0) {
            return UI.alert("⛔ Transferverbod", "Je club staat in de rode cijfers. Zolang je schulden hebt, mag je geen spelers kopen.");
        }
        const myDiv = Store.state.club.division; // Jouw divisie (bijv. 5)

        // --- AMBITIE & REALISME CHECK ---
        
        // Stap A: Bepaal welk niveau de speler heeft (in welke divisie hoort hij thuis?)
        let playerLevelDiv = 5; 
        if(p.ovr >= 78) playerLevelDiv = 1;      // Eredivisie ster
        else if(p.ovr >= 72) playerLevelDiv = 2; // KKD / Onderkant Eredivisie
        else if(p.ovr >= 65) playerLevelDiv = 3; // Divisie 3 topper
        else if(p.ovr >= 55) playerLevelDiv = 4; // Divisie 4
        
        // Stap B: Bereken het verschil (Gap)
        const gap = myDiv - playerLevelDiv; 

        // Stap C: De Leeftijdsfactor
        // Jongeren (t/m 23) zijn arrogant/ambitieus. Ouderen (30+) zijn chill.
        let refusalReason = null;

        if (gap > 0) { // Jij speelt lager dan het niveau van de speler
            if (p.age <= 23) {
                // JONGE TALENTEN: Accepteren maximaal 1 divisie lager, anders weigeren ze.
                if(gap > 1) refusalReason = `"Ik ben ${p.age} en heb veel talent${this.isScouted(p) ? ` (${p.ovr})` : ""}. Ik ga mijn carrière niet vergooien in Divisie ${myDiv}!"`;
            } 
            else if (p.age >= 30) {
                // OUDEREN: Accepteren bijna alles, zolang je betaalt.
            } 
            else {
                // PRIME LEEFTIJD (24-29): Accepteren maximaal 2 divisies lager.
                if(gap > 2) refusalReason = `"Ik ben in de kracht van mijn leven. Divisie ${myDiv} is echt een stap te ver terug."`;
            }
        }

        // Als de speler weigert, stop de functie en toon bericht
        if (refusalReason) {
            UI.alert("⛔ Speler weigert", refusalReason);
            return;
        }

        // --- BIEDEN VIA MODAL ---
        const isOpen = this.isTransferWindowOpen();
        const fromClub = p.fromClub ? ` van <strong>${p.fromClub}</strong>` : "";
        // Vraagprijs direct tonen en als standaardbod invullen (bieden onder de vraagprijs wordt geweigerd)
        const asking = Math.ceil(this.getRequiredBid(p) / 1000) * 1000;
        let info;
        if(this.isScouted(p)) {
            info = `Marktwaarde: <strong>${UTILS.fmtMoney(p.value)}</strong> • Vraagprijs: <strong>${UTILS.fmtMoney(asking)}</strong><br>
            <small class="muted">Salaris na aankoop: ±${UTILS.fmtMoney(this.calcWage(p))}/wk</small><br><br>Doe een bod op <strong>${p.name}</strong>${fromClub} (${p.age} jr, OVR ${p.ovr}):`;
        } else {
            const [lo, hi] = this.ratingRange(p);
            info = `Vraagprijs: <strong>${UTILS.fmtMoney(asking)}</strong><br>
            <small class="muted">⚠️ Niet gescout: je scouts schatten hem op <strong>${lo}-${hi}</strong>. Salaris na aankoop: ${UTILS.fmtMoney(this.calcWage({ ovr: lo }))} - ${UTILS.fmtMoney(this.calcWage({ ovr: hi }))}/wk</small><br><br>Doe een bod op <strong>${p.name}</strong>${fromClub} (${p.age} jr, OVR ±${lo}-${hi}):`;
        }
        if(!isOpen) info += `<br><br><span style="color:#fbbf24">⏳ De transfermarkt is gesloten. Bij een akkoord sluit hij pas aan bij ${this.nextWindowLabel()}.</span>`;

        UI.prompt(`💸 Bod op ${p.name}`, info, asking, (val) => {
            const bid = parseInt(val);
            if(isNaN(bid) || bid <= 0) return UI.toast("Ongeldig bedrag");
            if(Store.state.club.budget < bid) return UI.toast("Onvoldoende budget!");
            
            // Vaste vraagprijs: opnieuw bieden verandert de eis niet
            const required = this.getRequiredBid(p);

            if(bid >= required) {
                if(Store.state.team.length >= 30 && isOpen) return UI.toast("Selectie is vol!");
                
                // Succes bericht aanpassen op basis van leeftijd
                let welcomeMsg = "";
                if(p.age > 30 && gap > 0) welcomeMsg = `👴 "Ik kom graag mijn ervaring delen in Divisie ${myDiv}."`;
                else if(p.age < 23) welcomeMsg = `👶 "Bedankt voor de kans, ik ga vlammen!"`;
                else welcomeMsg = `🤝 "De deal is rond."`;

                Store.state.club.budget -= bid;
                const hydrated = this.hydrateAIPlayer(p);
                hydrated.contractYears = Math.max(2, hydrated.contractYears || 2); // Nieuwe aankoop tekent minimaal 2 seizoenen

                // Haal hem weg bij zijn (AI-)club en van de markt
                const found = this.findAIPlayer(p.id);
                if(found) { found.team.squad.splice(found.index, 1); this.recalcTeamStrength(found.team); }
                Store.state.market = Store.state.market.filter(x=>x.id !== id);

                if(isOpen) {
                    Store.state.team.push(hydrated);
                    this.validateLineup();
                    Store.save(); UI.render(); 
                    UI.alert("✅ Bod geaccepteerd!", Cards.revealHtml(hydrated, `<strong>${p.name}</strong> is speler van ${Store.state.club.name}!`, `${welcomeMsg}${this._scoutRevealNote ? this._scoutRevealNote(p, hydrated) : ''}`));
                } else {
                    if(!Store.state.pendingSignings) Store.state.pendingSignings = [];
                    Store.state.pendingSignings.push({ player: hydrated, from: p.fromClub || "een andere club", fee: bid });
                    Store.save(); UI.render();
                    UI.alert("🤝 Deal afgesproken!", `${welcomeMsg}<br><br><strong>${p.name}</strong> sluit zich aan bij ${Store.state.club.name} zodra ${this.nextWindowLabel()} begint.`);
                }
            } else { 
                UI.alert("❌ Bod geweigerd", `De club (en zaakwaarnemer) willen minstens <strong>${UTILS.fmtMoney(required)}</strong>.`); 
            }
        });
    },
    
    extendContract(id) {
        const p = Store.state.team.find(x => x.id === id);
        if(!p) return;
        if(p.loan) return UI.toast("Een huurling gaat aan het einde van het seizoen terug.");
        if(this.hasPendingSale(id)) return UI.toast("Deze speler is al verkocht en wacht op de transferwindow.");

        // Tekengeld = 15% van marktwaarde, contract +2 seizoenen, salaris +15%
        const cost = Math.round(p.value * 0.15);
        const newWage = Math.round(p.wage * 1.15);
        
        UI.confirm(
            `✍️ Contract verlengen`,
            `Contractverlenging voor <strong>${p.name}</strong>?<br><br>
             Huidig contract: <strong>${p.contractYears} seizoen(en)</strong><br>
             Nieuw contract: <strong>+2 seizoenen</strong><br>
             Nieuw salaris: <strong>${UTILS.fmtMoney(newWage)}/wk</strong> (was ${UTILS.fmtMoney(p.wage)})<br><br>
             Tekengeld: <strong>${UTILS.fmtMoney(cost)}</strong>`,
            () => {
                if(Store.state.club.budget < cost) return UI.toast("Onvoldoende budget!");
                
                Store.state.club.budget -= cost;
                p.contractYears += 2;
                p.wageBonus = (p.wageBonus || 0) + 0.15; // blijft gelden, ook na training/ontwikkeling
                this.recalcPlayer(p);
                
                Store.save();
                UI.render();
                UI.toast("Contract verlengd! ✍️");
            },
            { yesLabel: "Verleng" }
        );
    },

    hasPendingSale(playerId) {
        return !!(Store.state.pendingSales || []).find(s => s.playerId === playerId);
    },

    // Verkoopstatus van een eigen speler, voor de kaartweergave en het spelersprofiel
    saleState(p) {
        const sale = (Store.state.pendingSales || []).find(s => s.playerId === p.id);
        return {
            sale,
            canSell: !sale && !p.loan,
            listed: Store.state.transferList.includes(p.id),
            offer: Store.state.incomingOffers.find(o => o.playerId === p.id)
        };
    },

    toggleTransferList(id) {
        if((Store.state.team.find(x => x.id === id) || {}).loan) return UI.toast("Een huurling kun je niet verkopen.");
        if(this.hasPendingSale(id)) return UI.toast("Deze speler is al verkocht en wacht op de transferwindow.");
        const idx = Store.state.transferList.indexOf(id);
        if(idx > -1) { Store.state.transferList.splice(idx, 1); UI.toast("Van transferlijst."); } 
        else { Store.state.transferList.push(id); UI.toast("Op transferlijst."); }
        Store.save(); UI.render();
    },

    acceptOffer(offerId) {
        const oIdx = Store.state.incomingOffers.findIndex(o => o.id === offerId); if(oIdx < 0) return;
        const offer = Store.state.incomingOffers[oIdx];
        const pIndex = Store.state.team.findIndex(p => p.id === offer.playerId);
        
        if(pIndex < 0) { Store.state.incomingOffers.splice(oIdx, 1); Store.save(); UI.render(); return; }
        if(Store.state.team.length <= 11) return UI.toast("Minimaal 11 spelers houden!");
        
        const p = Store.state.team[pIndex];
        Store.state.incomingOffers.splice(oIdx, 1);
        const tlIdx = Store.state.transferList.indexOf(offer.playerId); if(tlIdx > -1) Store.state.transferList.splice(tlIdx, 1);

        if(this.isTransferWindowOpen()) {
            Store.state.club.budget += offer.amount;
            Store.state.team.splice(pIndex, 1);
            this._moveSoldPlayer(p, offer.club);
            if(Store.state.training && Store.state.training.selected) {
                Store.state.training.selected = Store.state.training.selected.filter(id => id !== p.id);
            }
            this.validateLineup();
            Store.save(); UI.render(); 
            UI.alert("🤝 Deal!", `<strong>${p.name}</strong> verkocht aan ${offer.club} voor <strong>${UTILS.fmtMoney(offer.amount)}</strong>.`);
        } else {
            // Window dicht: deal is rond, maar hij blijft gewoon inzetbaar tot de window opengaat
            if(!Store.state.pendingSales) Store.state.pendingSales = [];
            Store.state.pendingSales.push({ playerId: p.id, playerName: p.name, club: offer.club, amount: offer.amount });
            Store.save(); UI.render();
            UI.alert("🤝 Deal afgesproken!", `<strong>${p.name}</strong> vertrekt naar ${offer.club} voor <strong>${UTILS.fmtMoney(offer.amount)}</strong> zodra ${this.nextWindowLabel()} begint.<br><br>Hij blijft tot dan gewoon inzetbaar.`);
        }
    },

    rejectOffer(offerId) {
        const idx = Store.state.incomingOffers.findIndex(o => o.id === offerId);
        if(idx > -1) { Store.state.incomingOffers.splice(idx, 1); Store.save(); UI.render(); UI.toast("Bod geweigerd."); }
    },
    
    // Verouderd alias, gebruikt de shirtsponsor (blijft staan voor compatibiliteit)
    signSponsor(id) { 
        const o = Store.state.club.shirtSponsorOffers.find(x=>x.id===id); 
        if(o) { Store.state.club.shirtSponsor = {name:o.name, amount:o.amount, weeksLeft:o.duration}; Store.state.club.shirtSponsorOffers=[]; Store.save(); UI.render(); } 
    },
    
// Wordt alleen aangeroepen bij start nieuw spel
    generateAllDivisions() { 
        let comps = {}; 
        
        // Helper om teams te maken met vaste ID's indien mogelijk
        const mkTeam = (name, strength, isReal) => {
            // Maak een 'slug' van de naam als ID (bijv. "Ajax" -> "ajax")
            const id = isReal ? name.toLowerCase().replace(/[^a-z0-9]/g, '') : UTILS.rid();
            return { 
                id: id, 
                name: name, 
                strength: strength, 
                pts: 0, played: 0, won: 0, draw: 0, lost: 0, gf: 0, ga: 0, gd: 0 
            };
        };

        for(let d=1; d<=5; d++){ 
            let teams = []; 
            
            if(CONFIG.realLeagues[d]) {
                CONFIG.realLeagues[d].forEach(n => {
                    // Echte clubs (Div 1 & 2) iets sterker maken
                    teams.push(mkTeam(n, d===1?82:74, true)); 
                });
            } else {
                // Fictieve competities (Div 3, 4, 5)
                const size = 18; 
                // Div 3=64, Div 4=57, Div 5=50
                const baseStr = 85 - (d * 7); 
                
                for(let i=0; i<size; i++) {
                    // We voegen variatie toe: sommige teams zijn 55, anderen 49
                    const strength = baseStr + UTILS.rand(-4, 4);
                    teams.push(mkTeam(UTILS.genClubName(), strength, false));
                }
            }
            comps[d] = teams; 
        }

        // Voeg JOUW club toe (vervangt een random team of wordt toegevoegd)
        // We verwijderen het zwakste AI team uit jouw startdivisie (div 5) om ruimte te maken
        const myDiv = Store.state.club.division; // standaard 5
        if(comps[myDiv]) {
            comps[myDiv].pop(); // Verwijder laatste AI team
            comps[myDiv].push({ 
                id: Store.state.club.id, 
                name: Store.state.club.name, 
                strength: 0, // Wordt berekend bij wedstrijden
                pts: 0, played: 0, won: 0, draw: 0, lost: 0, gf: 0, ga: 0, gd: 0 
            });
        }
        
        return comps; 
    },

    // --- WEDSTRIJDSCHEMA (round-robin via de cirkelmethode) ---
    // Geeft een dubbele competitie terug: elk team speelt 1x thuis en 1x uit
    // tegen elk ander team. rounds[dag-1] = [{h: teamId, a: teamId}, ...]
    generateSchedule(teamIds) {
        const teams = [...teamIds];
        if(teams.length % 2 !== 0) teams.push(null); // oneven: 1 team is vrij per ronde
        const n = teams.length;
        const roundsCount = n - 1;
        
        let rounds = [];
        let arr = [...teams];
        for(let r = 0; r < roundsCount; r++) {
            let round = [];
            for(let i = 0; i < n / 2; i++) {
                const t1 = arr[i], t2 = arr[n - 1 - i];
                if(t1 !== null && t2 !== null) {
                    // Wissel thuis/uit per ronde af voor een eerlijke verdeling
                    round.push(r % 2 === 0 ? { h: t1, a: t2 } : { h: t2, a: t1 });
                }
            }
            rounds.push(round);
            // Roteer alle teams behalve het eerste
            arr.splice(1, 0, arr.pop());
        }
        
        // Tweede seizoenshelft: gespiegeld (thuis wordt uit)
        const secondHalf = rounds.map(round => round.map(m => ({ h: m.a, a: m.h })));
        return [...rounds, ...secondHalf];
    },

    generateAllSchedules() {
        const schedules = {};
        for(let d = 1; d <= 5; d++) {
            if(!Store.state.competitions[d]) continue;
            const ids = Store.state.competitions[d].map(t => t.id);
            // Shuffle zodat de volgorde per seizoen anders is
            ids.sort(() => 0.5 - Math.random());
            schedules[d] = this.generateSchedule(ids);
        }
        Store.state.schedules = schedules;
    },

    // Seizoenslengte hangt af van het aantal teams in JOUW divisie
    getSeasonLength() {
        const teams = Store.state.competitions[Store.state.club.division];
        return teams ? (teams.length - 1) * 2 : CONFIG.maxMatchdays;
    },

    // Volgende tegenstander van de speler opzoeken in het schema
    getMyNextMatch() {
        const div = Store.state.club.division;
        const sched = Store.state.schedules ? Store.state.schedules[div] : null;
        const day = Store.state.game.day;
        if(!sched || !sched[day - 1]) return null;
        
        const m = sched[day - 1].find(x => x.h === Store.state.club.id || x.a === Store.state.club.id);
        if(!m) return null;
        
        const isHome = m.h === Store.state.club.id;
        const oppId = isHome ? m.a : m.h;
        const opp = Store.state.competitions[div].find(t => t.id === oppId);
        if(!opp) return null;
        
        return { opponent: opp, isHome, day };
    },

    initCupSeason() {
        const div = Store.state.club.division;
        if(div <= 3) {
            Store.state.cup = { active: true, inTournament: true, nextRound: 5, history: [] };
        } else {
            Store.state.cup = { active: false, inTournament: false, nextRound: 0, history: [] };
        }
    },

playCupMatch() {
        const c = Store.state.cup;
        if(!c.inTournament) return;
        
        const cupDays = [5, 10, 15, 20];
        const day = Store.state.game.day;
        const roundIdx = Math.max(0, cupDays.indexOf(day)); // 0 = 1/8 finale ... 3 = finale

        // 1. Tegenstander: uit je eigen divisie of één hoger/lager (geen Jong-teams).
        //    Hoe verder je komt, hoe sterker de tegenstander.
        const myDiv = Store.state.club.division;
        let pool = [];
        for(let d = Math.max(1, myDiv - 1); d <= Math.min(5, myDiv + 1); d++) {
            (Store.state.competitions[d] || []).forEach(t => {
                if(t.id !== Store.state.club.id && !this.isYouthTeam(t.name)) pool.push(t);
            });
        }
        pool.sort((a, b) => b.strength - a.strength);
        // Ronde 1: hele pool; finale: alleen het sterkste kwart
        const share = [1, 0.7, 0.45, 0.25][roundIdx];
        const candidates = pool.slice(0, Math.max(1, Math.ceil(pool.length * share)));
        const opp = candidates.length > 0 ? UTILS.choice(candidates) : Store.state.competitions[myDiv].find(t => t.id !== Store.state.club.id);

        // 2. Wedstrijd spelen met Match Engine (geeft object terug met events)
        const myStrength = this.calculatePlayerTeamStrength();
        const matchData = this.playMatch({strength: myStrength, id: Store.state.club.id}, opp);
        const res = matchData.score; // [goalsHome, goalsAway]
        
        // 3. Winst of Verlies bepalen
        let msg = "", win = false, shootout = null;
        if(res[0] === res[1]) {
            shootout = this.penaltyShootout(myStrength, opp);
            win = shootout.win;
            msg = `Gelijkspel (${res[0]}-${res[1]}). Strafschoppen: <strong>${shootout.me}-${shootout.them}</strong> — ${win ? 'GEWONNEN!' : 'VERLOREN.'}`;
            if(shootout.hero) msg += `<br>${shootout.hero}`;
        } else if(res[0] > res[1]) { 
            win = true; 
            msg = `WINST! (${res[0]}-${res[1]})`; 
        } else { 
            win = false; 
            msg = `VERLIES. (${res[0]}-${res[1]})`; 
        }
        // Vorm & moraal (strafschoppen tellen als gelijkspel)
        this.updateFormAndMorale(res[0], res[1], opp.strength, matchData.events, { cup: true, comp: 'KNVB Beker', oppName: opp.name });
        let roundName = "";
        if(day === 5) roundName = "1/8 Finale";
        if(day === 10) roundName = "Kwartfinale";
        if(day === 15) roundName = "Halve Finale";
        if(day === 20) roundName = "FINALE";

        // 4. Opslaan in historie
        c.history.push({ 
            round: roundName, 
            opponent: opp.name, 
            result: msg, 
            score: res, 
            win: win,
            shootout: shootout ? [shootout.me, shootout.them] : null,
            events: matchData.events 
        });

        // 5. Live weergave van de bekerwedstrijd, daarna het resultaat
        UI.showLiveMatch({
            home: Store.state.club.name,
            away: opp.name,
            score: res,
            events: matchData.events,
            note: matchData.note,
            flow: matchData.flow
        }, { competition: `KNVB Beker — ${roundName}`, stadium: this.getStadiumName(), led: this.getLedNames(true), ...this.getLiveMeta(Store.state.club, opp, true) });

        // 6. Resultaat afhandelen
        const prizes = CONFIG.cupPrizes; // prijzengeld per gewonnen ronde
        if(!win) {
            c.inTournament = false;
            if(roundName === "FINALE") {
                Store.state.club.budget += prizes.runnerUp;
                UI.alert(`🏆 KNVB Beker - ${roundName}`, `${msg}<br><br>Verloren finale... Als finalist ontvang je wel <strong>${UTILS.fmtMoney(prizes.runnerUp)}</strong>.`);
            } else {
                UI.alert(`🏆 KNVB Beker - ${roundName}`, `${msg}<br><br>Je ligt uit het toernooi.`);
            }
        } else {
            const prize = prizes.rounds[roundIdx];
            Store.state.club.budget += prize;
            if(roundName === "FINALE") {
                c.inTournament = false;
                const cs = this.ensureCareer().stats;
                cs.cups++;
                this.boostSponsorSatisfaction(10);
                const cupSponsorBonus = this.paySponsorBonus('cup');
                if(cupSponsorBonus > 0) UI.toast(`💶 Bekerbonus van je sponsors: ${UTILS.fmtMoney(cupSponsorBonus)}`);
                if(Store.state.club.division >= 3) cs.cupWinFromDiv3++;
                if(Store.state.manager) Store.state.manager.reputation = Math.min(100, (Store.state.manager.reputation || 50) + 5);
                UI.alert("🏆🏆🏆 Bekerwinnaar!", `Je wint de KNVB Beker!<br><br>Bonus: <strong>${UTILS.fmtMoney(prize)}</strong> en +5 reputatie`);
            } else {
                // Volgende ronde bijwerken zodat de Beker-pagina klopt
                c.nextRound = cupDays.find(d => d > day) || 0;
                UI.alert(`🏆 KNVB Beker - ${roundName}`, `${msg}<br><br>Je bent door naar de volgende ronde! Premie: <strong>${UTILS.fmtMoney(prize)}</strong>`);
            }
        }
    },

    // Strafschoppenreeks: kans per penalty hangt af van de sterkte van de schutters
    // tegenover de keeper van de tegenstander. 5 per kant, daarna sudden death.
    penaltyShootout(myStrength, opp) {
        const myKeeper = this.getLineupPlayers().find(p => p.pos === 'K');
        const myGK = (myKeeper ? myKeeper.ovr + (myKeeper.form || 0) : myStrength - 10) + this.staffQ('gk') * 4;
        const oppKeepers = (opp.squad || []).filter(p => p.pos === 'K').sort((a, b) => b.ovr - a.ovr);
        const oppGK = oppKeepers.length ? oppKeepers[0].ovr : opp.strength;
        const clamp = x => Math.max(0.55, Math.min(0.92, x));
        const pMe = clamp(0.76 + (myStrength - oppGK) / 250);
        const pThem = clamp(0.76 + (opp.strength - myGK) / 250);
        let me = 0, them = 0, saves = 0;
        for(let i = 0; i < 5; i++) {
            if(Math.random() < pMe) me++;
            if(Math.random() < pThem) them++; else saves++;
            if(me > them + (4 - i) || them > me + (4 - i)) break; // al beslist
        }
        let rounds = 0;
        while(me === them && rounds < 20) {
            const a = Math.random() < pMe, b = Math.random() < pThem;
            if(!b) saves++;
            me += a ? 1 : 0; them += b ? 1 : 0; rounds++;
        }
        if(me === them) me++; // vangnet
        const hero = (saves >= 2 && myKeeper && me > them) ? `🧤 ${myKeeper.name} stopt ${saves} penalty's!` : "";
        return { win: me > them, me, them, hero };
    },
    
    upgradeFacility(type) { 
        const lvl=Store.state.club.facilities[type]; if(lvl>=8)return UI.toast("Max level"); 
        const c=CONFIG.costs[type][lvl]; if(Store.state.club.budget<c)return UI.toast("Te weinig budget"); 
        Store.state.club.budget-=c; Store.state.club.facilities[type]++; 
        // Bestaande stadionsponsor-aanbiedingen zijn nu verouderd (te laag) — ververs ze
        if(type === 'stadium' && !Store.state.club.stadiumSponsor) this.generateStadiumSponsorOffers();
        UI.builtFacility = { type, from: lvl }; // Views.Facilities speelt hiermee de bouwanimatie af
        Store.save(); UI.render(); UI.toast("Upgrade!"); 
    },

    // --- FACILITEIT-FORMULES ---
    // Gedeeld tussen de simulatie en de Faciliteiten-weergave zodat de getoonde
    // cijfers altijd exact overeenkomen met wat er daadwerkelijk gebeurt.

    getMaintenanceCost(type, level) {
        const rates = { stadium: 500, training: 400, medical: 600 };
        return (rates[type] || 0) * level;
    },

    // Tickets per thuiswedstrijd (schaalt met divisie én stadionniveau)
    getTicketIncomeEstimate(division, stadiumLevel) {
        return Math.round(4000 * (6 - division) * (1 + 0.35 * (stadiumLevel - 1)));
    },

    // Extra teamsterkte thuis door een groter stadion
    getStadiumMatchBonus(level) {
        return level * 2;
    },

    getTrainingSlots(level) {
        if(level >= 4) return 4;
        if(level >= 2) return 3;
        return 2;
    },

    getTrainingGrowthRange(level) {
        if(level === 1 || level === 2) return { min: 0, max: 1 };
        if(level === 3 || level === 4) return { min: 0, max: 2 };
        return { min: 1, max: 2 }; // Level 5+: altijd groei
    },

    getInjuryChance(medicalLevel) {
        return Math.max(0.002, 0.012 - medicalLevel * 0.001) * (1 - 0.4 * this.staffQ('physio'));
    },

    getInjuryDurationReduction(medicalLevel) {
        return Math.floor(medicalLevel / 3) + (this.staffQ('physio') >= 0.5 ? 1 : 0);
    },
    setTactic(key) { 
        const current = Store.state.lineup ? [Store.state.lineup.gk, ...(Store.state.lineup.def||[]), ...(Store.state.lineup.mid||[]), ...(Store.state.lineup.att||[])].filter(Boolean) : null;
        const changed = Store.state.club.tactic !== key;
        Store.state.club.tactic=key; 
        // Nieuwe formatie: zelfde spelers zoveel mogelijk houden, maar op de juiste posities zetten
        if(changed) this.autoPickLineup(current); else this.validateLineup();
        Store.save(); UI.render(); UI.toast(`Tactiek: ${CONFIG.tactics[key].name}`); 
    },

processMatchday(opts = {}) {
        // Een wedstrijd staat nog in de rust: eerst die afmaken. Vangnet: is het live-scherm
        // er niet (meer), speel de tweede helft dan zonder wijzigingen af.
        if(this._pendingMatch) {
            const liveVisible = !!document.querySelector('.live-box') || (UI.modalQueue || []).some(m => m.liveMatch);
            if(!liveVisible) this.finishPlayerMatch({});
            return;
        }
        // Rustbeslissingen alleen als de speler zelf op 'spelen' drukt (niet in tests/automatisch)
        this._interactive = !!opts.interactive && Store.state.ui.halftimeChoices !== false;
        // 0. Werkloos? Dan is er niks om te managen tot je een club kiest.
        if(Store.state.manager && Store.state.manager.unemployed) {
            UI.toast("⛔ Zoek eerst een nieuwe club bij Vacatures!");
            return;
        }
        if(!Store.state.team || Store.state.team.length === 0) return;

        // 1. Check of seizoen voorbij is
        if(Store.state.game.day > this.getSeasonLength()) { this.endSeason(); return; }

        // 1.5. Vooraf afgesproken transfers uitvoeren zodra de window opengaat
        this.processPendingDeals();
        
        // 2. Voorbereiding: opstelling repareren (blessures/schorsingen/verkopen)
        //    en teamsterkte berekenen op basis van de opgestelde 11
        Store.state.results = []; 
        // Assistent: training en opstelling overnemen als je dat hebt aangezet
        if(Store.state.training && Store.state.training.auto && !Store.state.training.done) this.runAutoTraining();
        if(Store.state.club.autoLineup) this.autoPickLineup();
        this.validateLineup();
        const me = Store.state.competitions[Store.state.club.division].find(c => c.id === Store.state.club.id);
        if(me) me.strength = this.calculatePlayerTeamStrength();

        let report = { income: 0, expenses: 0, breakdown: [] };

        // 3. CRITICAL CHECK: Hebben we nog wel 11 spelers?
        if(Store.state.team.length < 11) {
            // Noodgreep: vul aan tot 11 met zwakke amateurs zodat de game niet vastloopt
            let added = 0;
            while(Store.state.team.length < 11) {
                const emergency = this.createPlayer(null, 17);
                this.applyStatPenalty(emergency, 20); // Echt zwakke amateurs
                Store.state.team.push(emergency);
                added++;
            }
            this.validateLineup();
            if(me) me.strength = this.calculatePlayerTeamStrength();
            UI.alert("⛔ Te weinig spelers!", `Je had minder dan 11 spelers.<br><br>De club heeft noodgedwongen <strong>${added} amateurspeler(s)</strong> uit de jeugd doorgeschoven. Regel snel versterking!`);
        }

        // Bij beker of Europa kun je je basis sparen: dan speelt de bank die wedstrijd
        const spare = Store.state.club.midweek === 'rest' && this.midweekMatch();
        const savedLineup = spare ? JSON.stringify(Store.state.lineup) : null;
        if(spare) this.pickRestLineup();

        // 4. Bekerwedstrijden (op vaste dagen)
        if(Store.state.cup && Store.state.cup.inTournament) {
            const days = [5, 10, 15, 20];
            if(days.includes(Store.state.game.day)) this.playCupMatch();
        }
        // 4b. Europa Cup (groepsfase en knock-out op vaste dagen)
        this.processEuropeDay();
        // Daarna je eigen elftal weer; blessures, vorm en vermoeidheid van die wedstrijd tellen nu mee
        if(savedLineup) Store.state.lineup = JSON.parse(savedLineup);
        if(Store.state.club.autoLineup) this.autoPickLineup();
        this.validateLineup();
        if(me) me.strength = this.calculatePlayerTeamStrength();

        // 5. Financiën (Salaris & Onderhoud)
        const wages = Store.state.team.reduce((sum, p) => sum + p.wage, 0);
        const f = Store.state.club.facilities;
        const maint = this.getMaintenanceCost('stadium', f.stadium) + this.getMaintenanceCost('training', f.training) + this.getMaintenanceCost('medical', f.medical);
        
        report.expenses = wages + maint;
        report.breakdown.push({txt:"Salarissen & Onderhoud", amt:-(wages+maint)});

        // Sponsors: hoofd-, mouw-, rug- en stadionsponsor + reclameborden (zie sponsorship.js)
        this.processSponsorWeek(report);
        this.processScoutingWeek(report); // weekloon van je scouts
        this.processStaffWeek(report);    // weekloon van je staf
        
        // Schuld: rente over het negatieve saldo
        if(Store.state.club.budget < 0) {
            const interest = Math.round(-Store.state.club.budget * CONFIG.economy.debtInterestPerWeek);
            report.expenses += interest;
            report.breakdown.push({txt:"Rente op schuld", amt:-interest});
        }

        // Budget updaten
        Store.state.club.budget += (report.income - report.expenses);

        // Waarschuw één keer wanneer de club in de rode cijfers belandt
        if(Store.state.club.budget < 0 && !Store.state.club.inDebt) {
            Store.state.club.inDebt = true;
            UI.alert("🔴 Rode cijfers!", `Je club staat <strong>${UTILS.fmtMoney(Store.state.club.budget)}</strong> in het rood.<br><br>
                - Je betaalt elke week <strong>${Math.round(CONFIG.economy.debtInterestPerWeek*100)}% rente</strong> over de schuld.<br>
                - Je hebt een <strong>transferverbod</strong>: je kunt geen spelers kopen.<br>
                - Het bestuur verliest vertrouwen zolang de schuld niet daalt (goede resultaten verzachten dat).<br><br>
                Verkoop spelers of verlaag de salariskosten.`);
        } else if(Store.state.club.budget >= 0 && Store.state.club.inDebt) {
            Store.state.club.inDebt = false;
            this.ensureCareer().stats.debtsCleared++;
            UI.toast("✅ Schulden afgelost — transferverbod opgeheven");
        }

        // 6. Simuleer competities (Div 1 t/m 5) volgens het schema
        // Huidige posities onthouden, zodat de stand kan tonen wie stijgt of daalt
        for(let div = 1; div <= 5; div++) {
            [...(Store.state.competitions[div] || [])].sort((a, b) => b.pts - a.pts || b.gd - a.gd)
                .forEach((t, i) => { t.prevRank = t.played > 0 ? i + 1 : null; });
        }
        for(let div = 1; div <= 5; div++) this.simulateRound(div, report);

        // Rust: toon de eerste helft live en wacht op de keuzes van de speler
        if(this._pendingMatch) {
            this._pendingReport = report;
            const pm = this._pendingMatch;
            const iAmHome = pm.h.id === Store.state.club.id;
            UI.showLiveMatch({ home: pm.h.name, away: pm.a.name, score: pm.first.score, events: pm.first.events, note: '', flow: pm.first.flow, day: Store.state.game.day }, {
                competition: UTILS.getLeagueName(Store.state.club.division),
                stadium: this.getStadiumName(iAmHome ? null : pm.h.name),
                led: this.getLedNames(iAmHome),
                ...this.getLiveMeta(pm.h, pm.a, iAmHome),
                halftime: { resolve: (choice) => this.finishPlayerMatch(choice), info: this.getHalftimeInfo() }
            });
            return;
        }
        this._finishMatchday(report);
    },

    // Tweede deel van de speelronde (na alle wedstrijden)
    _finishMatchday(report, liveShown = false) {
        // 6b. Sponsors: tevredenheid en winstbonussen (prestatiecontracten)
        this.processSponsorResults(report);
        
        // 7. Simuleer transfers: AI-clubs bieden op jouw spelers, AI-clubs handelen
        //    onderling (alleen tijdens de window), en de markt ververst
        this.simulateTransfers();
        this.simulateAITransfers();
        this.checkStarUnrest();
        // Haal 3 willekeurige spelers weg (niet de top-3: de markt is gesorteerd
        // op OVR, dus splice(0,3) gooide elke week de beste spelers eruit)
        for(let i = 0; i < 3 && Store.state.market.length > 0; i++) {
            Store.state.market.splice(Math.floor(Math.random() * Store.state.market.length), 1);
        }
        Store.state.market.push(...this.refreshMarket(3)); 
        Store.state.market.sort((a,b)=>b.ovr-a.ovr);
        
        // 8. Nieuws genereren over deze speelronde
        this.generateNews();

        // 8b. Clubgebeurtenissen en mijlpalen
        this.maybeTriggerEvent();
        this.checkAchievements();

        // 9. Blessures & schorsingen aftellen (na de wedstrijden van deze week)
        Store.state.team.forEach(p => {
            if(p.injuredWeeks > 0) p.injuredWeeks--;
            if(p.suspended > 0) p.suspended--;
        });
        this.recoverSquad(); // conditie: een deel van de vermoeidheid verdwijnt

        // 10. Afronding & Training Reset
        Store.state.finance.lastWeek = { ...report, profit: report.income - report.expenses };
        
        if(Store.state.training) Store.state.training.done = false;
        // Trainingsrust aftellen; wie net getraind heeft, valt uit de trainingsselectie
        Store.state.team.forEach(p => { if(p.trainCooldown > 0) p.trainCooldown--; });
        if(Store.state.training && Store.state.training.selected) {
            Store.state.training.selected = Store.state.training.selected.filter(id => {
                const p = Store.state.team.find(x => x.id === id);
                return p && !(p.trainCooldown > 0);
            });
        }

        this.updateBoardConfidence(); // Vertrouwen bijwerken na alle wedstrijden
        Store.state.game.day++; 
        Store.save(); 
        UI.render(); 

        // 11. LIVE WEDSTRIJD: speel jouw wedstrijd van deze ronde visueel af
        const myMatch = Store.state.results.find(r => r.isYou);
        if(myMatch && !liveShown) {
            const iAmHome = myMatch.home === Store.state.club.name;
            UI.showLiveMatch(myMatch, {
                competition: UTILS.getLeagueName(Store.state.club.division),
                stadium: this.getStadiumName(iAmHome ? null : myMatch.home),
                led: this.getLedNames(iAmHome),
                ...this.getLiveMeta(null, null, iAmHome, myMatch)
            });
        }
        UI.toast(`Ronde ${Store.state.game.day-1} voltooid.`);
    },

    // Extra info voor de live-weergave: welke kant ben jij, tactiek tegenstander, publiek
    getLiveMeta(h, a, iAmHome, entry = null) {
        const club = Store.state.club;
        const oppName = entry ? (iAmHome ? entry.away : entry.home) : (iAmHome ? a : h)?.name;
        let opp = null, oppDiv = club.division;
        Object.entries(Store.state.competitions || {}).forEach(([d, teams]) => {
            const t = (teams || []).find(x => x.name === oppName);
            if(t && !opp) { opp = t; oppDiv = +d; }
        });
        const derby = opp ? this.isDerby(opp.id) : false;
        let crowd = iAmHome
            ? 0.42 + 0.08 * (club.facilities?.stadium || 1) + ((club.morale ?? 60) - 50) / 400 + (5 - club.division) * 0.03
            : 0.5 + (5 - oppDiv) * 0.04;
        if(derby) crowd += 0.3;
        return { mySide: iAmHome ? 'home' : 'away', oppTactic: opp?.style || 'neutral', crowd: Math.max(0.2, Math.min(1, crowd)), derby };
    },

    determineObjective() {
        // Doel relatief aan de rest van je divisie (zie career.js)
        const obj = this.computeObjective();
        Store.state.board.objective = obj.text;
        Store.state.board.objectiveRank = obj.rank;
        Store.state.board.financeObjective = obj.finance;
        // Startvertrouwen: hoger als je vorig seizoen je doelen haalde
        Store.state.board.confidence = this._nextConfidence || 80;
        this._nextConfidence = null;
    },

    updateBoardConfidence() {
        const board = Store.state.board;
        const lastMatch = Store.state.results.find(r => r.isYou);
        if(!lastMatch) return; // Geen wedstrijd gespeeld (bv. vrijgeloot)

        // Kijk naar de HUIDIGE positie in de competitie
        // (kopie zodat we de opgeslagen volgorde niet muteren)
        const table = [...Store.state.competitions[Store.state.club.division]]
            .sort((a,b) => b.pts - a.pts || b.gd - a.gd);
            
        const myRank = table.findIndex(t => t.id === Store.state.club.id) + 1;
        
        const club = Store.state.club;
        const inDebt = club.budget < 0;
        const onTarget = myRank <= board.objectiveRank;
        const margin = board.objectiveRank - myRank; // positief = beter dan de eis

        // 1. Sportief: dit weegt het zwaarst
        let sport;
        if(onTarget) sport = (margin >= 3 || myRank <= 2) ? 3 : 2;
        else sport = (myRank - board.objectiveRank > 5) ? -5 : -2;

        // 2. Financieel: straf naar verhouding van de schuld (in weken salaris),
        //    geen straf als de schuld deze week kleiner werd, en gehalveerd
        //    als je ruim boven de eis presteert.
        let money = 0;
        const prevBudget = typeof board.lastBudget === 'number' ? board.lastBudget : club.budget;
        if(inDebt) {
            const wages = Math.max(1, Store.state.team.reduce((sum, p) => sum + (p.wage || 0), 0));
            const weeks = -club.budget / wages;
            money = weeks > 10 ? -3 : weeks > 4 ? -2 : -1;
            if(club.budget > prevBudget) money = 0;          // je lost af: het bestuur ziet het
            else if(onTarget && margin >= 3) money = Math.ceil(money / 2);
        }
        board.lastBudget = club.budget;
        board.lastSport = sport; board.lastMoney = money;

        let next = board.confidence + sport + money;
        // Wie op koers ligt, wordt niet om geld alleen ontslagen
        if(onTarget) next = Math.max(next, Math.min(board.confidence, 35));
        board.confidence = Math.max(0, Math.min(100, next));

        if(inDebt && money < 0 && board.confidence < 50) {
            UI.toast(onTarget ? "⚠️ Bestuur: sportief top, maar werk de schuld weg!" : "⚠️ Het bestuur eist dat je de schulden wegwerkt!");
        }

        // ONTSLAG: geen game over meer, maar het einde van dit dienstverband
        if(board.confidence <= 0) {
            this.getSacked();
        }
    },

    // --- MANAGERSCARRIÈRE & VACATUREMARKT ---

    reputationLabel(rep) {
        if(rep >= 80) return "Legendarische manager";
        if(rep >= 60) return "Gerenommeerd manager";
        if(rep >= 40) return "Gewaardeerd manager";
        if(rep >= 20) return "Aankomend talent";
        return "Onbekende naam";
    },

    adjustReputation(delta) {
        const m = Store.state.manager;
        m.reputation = Math.max(0, Math.min(100, Math.round(m.reputation + delta)));
    },

    // Ontslagen: het bestuur heeft er genoeg van. De club gaat door met een
    // AI-selectie (jouw huidige spelers, lichtgewicht gemaakt) en jij komt
    // op de vacaturemarkt terecht — geen permanente game over meer.
    getSacked() {
        const div = Store.state.club.division;
        const table = [...Store.state.competitions[div]].sort((a,b) => b.pts - a.pts || b.gd - a.gd);
        const myPos = table.findIndex(t => t.id === Store.state.club.id);

        // Snapshot voor de Hall of Fame: waar stond je toen je ontslagen werd
        if(!Store.state.history) Store.state.history = [];
        Store.state.history.push({
            season: Store.state.game.season,
            division: div,
            teamName: Store.state.club.name,
            rank: myPos > -1 ? myPos + 1 : table.length,
            points: myPos > -1 ? table[myPos].pts : 0,
            result: "Ontslagen",
            cup: "-"
        });

        this.adjustReputation(-8);

        // De club blijft bestaan onder AI-controle met jouw huidige selectie
        const myTeamEntry = Store.state.competitions[div].find(t => t.id === Store.state.club.id);
        if(myTeamEntry) {
            myTeamEntry.squad = this.downgradeToAISquad(Store.state.team);
            this.recalcTeamStrength(myTeamEntry);
        }

        // Jij hebt nu geen club meer
        Store.state.team = [];
        Store.state.lineup = null;
        Store.state.transferList = [];
        Store.state.incomingOffers = [];
        Store.state.pendingSignings = [];
        Store.state.pendingSales = [];
        Store.state.manager.unemployed = true;
        Store.state.manager.browsing = false;
        this.generateJobOffers();

        Store.state.ui.currentTab = 'jobmarket';
        Store.save();
        UI.render();
        UI.alert(
            "😤 Ontslagen!",
            `Het bestuur van <strong>${myTeamEntry ? myTeamEntry.name : Store.state.club.name}</strong> heeft geen vertrouwen meer in je.<br>Je doelstelling (<strong>${Store.state.board.objective}</strong>) is uit zicht.<br><br>Je bent per direct op straat gezet. Bekijk de vacatures om je carrière voort te zetten.`
        );
    },

    // Bouw 3-4 vacatures op basis van je reputatie (hoge reputatie = kans op
    // een club in een hogere divisie).
    generateJobOffers() {
        const rep = Store.state.manager.reputation;
        let divPool;
        if(rep >= 70) divPool = [1, 2, 3];
        else if(rep >= 45) divPool = [2, 3, 4];
        else if(rep >= 20) divPool = [3, 4, 5];
        else divPool = [4, 5];

        let candidates = [];
        divPool.forEach(d => {
            (Store.state.competitions[d] || []).forEach(t => {
                if(t.id !== Store.state.club.id && !this.isYouthTeam(t.name) && t.squad) {
                    candidates.push({ id: t.id, name: t.name, division: d });
                }
            });
        });

        // Shuffle en pak er 4 (of minder als er niet genoeg zijn)
        candidates.sort(() => 0.5 - Math.random());
        Store.state.manager.jobOffers = candidates.slice(0, 4);
    },

    // Startbudget dat hoort bij het niveau van een club
    jobStartBudget(division) {
        const table = { 1: 900000, 2: 500000, 3: 250000, 4: 130000, 5: 80000 };
        return table[division] || 80000;
    },

    // Vrijwillig rondkijken naar een andere club, zonder ontslagen te worden
    browseJobs() {
        if(Store.state.manager.unemployed) return;
        this.generateJobOffers();
        Store.state.manager.browsing = true;
        Store.state.ui.currentTab = 'jobmarket';
        Store.save();
        UI.render();
    },

    cancelBrowsing() {
        Store.state.manager.browsing = false;
        Store.state.manager.jobOffers = [];
        Store.state.ui.currentTab = 'dashboard';
        Store.save();
        UI.render();
    },

    // Neem een vacature aan: hydrateer de selectie van die club en word de nieuwe manager.
    acceptJobOffer(clubId) {
        let target = null, targetDiv = null;
        for(let d = 1; d <= 5; d++) {
            const t = (Store.state.competitions[d] || []).find(x => x.id === clubId);
            if(t) { target = t; targetDiv = d; break; }
        }
        if(!target || !target.squad) {
            UI.toast("Deze vacature is niet meer beschikbaar.");
            Store.state.manager.jobOffers = (Store.state.manager.jobOffers || []).filter(o => o.id !== clubId);
            Store.save(); UI.render();
            return;
        }

        // Als je nog ergens anders in dienst was (vrijwillig vertrek), laat die club
        // met een AI-selectie achter voordat je vertrekt.
        if(Store.state.team && Store.state.team.length > 0 && Store.state.club.id !== target.id) {
            const oldDiv = Store.state.club.division;
            const oldEntry = Store.state.competitions[oldDiv] ? Store.state.competitions[oldDiv].find(t => t.id === Store.state.club.id) : null;
            if(oldEntry) {
                oldEntry.squad = this.downgradeToAISquad(Store.state.team);
                this.recalcTeamStrength(oldEntry);
            }
        }

        // Neem de nieuwe club over
        Store.state.team = target.squad.map(p => this.hydrateAIPlayer(p));
        // Nieuwe club: staf en lopende huurdeals blijven bij de oude club
        Store.state.staff = {}; Store.state.staffMarket = null; Store.state.loanedOut = []; Store.state.sellOn = [];
        Store.state.club.id = target.id;
        Store.state.club.name = target.name;
        Store.state.club.division = targetDiv;
        Store.state.club.budget = this.jobStartBudget(targetDiv);
        Store.state.club.inDebt = false;
        Store.state.club.morale = 60;
        Store.state.club.rivalId = null;
        Store.state.club.facilities = { stadium: 1, training: 1, medical: 1 };
        Store.state.club.tactic = "neutral";
        this.resetSponsors(); // alle sponsorplekken en reclameborden opnieuw
        Store.state.club.scouts = { nl: true }; Store.state.club.scoutedPlayers = []; // scoutingnetwerk hoort bij de club

        Store.state.transferList = [];
        Store.state.incomingOffers = [];
        Store.state.pendingSignings = [];
        Store.state.pendingSales = [];
        Store.state.youthAcademy = [];
        Store.state.training = { selected: [], done: false };
        // Uitslagen van je vorige club horen niet bij de nieuwe (schema/vorm klopte anders niet)
        Store.state.seasonResults = [];

        // Beker: je neemt de bekerstatus van je oude club niet mee. De nieuwe club (Div 1-3)
        // doet alleen mee als de eerste bekerronde (speeldag 5) nog niet gespeeld is.
        const canJoinCup = targetDiv <= 3 && Store.state.game.day <= 5;
        Store.state.cup = {
            active: targetDiv <= 3,
            inTournament: canJoinCup,
            nextRound: canJoinCup ? 5 : 0,
            history: []
        };

        Store.state.board.confidence = 80;
        this.autoPickLineup();
        this.determineObjective();
        this.assignRival(true);
        this.snapshotSeasonStart();
        const car = this.ensureCareer();
        if(!car.clubs.includes(target.name)) car.clubs.push(target.name);
        // Een half seizoen bij een nieuwe club telt niet als 'ongeslagen seizoen'
        if(Store.state.game.day > 1) car.seasonLosses = Math.max(1, car.seasonLosses);
        this.checkAchievements();

        Store.state.ui.viewDivision = targetDiv;
        Store.state.manager.unemployed = false;
        Store.state.manager.browsing = false;
        Store.state.manager.jobOffers = [];
        Store.state.ui.currentTab = 'dashboard';

        Store.save();
        UI.render();
        UI.alert("🤝 Welkom!", `Je bent aangesteld als manager van <strong>${target.name}</strong> (Divisie ${targetDiv}).<br><br>Startbudget: <strong>${UTILS.fmtMoney(Store.state.club.budget)}</strong>.<br>Succes!`);
    },

simulateRound(divNr, report) {
        const teams = Store.state.competitions[divNr];
        const rounds = Store.state.schedules ? Store.state.schedules[divNr] : null;
        if(!teams || !rounds) return; 
        
        const roundIdx = Store.state.game.day - 1;
        if(roundIdx < 0 || roundIdx >= rounds.length) return;
        
        const byId = {};
        teams.forEach(t => byId[t.id] = t);

        rounds[roundIdx].forEach(m => {
            const h = byId[m.h], a = byId[m.a];
            if(!h || !a) return;
            
            if(h.id === Store.state.club.id) {
                // Ticket inkomsten (alleen bij thuiswedstrijden)
                // Schaalt met divisie (meer publiek) en stadionniveau
                let inc = this.getTicketIncomeEstimate(Store.state.club.division, Store.state.club.facilities.stadium);
                if(this.isDerby(a.id)) inc *= 2; // derby: uitverkocht stadion
                Store.state.club.budget += inc;
                if(report) { report.income += inc; report.breakdown.push({txt:"Tickets", amt:inc}); }
            }

            const mine = h.id === Store.state.club.id || a.id === Store.state.club.id;
            // Rustbeslissingen: speel alleen de eerste helft; de rest volgt na jouw keuzes
            if(mine && this._interactive) {
                this._pendingMatch = { h, a, first: this.playMatch(h, a, { endBlock: 40 }) };
                return;
            }

            const matchData = this.playMatch(h, a);
            if(mine) this._recordPlayerMatch(h, a, matchData);
            this.applyResult(h, a, matchData);
        });
    },

    // Info voor het rustscherm: stand, tactiek, tegenstander, opstelling en bank
    getHalftimeInfo() {
        const pm = this._pendingMatch;
        if(!pm) return null;
        const iAmHome = pm.h.id === Store.state.club.id;
        const opp = iAmHome ? pm.a : pm.h;
        const [hg, ag] = pm.first.score;
        const lineup = this.getLineupPlayers();
        const ids = new Set(lineup.map(p => p.id));
        const hurt = new Set(pm.first.state.hurt || []);
        const bench = Store.state.team.filter(p => !ids.has(p.id) && this.isAvailable(p));
        const info = {
            my: iAmHome ? hg : ag, their: iAmHome ? ag : hg,
            tactic: Store.state.club.tactic, oppStyle: opp.style || null, oppName: opp.name,
            lineup: lineup.map(p => ({ id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, hurt: hurt.has(p.id), cond: Math.max(0, this.condOf(p) - Math.round(this.matchLoad(p) / 2)) })),
            bench: bench.map(p => ({ id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, cond: this.condOf(p) }))
        };
        info.advice = this.assistantAdvice(info);
        return info;
    },

    // Na de rust: keuzes toepassen, tweede helft spelen en de speelronde afronden.
    // choice = { tactic, talk: 'none'|'encourage'|'calm'|'rant', subOut, subIn }
    finishPlayerMatch(choice = {}) {
        const pm = this._pendingMatch;
        if(!pm) return null;
        const iAmHome = pm.h.id === Store.state.club.id;
        const info = this.getHalftimeInfo();
        const notes = [];

        // 1. Tactiek omgooien
        if(choice.tactic && CONFIG.tactics[choice.tactic] && choice.tactic !== Store.state.club.tactic) {
            Store.state.club.tactic = choice.tactic;
            notes.push(`🔄 Na rust: ${CONFIG.tactics[choice.tactic].name}`);
        }

        // 2. Wissel (speler uit de opstelling eruit, bankspeler erin)
        if(choice.subOut && choice.subIn) {
            const l = Store.state.lineup;
            const outP = Store.state.team.find(p => p.id === choice.subOut), inP = Store.state.team.find(p => p.id === choice.subIn);
            if(l && outP && inP && this.isAvailable(inP)) {
                let done = false;
                if(l.gk === outP.id) { l.gk = inP.id; done = true; }
                ['def', 'mid', 'att'].forEach(k => { const i = (l[k] || []).indexOf(outP.id); if(i > -1 && !done) { l[k][i] = inP.id; done = true; } });
                if(done) {
                    this._halftimeSub = { in: inP.id, out: outP.id };
                    notes.push(`🔁 Wissel: ${inP.name} voor ${outP.name}`);
                    pm.first.state.events.push({ min: 46, type: 'sub', side: iAmHome ? 'home' : 'away', text: `🔁 46' Wissel: ${inP.name} komt in de ploeg voor ${outP.name}` });
                }
            }
        }
        // Sterkte opnieuw berekenen (wissel/tactiek)
        const me = iAmHome ? pm.h : pm.a;
        me.strength = this.calculatePlayerTeamStrength();

        // 3. Peptalk
        let myBonus = 0, myDefBonus = 0, talkText = '';
        const diff = info ? info.my - info.their : 0;
        if(choice.talk === 'encourage') { myBonus = diff > 0 ? 1 : 3; talkText = '💬 Aanmoedigen: de spelers gaan er vol voor'; }
        else if(choice.talk === 'calm') { myDefBonus = 0.025; myBonus = -1; talkText = '💬 Rustig blijven: compact en geconcentreerd'; }
        else if(choice.talk === 'rant') {
            if(Math.random() < 0.55) { myBonus = 5; talkText = '💬 Uitbrander: de spelers zijn op scherp gezet!'; }
            else { myBonus = -3; Store.state.club.morale = Math.max(0, (Store.state.club.morale ?? 60) - 5); talkText = '💬 Uitbrander viel verkeerd: de spelers laten de koppies hangen'; }
        }
        if(talkText) notes.push(talkText);

        // 4. Tweede helft
        const full = this.playMatch(pm.h, pm.a, { startBlock: 50, state: pm.first.state, myBonus, myDefBonus });
        full.note = [full.note, ...notes].filter(Boolean).join(' · ');
        this._pendingMatch = null;
        const entry = this._recordPlayerMatch(pm.h, pm.a, full);
        this.applyResult(pm.h, pm.a, full);

        // 5. Rest van de speelronde
        const report = this._pendingReport; this._pendingReport = null;
        this._interactive = false;
        this._finishMatchday(report, true);
        return entry;
    },

    // Jouw wedstrijd vastleggen: uitslagen, vorm/moraal, carrière, derby
    _recordPlayerMatch(h, a, matchData) {
            {
                const entry = {
                    day: Store.state.game.day,
                    home: h.name, 
                    away: a.name, 
                    score: matchData.score, 
                    events: matchData.events,
                    note: matchData.note,
                    flow: matchData.flow,
                    isYou: true
                };
                Store.state.results.push(entry);
                if(!Store.state.seasonResults) Store.state.seasonResults = [];
                Store.state.seasonResults.push(entry);

                const iAmHome = h.id === Store.state.club.id;
                const [gh, ga] = matchData.score;
                const derby = this.isDerby((iAmHome ? a : h).id);
                if(derby) entry.derby = true;
                this.updateFormAndMorale(iAmHome ? gh : ga, iAmHome ? ga : gh, (iAmHome ? a : h).strength, matchData.events, { derby, comp: 'Competitie', oppName: (iAmHome ? a : h).name });
                return entry;
            }
    },

simulateTransfers() {
        // AI-clubs mogen het hele jaar door bieden op jouw spelers (net als in het echt,
        // onderhandelingen starten ruim voor de window). Buiten de window blijft een
        // geaccepteerd bod 'pending' tot de window opengaat (zie processPendingDeals/acceptOffer).
        const windowOpen = this.isTransferWindowOpen();
        const chanceMultiplier = windowOpen ? 1 : 0.4;

        Store.state.team.forEach(p => {
            if(this.hasPendingSale(p.id) || p.loan) return; // al verkocht of huurling
            let chance = (Store.state.transferList.includes(p.id) ? 0.25 : (p.ovr > 75 ? 0.02 : 0)) * chanceMultiplier;
            if(Math.random() < chance) {
                const existing = Store.state.incomingOffers.find(o => o.playerId === p.id);
                if(existing) return;
                let allAIClubs = [];
                for(let d=1; d<=5; d++) if(Store.state.competitions[d]) allAIClubs.push(...Store.state.competitions[d].filter(c => c.id !== Store.state.club.id));
                if(allAIClubs.length === 0) return; 
                const buyer = UTILS.choice(allAIClubs);
                const factor = 0.9 + (Math.random() * 0.4);
                const amount = Math.round(p.value * factor);
                Store.state.incomingOffers.push({ id: UTILS.rid(), playerId: p.id, playerName: p.name, club: buyer.name, amount: amount });
                UI.toast(`📩 Bod van ${buyer.name} op ${p.name}!`);
            }
        });
    },

generateNews() {
        const s = Store.state;
        if(!Array.isArray(s.news)) s.news = [];
        let articles = [];

        // A. Nieuws uit JOUW divisie (echte uitslagen)
        s.results.forEach(r => {
            const diff = Math.abs(r.score[0] - r.score[1]);
            const total = r.score[0] + r.score[1];
            
            // Grote uitslag (verschil > 3)
            if(diff >= 3) {
                const winner = r.score[0] > r.score[1] ? r.home : r.away;
                const loser = r.score[0] > r.score[1] ? r.away : r.home;
                const txt = UTILS.choice(CONFIG.newsTemplates.bigWin).replace('[WINNER]', winner).replace('[LOSER]', loser);
                articles.push({ type:'match', text: txt, club: winner, important: true });
            }
            // Doelpuntrijk gelijkspel
            else if(r.score[0] === r.score[1] && total >= 4) {
                const txt = UTILS.choice(CONFIG.newsTemplates.draw).replace('[HOME]', r.home).replace('[AWAY]', r.away);
                articles.push({ type:'match', text: txt, club: r.home });
            }
        });

        // B. Willekeurig nieuws uit topdivisies (Sfeer)
        if(Math.random() < 0.5) {
            const topClubs = CONFIG.realLeagues[1]; // Eredivisie
            const c1 = UTILS.choice(topClubs);
            const c2 = UTILS.choice(topClubs);
            if(c1 !== c2) {
                const txt = `Gerucht: ${c1} heeft interesse in sterspeler van ${c2}.`;
                articles.push({ type:'rumor', text: txt, club: c1 });
            }
        }

        // C. Transfernieuws (sfeer)
        if(Math.random() < 0.3) {
            const names = ["Jansen", "de Jong", "Silva", "Bakker", "Santos"];
            const clubs = CONFIG.realLeagues[1];
            const txt = UTILS.choice(CONFIG.newsTemplates.transfer)
                .replace('[PLAYER]', UTILS.choice(names))
                .replace('[CLUB]', UTILS.choice(clubs));
            articles.push({ type:'transfer', text: txt, club: UTILS.choice(clubs) });
        }

        // D. Club specifiek nieuws (Jij)
        if(s.club.budget < 50000) {
            articles.push({ type:'finance', text: `Zorgen over financiën bij ${s.club.name}.`, club: s.club.name });
        }

        // Voeg toe aan store (Bovenin, nieuwste eerst), max 25 berichten
        const newsItems = articles.map(a => ({ 
            id: UTILS.rid(), 
            week: s.game.day, 
            ...a 
        }));
        
        s.news = [...newsItems, ...s.news].slice(0, 25);
    },

    // Hulpfunctie: Kies een doelpuntenmaker op basis van aanvalskracht.
    // Werkt zowel met volledige spelers (att/def/spd) als lichte AI-selecties
    // (alleen ovr) — geeft altijd {id, name} terug zodat we topscorers kunnen bijhouden.
    pickScorer(team) {
        const fallback = () => { const n = UTILS.genName(); return { id: null, name: n.split(" ")[1] }; };
        if(!team || team.length === 0) return fallback();
        
        let candidates = [];
        team.forEach(p => {
            if(p.pos === "K") return; // Keepers scoren niet
            // Gewicht: Aanvallers tellen zwaarder mee. 'att' voor volledige spelers,
            // anders 'ovr' als benadering voor lichte AI-selecties.
            let weight = Math.max(1, p.att !== undefined ? p.att : p.ovr);
            if(["SP", "RB", "LB"].includes(p.pos)) weight *= 3;
            if(["CAM", "CM"].includes(p.pos)) weight *= 2;
            
            candidates.push({ id: p.id, name: p.name, weight: weight });
        });
        if(candidates.length === 0) return fallback();

        // Totale 'score-kans' massa
        const totalWeight = candidates.reduce((sum, c) => sum + c.weight, 0);
        let random = Math.random() * totalWeight;
        
        for(const c of candidates) {
            if(random < c.weight) return c;
            random -= c.weight;
        }
        return candidates[0]; // Fallback
    },

    // --- TRAINING LOGIC ---
    toggleTrainingSelect(id) {
        if(!Store.state.training) Store.state.training = { selected: [], done: false };
        if(Store.state.training.done) return UI.toast("Training voor deze week is al gedaan!");
        
        const lvl = Store.state.club.facilities.training;
        const maxSlots = this.getTrainingSlots(lvl);

        const player = Store.state.team.find(p => p.id === id);
        if(player && player.injuredWeeks > 0) return UI.toast("Geblesseerde spelers kunnen niet trainen!");
        if(player && player.trainCooldown > 0 && !Store.state.training.selected.includes(id)) {
            return UI.toast(`${player.name} heeft vorige week getraind. Volgende week weer!`);
        }

        const sel = Store.state.training.selected;
        if(sel.includes(id)) {
            // Deselecteer
            Store.state.training.selected = sel.filter(x => x !== id);
        } else {
            // Selecteer (met variabele max)
            if(sel.length >= maxSlots) return UI.toast(`Max ${maxSlots} spelers selecteren op dit niveau!`);
            sel.push(id);
        }
        Store.save();
        UI.render(); 
    },

    // Kan deze speler nu trainen én nog beter worden?
    canTrain(p) {
        return !(p.injuredWeeks > 0) && !(p.trainCooldown > 0) && !p.loan && !this.hasPendingSale(p.id) && (p.potential ?? p.ovr) > p.ovr;
    },

    // De assistent vult de trainingsgroep: jouw keuze blijft staan, daarna jong talent met de meeste groeiruimte
    assistantTrainingPick() {
        const t = Store.state.training;
        const slots = this.getTrainingSlots(Store.state.club.facilities.training);
        const chance = p => p.age <= 21 ? 3 : p.age <= 25 ? 2 : p.age <= 29 ? 1 : 0;
        const pool = Store.state.team.filter(p => this.canTrain(p) && !t.selected.includes(p.id))
            .sort((a, b) => chance(b) - chance(a) || (b.potential - b.ovr) - (a.potential - a.ovr));
        t.selected = [...t.selected, ...pool.map(p => p.id)].slice(0, slots);
        return t.selected;
    },

    letAssistantPick() {
        const t = Store.state.training;
        if(!t || t.done) return UI.toast("Training voor deze week is al gedaan!");
        const before = t.selected.length;
        if(this.assistantTrainingPick().length === before) UI.toast(before ? "De trainingsgroep is al compleet." : "Niemand heeft nu baat bij training.");
        Store.save(); UI.render();
    },

    setAutoTraining(on) {
        if(!Store.state.training) Store.state.training = { selected: [], done: false };
        Store.state.training.auto = !!on;
        Store.save(); UI.render();
        UI.toast(on ? 'Je assistent traint voortaan elke speelronde' : 'Je regelt de training weer zelf');
    },

    // Elke speelronde automatisch, zonder melding; het resultaat staat op het overzicht en bij Training
    runAutoTraining() {
        if(this.assistantTrainingPick().length === 0) return;
        this._trainSelected(true);
    },

    executeTraining() {
        const t = Store.state.training;
        if(!t || t.done) return;
        if(t.selected.length === 0) return UI.toast("Selecteer eerst spelers.");
        const report = this._trainSelected(false);
        Store.save();
        UI.render();
        UI.alert("💪 Training voltooid!", `Resultaten:<br>- ${report.join("<br>- ")}`);
    },

    _trainSelected(auto) {
        const t = Store.state.training;
        const lvl = Store.state.club.facilities.training;
        let report = [];

        t.selected.forEach(pid => {
            const p = Store.state.team.find(x => x.id === pid);
            if(p) {
                if(p.potential === undefined) this.assignPotential(p);
                // Na een training slaat een speler een week over (kan pas over 2 speelrondes weer)
                p.trainCooldown = 2;

                const { min, max } = this.getTrainingGrowthRange(lvl);
                let growth = 0;
                // Elk groeipunt is een kans die afneemt met de leeftijd
                // Assistent-trainer: meer kans per groeipunt; keeperstrainer: extra kansen voor keepers
                const ageFactor = Math.min(0.9, (p.age <= 21 ? 0.7 : p.age <= 25 ? 0.5 : p.age <= 29 ? 0.3 : 0.15) * (1 + this.staffQ('assistant') * 0.15));
                const rolls = Math.floor(Math.random() * (max - min + 1)) + min + (p.pos === 'K' ? Math.round(this.staffQ('gk') * 2) : 0);
                for(let i = 0; i < rolls; i++) if(Math.random() < ageFactor) growth++;
                // Nooit boven het (verborgen) potentieel uit
                const room = Math.max(0, p.potential - p.ovr);
                if(room <= 8) growth = Math.min(growth, 1); // de laatste stappen naar het plafond gaan moeizaam
                growth = Math.min(growth, room);

                if(room === 0) {
                    report.push(`${p.name} (+0, zit aan zijn plafond)`);
                } else if(growth > 0) {
                    // Update stats
                    p.att = Math.min(99, p.att + growth);
                    p.def = Math.min(99, p.def + growth);
                    p.spd = Math.min(99, p.spd + growth);
                    this.recalcPlayer(p);
                    
                    report.push(`${p.name} (+${growth})`);
                } else {
                    report.push(`${p.name} (+0)`);
                }
            }
        });

        t.done = true;
        t.last = { season: Store.state.game.season, day: Store.state.game.day, auto, lines: report };
        return report;
    },

    // --- MATCH ENGINE ---
    // Simuleert een wedstrijd per minuut met gestructureerde events
    // ({min, type, side, text}) zodat de live-weergave ze kan afspelen.
    // Blessures en rode kaarten voor JOUW spelers hebben echte gevolgen.
    // opts (voor rustbeslissingen): startBlock/endBlock (10..90), state (stand na de 1e helft),
    // myBonus (extra sterkte voor jouw team), myDefBonus (minder kansen voor de tegenstander)
    playMatch(h, a, opts = {}) {
        const startBlock = opts.startBlock || 10, endBlock = opts.endBlock || 90;
        const isPlayerHome = h.id === Store.state.club.id;
        const isPlayerAway = a.id === Store.state.club.id;
        const playerInvolved = isPlayerHome || isPlayerAway;

        // De opgestelde 11 (voor scorers, blessures en kaarten)
        const myLineup = playerInvolved ? this.getLineupPlayers() : [];

        // Basis sterktes + klein thuisvoordeel voor iedereen
        let hStr = h.strength + 3; 
        let aStr = a.strength;
        
        // Stadion bonus (alleen als de speler thuis speelt)
        if(isPlayerHome) hStr += this.getStadiumMatchBonus(Store.state.club.facilities.stadium);
        // Peptalk in de rust
        if(opts.myBonus) { if(isPlayerHome) hStr += opts.myBonus; else if(isPlayerAway) aStr += opts.myBonus; }
        // Assistent-trainer: betere wedstrijdvoorbereiding
        const prep = playerInvolved ? this.staffQ('assistant') * 2 : 0;
        if(isPlayerHome) hStr += prep; else if(isPlayerAway) aStr += prep;

        // --- TACTIEK: steen-papier-schaar tegen een random AI tactiek ---
        let note = "";
        let myTacConfig = null;
        let counter = 0;
        if(playerInvolved) {
            const myTac = Store.state.club.tactic;
            myTacConfig = CONFIG.tactics[myTac];
            const opp = isPlayerHome ? a : h;
            const aiTac = opp.style || UTILS.choice(Object.keys(CONFIG.tactics));
            const bonus = this.getTacticBonus(myTac, aiTac);
            // Counter: jij krijgt meer kansen en de tegenstander minder (of andersom)
            counter = bonus > 0 ? 1 : bonus < 0 ? -1 : 0;

            if(bonus > 0) note = `✅ Tactische meesterzet! Jouw ${myTacConfig.name} counterde ${CONFIG.tactics[aiTac].name}.`;
            else if(bonus < 0) note = `❌ Tactisch overklast: de tegenstander speelde ${CONFIG.tactics[aiTac].name}.`;
            else note = "⚖️ Tactieken in evenwicht.";
        }

        // Aanvals/verdedigingsbonus van je tactiek beïnvloedt de kansen
        let myAtt = 0, myDef = 0;
        if(myTacConfig) { myAtt = myTacConfig.attBonus; myDef = myTacConfig.defBonus; }

        // Medische staf: lagere blessurekans en kortere uitval
        const medical = Store.state.club.facilities.medical;
        const injuryChance = this.getInjuryChance(medical);
        const riskOf = p => 1 + Math.max(0, CONFIG.condition.fit - this.condOf(p)) / 20;
        const fatigueRisk = myLineup.length ? myLineup.reduce((s, p) => s + riskOf(p), 0) / myLineup.length : 1;

        // --- DE SIMULATIE (9 blokken van 10 minuten; bij rustbeslissingen in twee delen) ---
        const st = opts.state || {};
        let hGoals = st.hGoals || 0;
        let aGoals = st.aGoals || 0;
        let events = [...(st.events || [])];
        const flow = [...(st.flow || [])]; // druk per blok van 10 min (thuisperspectief, 0..1) voor de live-weergave
        
        let hRed = !!st.hRed;
        let aRed = !!st.aRed;
        const alreadyHurt = new Set(st.hurt || []);

        for(let block = startBlock; block <= endBlock; block += 10) {
            // Events krijgen een 'echte' minuut binnen dit blok
            const minute = block - UTILS.rand(0, 9);
            
            // Rood nadeel (Rood = 30% krachtverlies)
            let currH = hRed ? hStr * 0.7 : hStr;
            let currA = aRed ? aStr * 0.7 : aStr;

            // 1. KANS OP GOAL
            const diff = currH - currA;
            let hChance = 0.12 + (diff / 350);
            let aChance = 0.12 - (diff / 350);

            // Tactische counter: +2,5% eigen kans en -1,5% kans tegen per blok (of andersom)
            if(counter !== 0) {
                const mine = 0.025 * counter, theirs = -0.015 * counter;
                if(isPlayerHome) { hChance += mine; aChance += theirs; }
                else { aChance += mine; hChance += theirs; }
            }
            hChance = Math.max(0.02, hChance);
            aChance = Math.max(0.02, aChance);

            // Tactiek: aanvallend = meer eigen kansen, verdedigend = minder kansen tegen
            if(isPlayerHome) { hChance += myAtt / 300; aChance -= myDef / 300; }
            if(isPlayerAway) { aChance += myAtt / 300; hChance -= myDef / 300; }
            // Peptalk 'rustig blijven': tegenstander krijgt minder kansen
            if(opts.myDefBonus) { if(isPlayerHome) aChance -= opts.myDefBonus; else if(isPlayerAway) hChance -= opts.myDefBonus; }
            if(playerInvolved) {
                const hc = Math.max(0.01, hChance), ac = Math.max(0.01, aChance);
                flow[Math.round(block / 10) - 1] = Math.round(hc / (hc + ac) * 100) / 100;
            }

            // Thuis scoort?
            if(Math.random() < hChance) {
                hGoals++;
                const scorer = isPlayerHome ? this.pickScorer(myLineup) : this.pickScorer(h.squad);
                events.push({ min: minute, type: 'goal', side: 'home', text: `⚽ ${minute}' Goal: ${scorer.name}`, scorerId: scorer.id, scorerName: scorer.name });
            }

            // Uit scoort?
            if(Math.random() < aChance) {
                aGoals++;
                const scorer = isPlayerAway ? this.pickScorer(myLineup) : this.pickScorer(a.squad);
                events.push({ min: minute, type: 'goal', side: 'away', text: `⚽ ${minute}' Goal: ${scorer.name}`, scorerId: scorer.id, scorerName: scorer.name });
            }

            // 2. KANS OP ROOD (Zeer klein, maar grote impact)
            if(!hRed && Math.random() < 0.005) { // 0.5% kans per 10 min
                hRed = true;
                let txt = `🟥 ${minute}' Rode kaart (thuisploeg)`;
                if(isPlayerHome && myLineup.length > 0) {
                    const sinner = UTILS.choice(myLineup);
                    sinner.suspended = 2; // wordt na deze week 1 -> mist volgende wedstrijd
                    txt = `🟥 ${minute}' Rode kaart: ${sinner.name} (1 duel geschorst)`;
                }
                events.push({ min: minute, type: 'red', side: 'home', text: txt });
            }
            if(!aRed && Math.random() < 0.005) {
                aRed = true;
                let txt = `🟥 ${minute}' Rode kaart (uitploeg)`;
                if(isPlayerAway && myLineup.length > 0) {
                    const sinner = UTILS.choice(myLineup);
                    sinner.suspended = 2;
                    txt = `🟥 ${minute}' Rode kaart: ${sinner.name} (1 duel geschorst)`;
                }
                events.push({ min: minute, type: 'red', side: isPlayerAway ? 'away' : 'away', text: txt });
            }
            
            // 3. KANS OP BLESSURE (Alleen voor jouw spelers, met echte uitval)
            if(playerInvolved && myLineup.length > 0 && Math.random() < injuryChance * fatigueRisk) {
                const candidates = myLineup.filter(p => !alreadyHurt.has(p.id));
                if(candidates.length > 0) {
                    // Vermoeide spelers lopen meer risico
                    let roll = Math.random() * candidates.reduce((s, p) => s + riskOf(p), 0);
                    const unlucky = candidates.find(p => (roll -= riskOf(p)) <= 0) || candidates[candidates.length - 1];
                    alreadyHurt.add(unlucky.id);
                    // Uitvalduur: 2-6 'ticks' = mist 1 tot 5 wedstrijden; medische staf verkort dit
                    let duration = UTILS.rand(2, 6) - this.getInjuryDurationReduction(medical);
                    duration = Math.max(2, duration);
                    unlucky.injuredWeeks = duration;
                    events.push({ min: minute, type: 'injury', side: isPlayerHome ? 'home' : 'away', text: `🚑 ${minute}' Blessure: ${unlucky.name} (${duration - 1} wk uit de roulatie)` });
                }
            }
        }

        events.sort((x, y) => x.min - y.min);

        return { score: [hGoals, aGoals], events: events, note: note, homeRed: hRed, awayRed: aRed, flow,
                 // stand om na de rust verder te spelen
                 state: { hGoals, aGoals, events, hRed, aRed, hurt: [...alreadyHurt], flow } };
    },

    applyResult(h, a, resultObj) { 
        const [gh, ga] = resultObj.score;
        
        h.played++; a.played++; 
        h.gf+=gh; h.ga+=ga; h.gd=h.gf-h.ga; 
        a.gf+=ga; a.ga+=gh; a.gd=a.gf-a.ga; 
        
        if(gh > ga) { h.won++; h.pts+=3; a.lost++; }
        else if(ga > gh) { a.won++; a.pts+=3; h.lost++; }
        else { h.draw++; h.pts++; a.draw++; a.pts++; } 

        // Vorm (laatste 5) per club voor de competitietabel; nieuw seizoen = opnieuw beginnen
        [[h, gh, ga], [a, ga, gh]].forEach(([t, f, ag]) => {
            if(t.played === 1 || !Array.isArray(t.form)) t.form = [];
            t.form.push(f > ag ? 'W' : f < ag ? 'V' : 'G');
            if(t.form.length > 5) t.form.shift();
        });

        this.recordGoals(resultObj.events, h, a);
    },

endSeason() {
        this._lastSeasonLen = this.getSeasonLength();
        let msg = `Seizoen ${Store.state.game.season} voorbij!<br>`;

        // 0. Speel resterende rondes van divisies met een langer schema uit
        //    (bijv. Div 2 heeft 20 teams = 38 rondes, jouw divisie mogelijk 34)
        for(let d = 1; d <= 5; d++) {
            const rounds = Store.state.schedules ? Store.state.schedules[d] : null;
            const teams = Store.state.competitions[d];
            if(!rounds || !teams) continue;
            
            const byId = {};
            teams.forEach(t => byId[t.id] = t);
            
            for(let r = Store.state.game.day - 1; r < rounds.length; r++) {
                rounds[r].forEach(m => {
                    const h = byId[m.h], a = byId[m.a];
                    if(!h || !a) return;
                    this.applyResult(h, a, this.playMatch(h, a));
                });
            }
        }
        
        // 1. Bepaal wie verhuist (promotie/degradatie)
        let moves = [];
        
        // Loop door elke divisie om promotie/degradatie te bepalen
        for(let d=1; d<=5; d++) {
            // Sorteer de tabel van deze divisie
            let table = [...Store.state.competitions[d]].sort((a,b) => {
                if (b.pts !== a.pts) return b.pts - a.pts; // Meeste punten
                return b.gd - a.gd; // Beter doelsaldo
            });

            // --- JOUW CLUB CHECK ---
            // Dit blok regelt geld en historie. Dit mag ALLEEN gebeuren voor jouw divisie.
            const myPos = table.findIndex(x => x.id === Store.state.club.id);
            if(myPos > -1) {
                const prize = CONFIG.prizePerPlace[d] * (table.length - myPos);
                Store.state.club.budget += prize;
                msg += `<br>Je bent geëindigd op plek <strong>${myPos + 1}</strong> in Divisie ${d}.<br>Bonus: <strong>${UTILS.fmtMoney(prize)}</strong><br>`;
                
                // --- HALL OF FAME UPDATE ---
                if(!Store.state.history) Store.state.history = [];
                
                // 1. Bepaal resultaat tekst (resTxt)
                let resTxt = "Handhaving";
                if(myPos === 0) resTxt = "Kampioen";
                else if(d > 1 && myPos < 2) resTxt = "Promotie"; // Top 2
                if(d < 5 && myPos >= table.length - 2) resTxt = "Degradatie"; // Laatste 2

                // 2. Beker check
                const cupWin = Store.state.cup.history.find(h => h.round === "FINALE" && h.win === true);
                const cupResult = cupWin ? "🏆 Winnaar" : "Geen";

                Store.state.history.push({
                    season: Store.state.game.season,
                    division: d,
                    teamName: Store.state.club.name,
                    rank: myPos + 1,
                    points: table[myPos].pts,
                    result: resTxt,
                    cup: cupResult,
                    europe: this.europeSeasonResult()
                });

                // Europa Cup volgend seizoen: top 4 van de Eredivisie of bekerwinnaar
                if(d === 1 && myPos < 4) this.qualifyForEurope(`${myPos + 1}e in de Eredivisie`);
                else if(cupWin) this.qualifyForEurope('winnaar KNVB Beker');
                // Prijzenkast en clubrecords
                this.recordSeasonForClub({ division: d, rank: myPos + 1, result: resTxt, cupWin: !!cupWin, europe: Store.state.history[Store.state.history.length - 1].europe, points: table[myPos].pts });

                // 2b. Bestuursdoelen evalueren en carrièrestatistieken bijwerken
                const evalRes = this.evaluateObjectives(myPos + 1);
                msg += `<br>${evalRes.txt}`;
                Store.state.history[Store.state.history.length - 1].objective = evalRes.metRank;
                const car = this.ensureCareer();
                car.stats.seasons++;
                if(resTxt === "Kampioen") { car.stats.titles++; if(d === 1) car.stats.div1Titles++; }
                if(car.seasonLosses === 0 && table[myPos].played > 0) car.stats.unbeatenSeasons++;
                car.seasonLosses = 0;

                // 3. Reputatie bijwerken op basis van het seizoensresultaat
                if(resTxt === "Kampioen") this.adjustReputation(10);
                else if(resTxt === "Promotie") this.adjustReputation(5);
                else if(resTxt === "Degradatie") this.adjustReputation(-4);
                if(cupWin) this.adjustReputation(8);

                // 4. Team van het Seizoen voor jouw divisie (voor het seizoensrapport)
                this._teamOfTheSeasonMsg = this.buildTeamOfTheSeason(d);
            }

            // --- BEPAAL AI & SPELER VERHUIZINGEN ---
            
            // PROMOTIE LOGICA
            if(d > 1) {
                let promotionSlots = 2; // Top 2 promoveert
                let promotedCount = 0;
                
                for(let i=0; i<table.length; i++) {
                    const t = table[i];
                    if(promotedCount >= promotionSlots) break;

                    // Jong teams mogen NIET promoveren naar Eredivisie (Div 1)
                    if(d === 2 && this.isYouthTeam(t.name)) {
                        continue; 
                    }
                    
                    moves.push({ team: t, from: d, to: d - 1 });
                    promotedCount++;
                }
            }
            
            // DEGRADATIE LOGICA (Bodem 2 zakt)
            if(d < 5) {
                const degradanten = table.slice(table.length - 2);
                degradanten.forEach(t => moves.push({ team: t, from: d, to: d + 1 }));
            }
        }

        // 2. Voer de verhuizingen uit
        let newComps = {};
        for(let d=1; d<=5; d++) newComps[d] = [];

        // Eerst iedereen in de nieuwe bakjes stoppen
        for(let d=1; d<=5; d++) {
            Store.state.competitions[d].forEach(team => {
                // Check of dit team gaat verhuizen
                const move = moves.find(m => m.team.id === team.id);
                const targetDiv = move ? move.to : d; // Zo niet, blijf in 'd'
                
                // Reset stats voor nieuwe seizoen
                team.pts=0; team.played=0; team.won=0; team.draw=0; team.lost=0; team.gf=0; team.ga=0; team.gd=0;
                
                // Als team jij bent, update je state
                if(team.id === Store.state.club.id) {
                    Store.state.club.division = targetDiv;
                }

                newComps[targetDiv].push(team);
            });
        }

        // 3. Update de globale state
        Store.state.competitions = newComps;
        
        // Berichtgeving bouwen
        const lastHist = Store.state.history[Store.state.history.length-1];
        const oldDiv = lastHist ? lastHist.division : 5; 
        const newDiv = Store.state.club.division;
        
        if(newDiv < oldDiv) {
            msg += "🎉 <strong>GEPROMOVEERD!</strong> Welkom in Divisie " + newDiv;
            this.ensureCareer().stats.promotions++;
            this.boostSponsorSatisfaction(10);
            const promoBonus = this.paySponsorBonus('promotion');
            if(promoBonus > 0) msg += `<br>💶 Promotiebonus van je sponsors: <strong>${UTILS.fmtMoney(promoBonus)}</strong>`;
        }
        else if(newDiv > oldDiv) msg += "😞 <strong>GEDEGRADEERD...</strong> Succes in Divisie " + newDiv;
        else msg += "Je blijft in Divisie " + newDiv;

        // 3b. Seizoensawards (voordat de tellers resetten): Gouden Schoen + Team van het Seizoen
        if(Store.state.topScorers) {
            const scorers = Object.values(Store.state.topScorers).sort((a,b) => b.goals - a.goals);
            if(scorers.length > 0) {
                const overall = scorers[0];
                msg += `<br><br>👟 <strong>Gouden Schoen:</strong> ${overall.name} (${overall.club}, Divisie ${overall.division}) — ${overall.goals} goals`;

                const myDivTop = scorers.find(s => s.division === Store.state.club.division);
                if(myDivTop && myDivTop !== overall) {
                    msg += `<br>⚽ <strong>Topscorer jouw divisie:</strong> ${myDivTop.name} (${myDivTop.club}) — ${myDivTop.goals} goals`;
                }
            }
        }
        // 3c-bis. Seizoensoverzicht (voordat topscorers en uitslagen worden gewist)
        const review = this.buildSeasonReview();
        if(review && Store.state.history && Store.state.history.length) Store.state.history[Store.state.history.length - 1].review = review;

        Store.state.topScorers = {};

        if(this._teamOfTheSeasonMsg) {
            msg += this._teamOfTheSeasonMsg;
            this._teamOfTheSeasonMsg = null;
        }

        // 3c. AI-selecties ontwikkelen: ouder worden, groeien/verzwakken, pensioen
        this.developAISquads();

        // 4. Overige resets
        Store.state.game.season++;
        Store.state.game.day = 1;
        Store.state.transferList = []; 
        Store.state.incomingOffers = [];
        Store.state.seasonResults = [];
        Store.state.results = [];

        // 3d. Huurlingen terug, verhuurde spelers terug; staf: contracten en nieuwe kandidaten
        const loanLines = this.processLoansSeasonEnd(this._lastSeasonLen || 34);
        if(loanLines.length) msg += `<br><br>🔁 <strong>Huurperiodes afgelopen:</strong><br>- ${loanLines.join('<br>- ')}`;
        const staffGone = this.processStaffSeason();
        if(staffGone.length) msg += `<br><br>👔 <strong>Staf vertrokken (contract afgelopen):</strong> ${staffGone.join(', ')}`;

        // 4a. Spelerontwikkeling voor je eigen selectie: leeftijd, groei/verval, pensioen
        let retiring = [];
        let growthReport = [];
        const bloomers = [], stallers = [];
        Store.state.team.forEach(p => {
            p.age++;
            p.injuredWeeks = 0;
            p.suspended = 0;
            p.cond = 100; // zomerstop: iedereen weer fit
            // Al verkochte spelers (wachten op de window) stoppen niet: anders gaat het transferbedrag verloren
            if(!this.hasPendingSale(p.id) && Math.random() < this.retirementChance(p.age)) {
                retiring.push(p);
                return;
            }
            const dev = this.developOwnPlayer(p, this._lastSeasonLen || 34);
            if(dev.delta > 0) growthReport.push({ name: p.name, delta: dev.delta });
            if(dev.note === 'bloom') bloomers.push(p.name);
            if(dev.note === 'stall') stallers.push(p.name);
        });

        if(retiring.length > 0) {
            const retiringIds = retiring.map(p => p.id);
            Store.state.team = Store.state.team.filter(p => !retiringIds.includes(p.id));
            if(Store.state.training && Store.state.training.selected) {
                Store.state.training.selected = Store.state.training.selected.filter(id => !retiringIds.includes(id));
            }
            msg += `<br><br>👋 <strong>Met pensioen:</strong><br>- ${retiring.map(p => `${p.name} (${p.age} jr)`).join("<br>- ")}`;
        }

        if(growthReport.length > 0) {
            growthReport.sort((a,b) => b.delta - a.delta);
            const top = growthReport.slice(0, 3);
            msg += `<br><br>📈 <strong>Grootste ontwikkeling:</strong><br>- ${top.map(g => `${g.name} (+${g.delta})`).join("<br>- ")}`;
        }
        if(bloomers.length) msg += `<br><br>🌟 <strong>Laatbloeier${bloomers.length > 1 ? 's' : ''}:</strong> ${bloomers.join(', ')} ${bloomers.length > 1 ? 'hebben' : 'heeft'} meer in zich dan gedacht.`;
        if(stallers.length) msg += `<br>🐢 <strong>Stagnatie:</strong> ${stallers.join(', ')} lijk${stallers.length > 1 ? 'en' : 't'} minder ver te komen dan verwacht.`;

        // 4a2. JEUGDOPLEIDING: talenten worden ouder en ontwikkelen zich.
        //      Een beter trainingscomplex geeft extra groei. Op 19 jaar zitten ze
        //      in hun laatste jaar; op 20 jaar vertrekken ze als je ze niet doorschuift.
        if(Array.isArray(Store.state.youthAcademy) && Store.state.youthAcademy.length > 0) {
            const tLvl = Store.state.club.facilities.training;
            const grown = [], gone = [];
            Store.state.youthAcademy.forEach(p => {
                p.age++;
                let delta = this.developPlayer(p);
                // Extra groei door de jeugdtrainers (begrensd door het potentieel)
                const room = Math.max(0, p.potential - p.ovr);
                const extra = Math.min(room, UTILS.rand(0, Math.max(0, tLvl - 1)));
                if(extra > 0) {
                    p.att = Math.min(99, p.att + extra); p.def = Math.min(99, p.def + extra); p.spd = Math.min(99, p.spd + extra);
                    this.recalcPlayer(p);
                    delta += extra;
                }
                p.value = 10000; p.wage = 100; // jeugdspelers kosten nog (bijna) niets
                if(delta > 0) grown.push(`${p.name} (+${delta}, nu ${p.ovr})`);
            });
            Store.state.youthAcademy = Store.state.youthAcademy.filter(p => {
                if(p.age >= 20) { gone.push(p.name); return false; }
                return true;
            });
            if(grown.length > 0) msg += `<br><br>🎓 <strong>Jeugdopleiding:</strong><br>- ${grown.join("<br>- ")}`;
            if(gone.length > 0) msg += `<br><br>🚪 <strong>Te oud voor de jeugd, vertrokken:</strong><br>- ${gone.join("<br>- ")}`;
            const lastYear = Store.state.youthAcademy.filter(p => p.age >= 19).map(p => p.name);
            if(lastYear.length > 0) msg += `<br><br>⏳ <strong>Laatste jaar in de jeugd</strong> (schuif ze door of ze vertrekken): ${lastYear.join(", ")}`;
        }

        // 4b. CONTRACTEN: elk seizoen telt af; spelers zonder contract vertrekken
        //     Al verkochte spelers blijven tot de window opengaat, zodat de koper ze krijgt en jij het geld.
        Store.state.team.forEach(p => {
            p.contractYears--;
            if(p.contractYears <= 0 && this.hasPendingSale(p.id)) p.contractYears = 1;
        });
        const leaving = Store.state.team.filter(p => p.contractYears <= 0);
        if(leaving.length > 0) {
            const leavingIds = leaving.map(p => p.id);
            Store.state.team = Store.state.team.filter(p => p.contractYears > 0);
            if(Store.state.training && Store.state.training.selected) {
                Store.state.training.selected = Store.state.training.selected.filter(id => !leavingIds.includes(id));
            }
            msg += `<br><br>⚠️ <strong>Contract afgelopen — deze spelers vertrekken:</strong><br>- ${leaving.map(p => p.name).join("<br>- ")}`;
        }
        this.validateLineup();
        
        // 5. Nieuw schema voor alle (herschikte) divisies
        this.generateAllSchedules();
        this.assignAIStyles(); // nieuwe speelstijlen voor het nieuwe seizoen
        this.assignRival();    // nieuwe rivaal als je oude in een andere divisie speelt
        // Nieuw seizoen: moraal half terug naar neutraal, vorm op nul
        Store.state.club.morale = Math.round(60 + ((Store.state.club.morale ?? 60) - 60) / 2);
        Store.state.team.forEach(p => { p.form = 0; });
        
        // 6. Update UI en Save
        Store.state.ui.viewDivision = Store.state.club.division;
        this.initCupSeason();
        this.startEuropeSeason();
        this.determineObjective();

        this.snapshotSeasonStart();
        UI.alert(`🏁 Seizoen ${Store.state.game.season - 1} afgelopen`, msg);
        if(review) this.showSeasonReview(review);
        Store.save(); 
        UI.render();
    },
}

// Bestuursdoelen, gebeurtenissen, derby's en mijlpalen (js/career.js)
Object.assign(Engine, CareerMethods);
// Sponsoring 2.0 (js/sponsorship.js) — vervangt de oude shirt/stadion-sponsorfuncties
Object.assign(Engine, SponsorMethods);
// Scoutingnetwerk (js/scouting.js)
Object.assign(Engine, ScoutingMethods);
// Europa Cup (js/europe.js)
Object.assign(Engine, EuropeMethods);
// Clubhistorie: prijzenkast, legendes en records (js/clubhistory.js)
Object.assign(Engine, ClubHistoryMethods);
// Staf (js/staff.js) en de levende transfermarkt (js/market.js)
Object.assign(Engine, StaffMethods);
Object.assign(Engine, MarketMethods);
// Conditie: vermoeidheid, herstel en rouleren (js/condition.js)
Object.assign(Engine, ConditionMethods);
