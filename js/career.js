// Bestuursdoelen, gebeurtenissen, derby's en mijlpalen.
// Deze methodes worden in engine.js aan het Engine-object toegevoegd (Object.assign),
// dus `this` is overal het Engine-object.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';

// --- MIJLPALEN ---
// check(s) krijgt de volledige state en geeft true terug als de mijlpaal behaald is.
export const ACHIEVEMENTS = [
    { id: 'first_win',     icon: '🥇', name: 'Eerste zege',         desc: 'Win je eerste wedstrijd als manager.',            check: s => s.career.stats.wins >= 1 },
    { id: 'wins_50',       icon: '💪', name: '50 overwinningen',    desc: 'Win 50 wedstrijden.',                              check: s => s.career.stats.wins >= 50 },
    { id: 'wins_100',      icon: '💯', name: '100 overwinningen',   desc: 'Win 100 wedstrijden.',                             check: s => s.career.stats.wins >= 100 },
    { id: 'wins_250',      icon: '👑', name: 'Levende legende',     desc: 'Win 250 wedstrijden.',                             check: s => s.career.stats.wins >= 250 },
    { id: 'unbeaten_10',   icon: '🧱', name: 'Onverslaanbaar',      desc: '10 wedstrijden op rij ongeslagen.',                check: s => s.career.stats.bestUnbeaten >= 10 },
    { id: 'big_win',       icon: '💥', name: 'Afstraffing',         desc: 'Win een wedstrijd met 5 doelpunten verschil.',     check: s => s.career.stats.biggestWin >= 5 },
    { id: 'derby_win',     icon: '🔥', name: 'Derbyheld',           desc: 'Win je eerste derby.',                             check: s => s.career.stats.derbyWins >= 1 },
    { id: 'derby_5',       icon: '😈', name: 'Baas van de regio',   desc: 'Win 5 derby\'s.',                                   check: s => s.career.stats.derbyWins >= 5 },
    { id: 'promotion',     icon: '📈', name: 'Omhoog!',             desc: 'Promoveer voor het eerst.',                        check: s => s.career.stats.promotions >= 1 },
    { id: 'champion',      icon: '🏅', name: 'Kampioen',            desc: 'Word kampioen van een divisie.',                   check: s => s.career.stats.titles >= 1 },
    { id: 'eredivisie',    icon: '🏟️', name: 'De top bereikt',      desc: 'Speel in Divisie 1.',                              check: s => s.career.stats.bestDivision === 1 },
    { id: 'landskampioen', icon: '🏆', name: 'Landskampioen',       desc: 'Word kampioen van Divisie 1.',                     check: s => s.career.stats.div1Titles >= 1 },
    { id: 'cup_win',       icon: '🏆', name: 'Bekerwinnaar',        desc: 'Win de KNVB Beker.',                               check: s => s.career.stats.cups >= 1 },
    { id: 'giant_killer',  icon: '🗡️', name: 'Reuzendoder',         desc: 'Win de beker met een club uit Divisie 3.',         check: s => s.career.stats.cupWinFromDiv3 >= 1 },
    { id: 'season_unbeaten', icon: '🛡️', name: 'Ongeslagen seizoen', desc: 'Verlies geen enkele competitiewedstrijd in een seizoen.', check: s => s.career.stats.unbeatenSeasons >= 1 },
    { id: 'youth_star',    icon: '🎓', name: 'Eigen kweek',         desc: 'Een zelf opgeleide speler bereikt OVR 75.',        check: s => (s.team || []).some(p => p.academy && p.ovr >= 75) },
    { id: 'youth_title',   icon: '🏫', name: 'Jeugdkampioen',      desc: 'Word kampioen met een van je jeugdelftallen.',     check: s => (s.career.stats.youthTitles || 0) >= 1 },
    { id: 'millionaire',   icon: '💰', name: 'Miljonair',           desc: 'Heb meer dan € 5.000.000 op de bank.',             check: s => s.club.budget >= 5000000 },
    { id: 'debt_free',     icon: '🧾', name: 'Uit het dal',         desc: 'Werk een schuld helemaal weg.',                    check: s => s.career.stats.debtsCleared >= 1 },
    { id: 'objective_3',   icon: '📋', name: 'Betrouwbare kracht',  desc: 'Haal 3 keer het doel van het bestuur.',            check: s => s.career.stats.objectivesMet >= 3 },
    { id: 'journeyman',    icon: '🧳', name: 'Zwerver',             desc: 'Werk bij 3 verschillende clubs.',                  check: s => (s.career.clubs || []).length >= 3 },
];

export const CareerMethods = {

    // ------------------------------------------------------------------
    // ALGEMEEN
    // ------------------------------------------------------------------
    ensureCareer() {
        const s = Store.state;
        if(!s.career || typeof s.career !== 'object') s.career = {};
        const c = s.career;
        c.stats = Object.assign({
            matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0,
            currentUnbeaten: 0, bestUnbeaten: 0, biggestWin: 0,
            derbies: 0, derbyWins: 0, derbyLosses: 0,
            titles: 0, div1Titles: 0, promotions: 0, cups: 0, cupWinFromDiv3: 0,
            unbeatenSeasons: 0, seasons: 0, objectivesMet: 0, debtsCleared: 0,
            bestDivision: s.club ? s.club.division : 5
        }, c.stats || {});
        if(!c.achievements || typeof c.achievements !== 'object') c.achievements = {};
        if(!Array.isArray(c.clubs)) c.clubs = [];
        if(s.club && s.club.name && !c.clubs.includes(s.club.name) && (s.team || []).length > 0) c.clubs.push(s.club.name);
        if(typeof c.seasonLosses !== 'number') {
            // Oude save midden in het seizoen: tel de al gespeelde nederlagen mee
            const myName = s.club ? s.club.name : null;
            c.seasonLosses = (s.seasonResults || []).filter(r => {
                const home = r.home === myName; const [h, a] = r.score || [0, 0];
                return home ? h < a : a < h;
            }).length;
        }
        if(typeof c.lastEventDay !== 'number') c.lastEventDay = -99;
        return c;
    },

    addNews(text, type = 'club') {
        if(!Array.isArray(Store.state.news)) Store.state.news = [];
        Store.state.news = [{ id: UTILS.rid(), week: Store.state.game.day, type, text, club: Store.state.club.name }, ...Store.state.news].slice(0, 25);
    },

    // ------------------------------------------------------------------
    // CARRIÈRESTATISTIEKEN & MIJLPALEN
    // ------------------------------------------------------------------
    recordCareerMatch(myGoals, theirGoals, opts = {}) {
        const c = this.ensureCareer();
        const st = c.stats;
        st.matches++;
        st.goalsFor += myGoals;
        st.goalsAgainst += theirGoals;
        if(myGoals > theirGoals) {
            st.wins++;
            st.currentUnbeaten++;
            st.biggestWin = Math.max(st.biggestWin, myGoals - theirGoals);
        } else if(myGoals === theirGoals) {
            st.draws++;
            st.currentUnbeaten++;
        } else {
            st.losses++;
            st.currentUnbeaten = 0;
            if(!opts.cup) c.seasonLosses++;
        }
        st.bestUnbeaten = Math.max(st.bestUnbeaten, st.currentUnbeaten);
        if(opts.derby) {
            st.derbies++;
            if(myGoals > theirGoals) st.derbyWins++;
            else if(myGoals < theirGoals) st.derbyLosses++;
        }
    },

    checkAchievements() {
        const s = Store.state;
        const c = this.ensureCareer();
        c.stats.bestDivision = Math.min(c.stats.bestDivision || 5, s.club.division);
        const unlocked = [];
        ACHIEVEMENTS.forEach(a => {
            if(c.achievements[a.id]) return;
            let ok = false;
            try { ok = a.check(s); } catch(e) { ok = false; }
            if(ok) {
                c.achievements[a.id] = { season: s.game.season, day: s.game.day, club: s.club.name };
                unlocked.push(a);
            }
        });
        unlocked.forEach(a => {
            this.adjustReputation(1);
            this.addNews(`${a.icon} Mijlpaal behaald: <strong>${a.name}</strong> — ${a.desc}`, 'achievement');
        });
        if(unlocked.length === 1) UI.toast(`🏅 Mijlpaal: ${unlocked[0].icon} ${unlocked[0].name}`);
        else if(unlocked.length > 1) UI.toast(`🏅 ${unlocked.length} nieuwe mijlpalen behaald!`);
        return unlocked;
    },

    // ------------------------------------------------------------------
    // DERBY'S
    // ------------------------------------------------------------------
    // Kies een rivaal in je eigen divisie: een bekende echte derby als die er is,
    // anders een club die qua sterkte dicht bij je ligt. Blijft staan zolang jullie
    // in dezelfde divisie spelen.
    assignRival(force = false) {
        const club = Store.state.club;
        const teams = (Store.state.competitions || {})[club.division];
        if(!teams) return;
        const others = teams.filter(t => t.id !== club.id && !this.isYouthTeam(t.name));

        // Echte derby's (op naam): de eerste derbypartner die in jouw divisie speelt
        const realPartner = (CONFIG.derbies || [])
            .filter(pair => pair.includes(club.name))
            .map(pair => others.find(x => x.name === pair.find(n => n !== club.name)))
            .find(Boolean);
        if(realPartner) {
            if(club.rivalId !== realPartner.id) {
                club.rivalId = realPartner.id;
                this.addNews(`🔥 De derby is terug: <strong>${club.name} – ${realPartner.name}</strong>!`, 'derby');
            }
            return;
        }
        if(!force && club.rivalId && others.some(t => t.id === club.rivalId)) return;
        const myStr = this.calculatePlayerTeamStrength();
        const close = [...others].sort((a, b) => Math.abs(a.strength - myStr) - Math.abs(b.strength - myStr)).slice(0, 3);
        const pick = close.length ? UTILS.choice(close) : null;
        club.rivalId = pick ? pick.id : null;
        if(pick) this.addNews(`🔥 Nieuwe rivaal: <strong>${pick.name}</strong>. Derby's tellen dubbel voor de fans!`, 'derby');
    },

    isDerby(oppId) {
        return !!oppId && Store.state.club.rivalId === oppId;
    },

    getRival() {
        const club = Store.state.club;
        if(!club.rivalId) return null;
        for(let d = 1; d <= 5; d++) {
            const t = (Store.state.competitions[d] || []).find(x => x.id === club.rivalId);
            if(t) return t;
        }
        return null;
    },

    // ------------------------------------------------------------------
    // BESTUURSDOELEN
    // ------------------------------------------------------------------
    // Het doel hangt af van waar je selectie staat t.o.v. de rest van je divisie,
    // niet van een vaste OVR-grens. Plus een financieel doel.
    computeObjective() {
        const div = Store.state.club.division;
        const teams = Store.state.competitions[div] || [];
        const n = teams.length || 18;
        const myStr = this.calculatePlayerTeamStrength();
        const expected = 1 + teams.filter(t => t.id !== Store.state.club.id && t.strength > myStr).length;
        const safeRank = div === 5 ? n - 1 : n - 2; // Div 5 kent geen degradatie: niet laatste worden

        let text, rank;
        if(div > 1 && expected <= 2) { text = "Promotie (top 2)"; rank = 2; }
        else if(div === 1 && expected <= 2) { text = "Kampioen worden (top 2)"; rank = 2; }
        else if(expected <= Math.ceil(n * 0.3)) { text = `Bovenin meedoen (top ${expected + 2})`; rank = expected + 2; }
        else if(expected <= Math.ceil(n * 0.65)) { text = `Middenmoot (top ${Math.min(safeRank, expected + 3)})`; rank = Math.min(safeRank, expected + 3); }
        else { text = div === 5 ? "Niet laatste worden" : "Handhaven"; rank = safeRank; }

        return { text, rank, finance: "Seizoen afsluiten zonder schuld" };
    },

    // Aan het eind van het seizoen: doelen evalueren (reputatie + startvertrouwen)
    evaluateObjectives(finalRank) {
        const board = Store.state.board;
        const c = this.ensureCareer();
        const metRank = finalRank <= (board.objectiveRank || 99);
        const metFinance = Store.state.club.budget >= 0;
        let txt = "";
        if(metRank) { c.stats.objectivesMet++; this.adjustReputation(3); txt += `✅ Bestuursdoel gehaald (${board.objective}).<br>`; }
        else { this.adjustReputation(-2); txt += `❌ Bestuursdoel gemist (${board.objective}).<br>`; }
        if(metFinance) txt += `✅ Financieel doel gehaald: geen schuld.<br>`;
        else { this.adjustReputation(-3); txt += `❌ Je sluit het seizoen af met een schuld${metRank ? ' — door je sportieve succes rekent het bestuur het je minder zwaar aan' : '. Het bestuur begint met minder vertrouwen'}.<br>`; }
        // Startvertrouwen volgend seizoen (determineObjective zet het daarna)
        // Ruim boven de eis (bv. kampioen) weegt zwaarder dan een kleine schuld
        const beat = (board.objectiveRank || 99) - finalRank;
        const sportBonus = metRank ? (finalRank === 1 || beat >= 5 ? 25 : 15) : 0;
        this._nextConfidence = 60 + sportBonus + (metFinance ? 10 : (metRank ? -5 : -10));
        this._nextConfidence = Math.min(95, this._nextConfidence);
        return { metRank, metFinance, txt };
    },

    // ------------------------------------------------------------------
    // SEIZOENSOVERZICHT
    // ------------------------------------------------------------------
    // Beginstand van het seizoen onthouden (budget en ratings), voor het overzicht
    snapshotSeasonStart() {
        const s = Store.state;
        s.club.seasonStartBudget = s.club.budget;
        s.club.seasonStartClub = s.club.name;
        (s.team || []).forEach(p => { p.seasonStartOvr = p.ovr; });
    },

    buildSeasonReview() {
        const s = Store.state;
        const h = (s.history || [])[s.history.length - 1];
        if(!h || h.season !== s.game.season) return null;
        const me = s.club.name;
        const res = (s.seasonResults || []);
        let w = 0, d = 0, l = 0, gf = 0, ga = 0, best = null;
        res.forEach(r => {
            const home = r.home === me;
            const f = home ? r.score[0] : r.score[1], a = home ? r.score[1] : r.score[0];
            gf += f; ga += a;
            if(f > a) w++; else if(f < a) l++; else d++;
            if(f > a && (!best || (f - a) > best.diff || ((f - a) === best.diff && f > best.f)))
                best = { diff: f - a, f, a, opp: home ? r.away : r.home, home, text: `${r.home} ${r.score[0]}-${r.score[1]} ${r.away}` };
        });
        const ids = new Set((s.team || []).map(p => p.id));
        const scorers = Object.entries(s.topScorers || {}).filter(([id]) => ids.has(id)).map(([, v]) => v).sort((a, b) => b.goals - a.goals);
        const top = scorers[0] || null;
        const growth = (s.team || []).filter(p => typeof p.seasonStartOvr === 'number')
            .map(p => ({ name: p.name, from: p.seasonStartOvr, to: p.ovr, gain: p.ovr - p.seasonStartOvr }))
            .sort((a, b) => b.gain - a.gain)[0] || null;
        const bestPlayer = [...(s.team || [])].sort((a, b) => (b.ovr + (b.form || 0)) - (a.ovr + (a.form || 0)))[0];
        const ach = ACHIEVEMENTS.filter(a => s.career && s.career.achievements[a.id] && s.career.achievements[a.id].season === s.game.season)
            .map(a => ({ icon: a.icon, name: a.name }));
        const sameClub = !s.club.seasonStartClub || s.club.seasonStartClub === s.club.name;
        return {
            season: s.game.season, club: me, division: h.division, rank: h.rank, points: h.points, result: h.result,
            w, d, l, gf, ga, biggestWin: best ? best.text : null,
            topScorer: top ? { name: top.name, goals: top.goals } : null,
            bestPlayer: bestPlayer ? { name: bestPlayer.name, ovr: bestPlayer.ovr, pos: bestPlayer.pos } : null,
            grower: growth && growth.gain > 0 ? growth : null,
            money: sameClub && typeof s.club.seasonStartBudget === 'number' ? s.club.budget - s.club.seasonStartBudget : null,
            achievements: ach, objective: h.objective
        };
    },

    showSeasonReview(r) {
        if(!r) return;
        const esc = UTILS.escapeHtml;
        const tile = (label, value, sub = '') => `<div class="review-tile"><div class="tile-label">${label}</div><div class="review-value">${value}</div>${sub ? `<div class="tile-sub">${sub}</div>` : ''}</div>`;
        const resCol = /Kampioen|Promotie/.test(r.result) ? '#22c55e' : /Degradatie|Ontslagen/.test(r.result) ? '#ef4444' : 'var(--text-main)';
        const html = `<div class="season-review">
            <div class="review-hero">
                ${UTILS.getClubBadge(r.club, 56)}
                <div><div class="review-club">${esc(r.club)}</div><div class="muted" style="font-size:12px">${UTILS.getLeagueName(r.division)}</div></div>
                <div style="margin-left:auto; text-align:right"><div class="review-rank">${r.rank}e</div><div style="color:${resCol}; font-weight:700; font-size:13px">${esc(r.result)}${r.objective === true ? ' ✅' : r.objective === false ? ' ❌' : ''}</div></div>
            </div>
            <div class="review-grid">
                ${tile('Punten', r.points, `${r.w}W · ${r.d}G · ${r.l}V`)}
                ${tile('Doelsaldo', `${r.gf}-${r.ga}`, `${r.gf - r.ga >= 0 ? '+' : ''}${r.gf - r.ga}`)}
                ${r.topScorer ? tile('⚽ Topscorer', esc(r.topScorer.name), `${r.topScorer.goals} goals`) : ''}
                ${r.bestPlayer ? tile('⭐ Speler van het jaar', esc(r.bestPlayer.name), `${r.bestPlayer.pos} · OVR ${r.bestPlayer.ovr}`) : ''}
                ${r.grower ? tile('📈 Grootste groeier', esc(r.grower.name), `${r.grower.from} → ${r.grower.to} (+${r.grower.gain})`) : ''}
                ${r.biggestWin ? tile('💥 Grootste zege', esc(r.biggestWin)) : ''}
                ${r.money !== null ? tile('💶 Financieel', `${r.money >= 0 ? '+' : ''}${UTILS.fmtMoney(r.money)}`, 'saldo dit seizoen') : ''}
            </div>
            ${r.achievements && r.achievements.length ? `<div class="review-ach">🏅 Nieuwe mijlpalen: ${r.achievements.map(a => `${a.icon} ${esc(a.name)}`).join(' · ')}</div>` : ''}
        </div>`;
        UI.alert(`📊 Seizoen ${r.season} in beeld`, html);
    },

    // ------------------------------------------------------------------
    // GEBEURTENISSEN
    // ------------------------------------------------------------------
    // Gemiddeld ongeveer eens per 6-8 speelrondes, nooit twee kort na elkaar.
    maybeTriggerEvent() {
        const c = this.ensureCareer();
        const day = Store.state.game.day;
        if(Store.state.manager.unemployed || !Store.state.team || Store.state.team.length === 0) return;
        if(day - c.lastEventDay < 4 && day >= c.lastEventDay) return;
        if(Math.random() > CONFIG.eventChance) return;

        const candidates = this.getEventCandidates().filter(e => e.when());
        if(candidates.length === 0) return;
        const ev = UTILS.choice(candidates);
        c.lastEventDay = day;
        ev.run();
    },

    getEventCandidates() {
        const s = Store.state;
        const club = s.club;
        // Keuzes die pas later worden beantwoord, gelden alleen als je nog bij dezelfde club werkt
        const clubIdAtEvent = club.id;
        const stillHere = () => !s.manager.unemployed && Store.state.club.id === clubIdAtEvent;
        const guard = (fn) => () => { if(stillHere()) fn(); };
        const f = 6 - club.division; // schaalfactor per divisie
        const money = (n) => UTILS.fmtMoney(n);

        return [
            // 1. Rijke investeerder
            {
                id: 'investor',
                when: () => (club.budget < 300000 * f) && (s.board.objectiveRank || 99) > 1,
                run: () => {
                    const amount = 150000 * f + UTILS.rand(0, 50000) * f;
                    UI.confirm("💼 Investeerder meldt zich",
                        `Een zakenman wil <strong>${money(amount)}</strong> in de club steken.<br><br>
                         Zijn voorwaarde: het bestuursdoel wordt <strong>2 plekken hoger</strong> (nu: ${s.board.objective}).`,
                        guard(() => {
                            club.budget += amount;
                            s.board.objectiveRank = Math.max(1, (s.board.objectiveRank || 10) - 2);
                            s.board.objective = `Top ${s.board.objectiveRank} (eis investeerder)`;
                            this.addNews(`💼 Investeerder stapt in: ${money(amount)} erbij, maar de lat ligt hoger.`);
                            Store.save(); UI.render();
                        }),
                        { yesLabel: "Accepteren", noLabel: "Afwijzen" });
                }
            },
            // 2. Sponsorschandaal
            {
                id: 'scandal',
                when: () => !!club.shirtSponsor,
                run: () => {
                    const sp = club.shirtSponsor;
                    UI.confirm("📰 Sponsorschandaal!",
                        `Je shirtsponsor <strong>${sp.name}</strong> ligt onder vuur in de media.<br><br>
                         <strong>Opzeggen:</strong> je verliest ${money(sp.amount)}/wk, maar fans en spelers waarderen het (moraal +8, reputatie +2).<br>
                         <strong>Aanhouden:</strong> het geld blijft binnenkomen, maar het bestuur is niet blij (vertrouwen -10).`,
                        guard(() => {
                            club.shirtSponsor = null;
                            this.generateShirtSponsorOffers();
                            club.morale = Math.min(100, (club.morale ?? 60) + 8);
                            this.adjustReputation(2);
                            this.addNews(`📰 ${club.name} zegt het contract met ${sp.name} op na ophef.`);
                            Store.save(); UI.render();
                        }),
                        { yesLabel: "Opzeggen", noLabel: "Aanhouden", danger: true, onNo: guard(() => {
                            s.board.confidence = Math.max(0, s.board.confidence - 10);
                            this.addNews(`📰 ${club.name} houdt vast aan omstreden sponsor ${sp.name}.`);
                            Store.save(); UI.render();
                        }) });
                }
            },
            // 3. Blessuregolf
            {
                id: 'injuries',
                when: () => s.team.filter(p => this.isAvailable(p)).length >= 15,
                run: () => {
                    const red = this.getInjuryDurationReduction(club.facilities.medical);
                    const victims = UTILS.shuffle(this.getLineupPlayers()).slice(0, 2);
                    // +1 omdat de blessureteller later in deze speelronde al één week aftelt
                    victims.forEach(p => { p.injuredWeeks = Math.max(1, UTILS.rand(1, 4) - red) + 1; });
                    this.validateLineup();
                    UI.alert("🚑 Blessuregolf",
                        `Een virus en een paar ongelukkige trainingsmomenten:<br>- ${victims.map(p => `${p.name} (${p.injuredWeeks - 1} wk)`).join("<br>- ")}<br><br>
                         <small class="muted">Een betere medische staf verkort de uitval.</small>`);
                    this.addNews(`🚑 Blessuregolf bij ${club.name}: ${victims.map(p => p.name).join(" en ")} vallen uit.`);
                }
            },
            // 4. Speler wil opslag
            {
                id: 'raise',
                when: () => s.team.length >= 12,
                run: () => {
                    const top = [...s.team].filter(p => !this.hasPendingSale(p.id)).sort((a, b) => b.ovr - a.ovr).slice(0, 4);
                    if(top.length === 0) return;
                    const p = UTILS.choice(top);
                    const extra = Math.round(p.wage * 0.25);
                    UI.confirm("💬 Speler wil opslag",
                        `<strong>${p.name}</strong> (OVR ${p.ovr}) vindt dat hij te weinig verdient en wil <strong>25% meer</strong> salaris (+${money(extra)}/wk).<br><br>
                         Weiger je, dan raakt hij uit vorm en daalt de sfeer in de groep.`,
                        guard(() => {
                            if(!Store.state.team.includes(p)) return; // speler al vertrokken
                            p.wageBonus = (p.wageBonus || 0) + 0.25;
                            this.recalcPlayer(p);
                            p.form = Math.min(3, (p.form || 0) + 1);
                            this.addNews(`💬 ${p.name} krijgt opslag bij ${club.name}.`);
                            Store.save(); UI.render();
                        }),
                        { yesLabel: "Akkoord", noLabel: "Weigeren", onNo: guard(() => {
                            p.form = Math.max(-3, (p.form || 0) - 2);
                            club.morale = Math.max(0, (club.morale ?? 60) - 6);
                            this.addNews(`💬 ${p.name} is ontevreden: geen opslag bij ${club.name}.`);
                            Store.save(); UI.render();
                        }) });
                }
            },
            // 5. Supporters zamelen geld in
            {
                id: 'fans',
                when: () => (club.morale ?? 60) >= 65,
                run: () => {
                    const amount = 20000 * f + UTILS.rand(0, 10000);
                    club.budget += amount;
                    club.morale = Math.min(100, (club.morale ?? 60) + 4);
                    UI.alert("📣 Supportersactie!", `De supporters hebben <strong>${money(amount)}</strong> ingezameld voor de club. De sfeer is top!`);
                    this.addNews(`📣 Supporters van ${club.name} zamelen ${money(amount)} in.`);
                }
            },
            // 6. Onverwachte kosten
            {
                id: 'repair',
                when: () => true,
                run: () => {
                    const amount = 15000 * f + 5000 * club.facilities.stadium + UTILS.rand(0, 10000);
                    club.budget -= amount;
                    UI.alert("🔧 Onverwachte kosten", `Een lekkage in het stadion: de reparatie kost <strong>${money(amount)}</strong>.`);
                    this.addNews(`🔧 ${club.name} moet ${money(amount)} betalen voor stadionreparaties.`);
                }
            },
            // 7. Jeugdspeler maakt indruk bij een jeugdinterland
            {
                id: 'youth_cap',
                when: () => (s.youthAcademy || []).some(p => p.potential > p.ovr),
                run: () => {
                    const p = UTILS.choice(s.youthAcademy.filter(x => x.potential > x.ovr));
                    const gain = Math.min(3, p.potential - p.ovr);
                    p.att = Math.min(99, p.att + gain); p.def = Math.min(99, p.def + gain); p.spd = Math.min(99, p.spd + gain);
                    this.recalcPlayer(p); p.value = 10000; p.wage = 100;
                    UI.alert("🌍 Jeugdinterland", `${p.flag || ''} <strong>${p.name}</strong> blonk uit bij het nationale jeugdteam onder ${p.age < 15 ? 15 : p.age < 18 ? 18 : 20} en groeit <strong>+${gain}</strong> (nu ${p.ovr}).`);
                    this.addNews(`🌍 ${p.name} (${club.name}) maakt indruk bij een jeugdinterland.`);
                }
            },
        ];
    },
};
