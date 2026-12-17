// Transferprijzen en onderhandelen: wat een speler waard is, wat een club vraagt, wie er op
// jouw spelers biedt en hoe ver je kunt afdingen. Instellingen staan in CONFIG.transfers.
// Methodes worden in engine.js aan Engine toegevoegd: `this` = Engine.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';
import { Cards } from './cards.js';

const esc = s => UTILS.escapeHtml(String(s ?? ''));
// Leesbaar afronden: 3 cijfers precies (€ 1.234.567 -> € 1.230.000)
const nice = n => { const m = Math.pow(10, Math.max(3, Math.floor(Math.log10(Math.max(1, n))) - 2)); return Math.round(n / m) * m; };

export const PricingMethods = {
    // ------------------------------------------------------------------
    // WAARDE
    // ------------------------------------------------------------------
    // Rating telt het zwaarst (elke 5 punten is ongeveer 1,7x zo duur), jong talent met groeiruimte
    // is meer waard en na de 28 daalt de prijs snel.
    valueFor(ovr, age, potential = ovr) {
        const T = CONFIG.transfers;
        const weight = (T.potentialWeight.find(([max]) => age <= max) || [0, 0])[1];
        const room = Math.min(T.maxRoom, Math.max(0, potential - ovr));
        const ageFactor = (T.ageFactor.find(([max]) => age <= max) || [0, T.oldestFactor])[1];
        return Math.max(T.minimum, nice(T.baseAt50 * Math.pow(T.growthPerPoint, ovr + room * weight - 50) * ageFactor));
    },

    playerValue(p) {
        let v = this.valueFor(p.ovr, p.age, p.potential ?? p.ovr);
        // Eigen jeugd zonder profwedstrijden heeft zich nog niet bewezen
        if(p.academy) v = nice(v * this.provenFactor(p));
        return v;
    },
    _clubApps(p) { return Store.state.clubHistory?.[Store.state.club.name]?.players?.[p.id]?.apps || 0; },
    provenFactor(p) {
        const T = CONFIG.transfers;
        return T.unproven + (1 - T.unproven) * Math.min(1, this._clubApps(p) / T.provenApps);
    },
    // Aantal duels dat een eigen jeugdspeler nog moet spelen voordat clubs op hem bieden
    appsUntilSale(p) { return p.academy ? Math.max(0, CONFIG.transfers.saleApps - this._clubApps(p)) : 0; },

    // Waardes bijwerken: elke ronde voor jouw selectie en de markt, en voor alle clubs na een seizoen
    refreshValues(everyone = false) {
        const s = Store.state, set = p => { p.value = this.playerValue(p); };
        (s.team || []).forEach(set);
        (s.market || []).forEach(set);
        (s.loanedOut || []).forEach(l => set(l.player));
        (s.pendingSignings || []).forEach(x => set(x.player));
        if(everyone) Object.values(s.competitions || {}).forEach(teams => (teams || []).forEach(t => (t.squad || []).forEach(set)));
    },

    // Waarde-indicatie op de markt; zonder scout een bandbreedte (rating en potentieel onbekend)
    valueRange(p) {
        if(this.isScouted(p)) { const a = this.askingPrice(p); return [a, a]; }
        const [lo, hi] = this.ratingRange(p), f = p.bargain ? CONFIG.transfers.bargain : 1;
        return [nice(this.valueFor(lo, p.age, lo) * f), nice(this.valueFor(hi, p.age, hi + (p.age <= 21 ? 10 : 0)) * 1.2 * f)];
    },

    // ------------------------------------------------------------------
    // KOPEN
    // ------------------------------------------------------------------
    // Wat de club minimaal wil hebben (vast per speler per seizoen, staat niet op het scherm)
    getRequiredBid(p) {
        const seed = UTILS.hashString(p.id + "s" + Store.state.game.season);
        return nice(p.value * (0.9 + (seed % 26) / 100) * (p.bargain ? CONFIG.transfers.bargain : 1)); // 0,90 - 1,15
    },
    // Openingsprijs: daar kun je op afdingen
    askingPrice(p) {
        const [lo, hi] = CONFIG.transfers.askingMarkup;
        const seed = UTILS.hashString("v" + p.id + Store.state.game.season) % 100;
        return nice(this.getRequiredBid(p) * (lo + (hi - lo) * seed / 99)); // de ene club vraagt meer dan de andere
    },

    // Wil hij wel naar jouw divisie? Geeft de reden als het antwoord nee is.
    ambitionRefusal(p) {
        const myDiv = Store.state.club.division;
        const level = p.ovr >= 78 ? 1 : p.ovr >= 72 ? 2 : p.ovr >= 65 ? 3 : p.ovr >= 55 ? 4 : 5; // divisie waar hij thuishoort
        const gap = myDiv - level;
        if(p.age <= 23 && gap > 1) return `"Ik ben ${p.age} en heb veel talent${this.isScouted(p) ? ` (${p.ovr})` : ''}. Ik ga mijn carrière niet vergooien in Divisie ${myDiv}!"`;
        if(p.age >= 33 && gap > 3) return `"Ik wil rustig afbouwen, maar Divisie ${myDiv} is me echt te laag."`;
        if(p.age > 23 && p.age < 33 && gap > 2) return `"Ik kan nog op een veel hoger niveau mee. Divisie ${myDiv} is een stap te ver terug."`;
        return null;
    },

    setMarketFilter(key, value) {
        Store.state.ui.marketFilter = { ...(Store.state.ui.marketFilter || {}), [key]: value };
        Store.save(); UI.render();
    },

    _roundNr() { return (Store.state.game.season - 1) * 50 + Store.state.game.day; },
    talksBlocked(p) { return p.talks && p.talks.until > this._roundNr() ? p.talks.until - this._roundNr() : 0; },

    placeBid(id) {
        const p = Store.state.market.find(x => x.id === id);
        if(!p) return;
        if(Store.state.club.budget < 0) return UI.alert("⛔ Transferverbod", "Je club staat in de rode cijfers. Zolang je schulden hebt, mag je geen spelers kopen.");
        const refusal = this.ambitionRefusal(p);
        if(refusal) return UI.alert("⛔ Speler weigert", refusal);
        const wait = this.talksBlocked(p);
        if(wait) return UI.alert("🚪 Gesprekken afgebroken", `${esc(p.fromClub || 'De club')} wil nog <strong>${wait} speelronde${wait > 1 ? 's' : ''}</strong> niet met je praten over ${esc(p.name)}.`);
        this._askBid(p);
    },

    _askBid(p, intro = '') {
        const asking = this.askingPrice(p), known = this.isScouted(p);
        let info = intro ? `${intro}<br><br>` : '';
        info += `<strong>${esc(p.name)}</strong> (${p.age} jr, ${p.pos}, OVR ${known ? p.ovr : `±${this.ovrLabel(p)}`})${p.fromClub ? ` van <strong>${esc(p.fromClub)}</strong>` : ''}<br>
            Vraagprijs: <strong>${UTILS.fmtMoney(asking)}</strong> · jouw budget: ${UTILS.fmtMoney(Store.state.club.budget)}<br>`;
        if(known) info += `<small class="muted">Salaris na aankoop: ±${UTILS.fmtMoney(this.calcWage(p))}/wk. Dit is hun eerste prijs: afdingen mag, maar wie te laag biedt, verspeelt krediet.</small>`;
        else {
            const [lo, hi] = this.ratingRange(p);
            info += `<small class="muted">⚠️ Niet gescout. Salaris na aankoop: ${UTILS.fmtMoney(this.calcWage({ ovr: lo }))} - ${UTILS.fmtMoney(this.calcWage({ ovr: hi }))}/wk. Afdingen mag, maar wie te laag biedt, verspeelt krediet.</small>`;
        }
        if(!this.isTransferWindowOpen()) info += `<br><br><span style="color:#fbbf24">⏳ De transfermarkt is gesloten. Bij een akkoord sluit hij pas aan bij ${this.nextWindowLabel()}.</span>`;
        UI.prompt(`💸 Bod op ${esc(p.name)}`, info, p.talks?.counter || asking, v => this._handleBid(p, parseInt(v, 10)));
    },

    _handleBid(p, bid) {
        if(!Number.isFinite(bid) || bid <= 0) return UI.toast("Ongeldig bedrag");
        if(Store.state.club.budget < bid) return UI.toast("Onvoldoende budget!");
        const min = this.getRequiredBid(p), T = CONFIG.transfers;
        if(bid >= min) return this._completeSigning(p, bid);

        const rude = bid < min * T.rudeBelow;
        p.talks = p.talks && !(p.talks.until > 0) ? p.talks : { n: 0 };
        p.talks.n += rude ? 2 : 1;
        if(p.talks.n >= T.maxTries) {
            p.talks = { n: 0, until: this._roundNr() + T.coolOff };
            Store.save(); UI.render();
            return UI.alert("🚪 Gesprekken afgebroken", `${esc(p.fromClub || 'De club')} is er klaar mee. Over <strong>${T.coolOff} speelronden</strong> kun je het opnieuw proberen.`);
        }
        if(rude) {
            Store.save();
            return this._askBid(p, `😠 ${esc(p.fromClub || 'De club')} vindt ${UTILS.fmtMoney(bid)} een belediging. Nog één poging.`);
        }
        // Tegenbod: halverwege jouw bod en hun prijs, maar nooit onder hun ondergrens
        const counter = Math.max(min, nice((bid + (p.talks.counter || this.askingPrice(p))) / 2));
        p.talks.counter = counter;
        Store.save();
        UI.modalQueue.push({
            title: `🤔 Tegenbod op ${esc(p.name)}`,
            html: `${esc(p.fromClub || 'De club')} vindt ${UTILS.fmtMoney(bid)} te weinig, maar wil praten.<br><br>Hun tegenbod: <strong>${UTILS.fmtMoney(counter)}</strong><br><small class="muted">Nog ${T.maxTries - p.talks.n} poging${T.maxTries - p.talks.n > 1 ? 'en' : ''} voordat ze de gesprekken afbreken.</small>`,
            buttons: [
                { label: 'Stoppen', class: 'secondary' },
                { label: 'Nieuw bod', class: 'secondary', onClick: () => this._askBid(p) },
                { label: 'Akkoord', class: 'primary', onClick: () => this._handleBid(p, counter) }
            ]
        });
        UI._processModalQueue();
    },

    _completeSigning(p, bid) {
        const s = Store.state, isOpen = this.isTransferWindowOpen();
        if(!s.market.some(x => x.id === p.id)) return UI.toast("Deze speler is niet meer beschikbaar");
        if(s.team.length >= 30 && isOpen) return UI.toast("Selectie is vol!");
        const welcome = p.age > 30 ? `👴 "Ik kom graag mijn ervaring delen."` : p.age < 23 ? `👶 "Bedankt voor de kans, ik ga vlammen!"` : `🤝 "De deal is rond."`;
        const saved = this.askingPrice(p) - bid;
        const note = `${welcome}${saved > 0 ? `<br><small class="muted">Je dong ${UTILS.fmtMoney(saved)} af van de vraagprijs.</small>` : ''}`;

        s.club.budget -= bid;
        const hydrated = this.hydrateAIPlayer(p);
        hydrated.contractYears = Math.max(2, hydrated.contractYears || 2); // nieuwe aankoop tekent minimaal 2 seizoenen
        // Haal hem weg bij zijn club en van de markt
        const found = this.findAIPlayer(p.id);
        if(found) { found.team.squad.splice(found.index, 1); this.recalcTeamStrength(found.team); }
        s.market = s.market.filter(x => x.id !== p.id);

        if(isOpen) {
            s.team.push(hydrated);
            this.validateLineup();
            Store.save(); UI.render();
            UI.alert("✅ Bod geaccepteerd!", Cards.revealHtml(hydrated, `<strong>${esc(p.name)}</strong> is speler van ${esc(s.club.name)}!`, `${note}${this._scoutRevealNote ? this._scoutRevealNote(p, hydrated) : ''}`));
        } else {
            if(!s.pendingSignings) s.pendingSignings = [];
            s.pendingSignings.push({ player: hydrated, from: p.fromClub || "een andere club", fee: bid });
            Store.save(); UI.render();
            UI.alert("🤝 Deal afgesproken!", `${note}<br><br><strong>${esc(p.name)}</strong> sluit zich aan bij ${esc(s.club.name)} zodra ${this.nextWindowLabel()} begint.`);
        }
    },

    // ------------------------------------------------------------------
    // VERKOPEN
    // ------------------------------------------------------------------
    // Clubs die hem kunnen gebruiken én betalen
    interestedClubs(p, fee) {
        const max = CONFIG.transfers.maxFee;
        const clubs = this._allAIClubs().filter(c => !this.isYouthTeam(c.team.name) && fee <= max[c.div]);
        const fits = clubs.filter(c => p.ovr >= c.team.strength - 5 && p.ovr <= c.team.strength + 9);
        if(fits.length) return fits;
        // Te goed voor iedereen: de sterkste clubs. Te zwak: de zwakste clubs.
        const sorted = [...clubs].sort((a, b) => b.team.strength - a.team.strength);
        return p.ovr > (sorted[0]?.team.strength || 0) ? sorted.slice(0, 5) : sorted.slice(-12);
    },

    // Een bod op een van jouw spelers; wie te koop staat of een aflopend contract heeft, levert minder op
    makeOffer(p, listed) {
        if(this.appsUntilSale(p)) return null;
        const base = p.value * (listed ? 0.85 + Math.random() * 0.25 : 1.05 + Math.random() * 0.3) * ((p.contractYears ?? 2) <= 1 ? CONFIG.transfers.lastYear : 1);
        const clubs = this.interestedClubs(p, base);
        if(!clubs.length) return null;
        return { id: UTILS.rid(), playerId: p.id, playerName: p.name, club: UTILS.choice(clubs).team.name, amount: nice(base), listed };
    },

    // Eén keer meer vragen: lukt het, dan stijgt het bod; soms haakt de club af
    askMore(offerId) {
        const s = Store.state, o = s.incomingOffers.find(x => x.id === offerId);
        if(!o || o.haggled) return;
        o.haggled = true;
        const r = Math.random(), T = CONFIG.transfers.haggle;
        if(r < T.success) {
            o.amount = nice(o.amount * (1.08 + Math.random() * 0.12));
            Store.save(); UI.render();
            UI.toast(`📈 ${o.club} verhoogt het bod naar ${UTILS.fmtMoney(o.amount)}`);
            this.sellWithChoice(offerId);
        } else if(r < T.success + T.stay) {
            Store.save(); UI.render();
            UI.toast(`🤷 ${o.club} gaat niet hoger, het bod blijft staan`);
            this.sellWithChoice(offerId);
        } else {
            s.incomingOffers = s.incomingOffers.filter(x => x.id !== offerId);
            Store.save(); UI.render();
            UI.alert("🚶 Koper haakt af", `${esc(o.club)} vindt je te duur en trekt het bod op ${esc(o.playerName)} in.`);
        }
    }
};
