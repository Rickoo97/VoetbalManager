// Levende transfermarkt: AI-clubs kopen en verkopen onderling met echte bedragen,
// geruchten buiten de window, deadline day, huren en verhuren, een doorverkooppercentage
// en sterspelers die weg willen. Methodes worden aan Engine toegevoegd: `this` = Engine.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';

const esc = s => UTILS.escapeHtml(String(s ?? ''));

export const MarketMethods = {
    ensureMarketState() {
        const s = Store.state;
        if(!Array.isArray(s.transferLog)) s.transferLog = [];
        if(!Array.isArray(s.rumors)) s.rumors = [];
        if(!Array.isArray(s.sellOn)) s.sellOn = [];
        if(!Array.isArray(s.loanedOut)) s.loanedOut = [];
        return s;
    },

    isDeadlineDay() {
        const d = Store.state.game.day;
        return d === 6 || d === 22;
    },

    _allAIClubs() {
        const out = [];
        for(let d = 1; d <= 5; d++) (Store.state.competitions[d] || []).forEach(t => { if(t.id !== Store.state.club.id && t.squad) out.push({ team: t, div: d }); });
        return out;
    },

    _logTransfer(entry) {
        const s = this.ensureMarketState();
        s.transferLog.unshift({ ...entry, day: s.game.day, season: s.game.season });
        if(s.transferLog.length > 30) s.transferLog.length = 30;
    },

    // Doorverkooppercentage: krijgen wij een deel van een volgende transfer?
    _checkSellOn(playerId, fee, buyerName) {
        const s = this.ensureMarketState();
        const idx = s.sellOn.findIndex(x => x.playerId === playerId);
        if(idx < 0) return;
        const c = s.sellOn[idx];
        const share = Math.round(fee * c.pct / 100);
        s.sellOn.splice(idx, 1);
        if(share <= 0) return;
        Store.state.club.budget += share;
        this.addNews(`💶 Doorverkoop! ${c.name} gaat naar ${buyerName}: ${Store.state.club.name} krijgt ${c.pct}% = ${UTILS.fmtMoney(share)}.`);
        UI.toast(`💶 Doorverkooppercentage: +${UTILS.fmtMoney(share)} (${c.name})`);
    },

    // Een AI-transfer uitvoeren (koper is beter dan verkoper, of de speler past in de selectie)
    _doAITransfer(seller, sellerDiv, player, buyer, fee) {
        const idx = seller.squad.findIndex(p => p.id === player.id);
        if(idx < 0) return false;
        seller.squad.splice(idx, 1);
        buyer.squad.push(player);
        this.recalcTeamStrength(seller);
        this.recalcTeamStrength(buyer);
        Store.state.market = Store.state.market.filter(e => e.id !== player.id);
        this._logTransfer({ name: player.name, ovr: player.ovr, from: seller.name, to: buyer.name, fee });
        this._checkSellOn(player.id, fee, buyer.name);
        return true;
    },

    _aiFee(p, deadline) {
        return Math.round(p.value * (0.85 + Math.random() * 0.5) * (deadline ? 1.2 : 1) / 5000) * 5000;
    },

    // Vervangt de oude simulateAITransfers: wekelijks aangeroepen
    simulateAITransfers() {
        const s = this.ensureMarketState();
        const open = this.isTransferWindowOpen();
        const deadline = open && this.isDeadlineDay();
        const clubs = this._allAIClubs();
        if(clubs.length < 4) return;

        // 1. Geruchten die uitkomen (alleen als de window open is)
        if(open && s.rumors.length) {
            s.rumors = s.rumors.filter(r => {
                if(Math.random() > (deadline ? 0.8 : 0.35)) return true; // blijft een gerucht
                const sell = clubs.find(c => c.team.id === r.fromId), buy = clubs.find(c => c.team.id === r.toId);
                const pl = sell && sell.team.squad.find(p => p.id === r.playerId);
                if(sell && buy && pl && sell.team.squad.length > 13 && buy.team.squad.length < 22) {
                    const fee = this._aiFee(pl, deadline);
                    if(this._doAITransfer(sell.team, sell.div, pl, buy.team, fee))
                        this.addNews(`✍️ Officieel: ${pl.name} (${pl.ovr}) van ${sell.team.name} naar ${buy.team.name} voor ${UTILS.fmtMoney(fee)}.`, 'transfer');
                }
                return false;
            });
        }

        // 2. Nieuwe deals (in de window) of nieuwe geruchten (buiten de window)
        const n = open ? (deadline ? UTILS.rand(4, 7) : UTILS.rand(1, 3)) : (Math.random() < 0.35 ? 1 : 0);
        for(let i = 0; i < n; i++) {
            const buyerC = UTILS.choice(clubs);
            const buyer = buyerC.team;
            if(buyer.squad.length >= 22) continue;
            // Verkoper: zelfde of lagere divisie, speler die de koper beter maakt
            const sellers = clubs.filter(c => c.team.id !== buyer.id && c.div >= buyerC.div && c.div <= buyerC.div + 1 && c.team.squad.length > 13);
            if(!sellers.length) continue;
            const sellerC = UTILS.choice(sellers);
            const cands = sellerC.team.squad.filter(p => p.ovr >= buyer.strength - 4 && p.value <= CONFIG.transfers.maxFee[buyerC.div]);
            const pl = cands.length ? UTILS.choice(cands) : null;
            if(!pl) continue;
            if(open) {
                const fee = this._aiFee(pl, deadline);
                if(this._doAITransfer(sellerC.team, sellerC.div, pl, buyer, fee))
                    this.addNews(`${deadline ? '⏰ Deadline day: ' : '✍️ '}${pl.name} (${pl.ovr}) van ${sellerC.team.name} naar ${buyer.name} voor ${UTILS.fmtMoney(fee)}.`, 'transfer');
            } else if(s.rumors.length < 6 && !s.rumors.some(r => r.playerId === pl.id)) {
                s.rumors.push({ playerId: pl.id, name: pl.name, ovr: pl.ovr, fromId: sellerC.team.id, from: sellerC.team.name, toId: buyer.id, to: buyer.name });
                this.addNews(`🗞️ Gerucht: ${buyer.name} volgt ${pl.name} van ${sellerC.team.name}.`, 'rumor');
            }
        }

        // 3. Deadline day: koopjes op de markt
        if(deadline) {
            this.addNews(`⏰ Deadline day! Vandaag sluit de transferwindow. Clubs doen nog snel zaken.`, 'transfer');
            const extra = this.refreshMarket(3).map(p => ({ ...p, bargain: true }));
            Store.state.market.push(...extra);
        }
        if(!deadline && Store.state.market.some(p => p.bargain) && !open) Store.state.market.forEach(p => { delete p.bargain; });
    },

    // Jouw verkochte speler komt echt bij de kopende club terecht
    _moveSoldPlayer(p, clubName) {
        const c = this._allAIClubs().find(x => x.team.name === clubName);
        if(!c) return;
        c.team.squad.push(...this.downgradeToAISquad([p]));
        this.recalcTeamStrength(c.team);
        this._logTransfer({ name: p.name, ovr: p.ovr, from: Store.state.club.name, to: clubName, fee: null, mine: true });
    },

    // Verkopen met keuze voor een doorverkooppercentage
    sellWithChoice(offerId) {
        const offer = Store.state.incomingOffers.find(o => o.id === offerId);
        if(!offer) return;
        const p = Store.state.team.find(x => x.id === offer.playerId);
        if(!p) return this.acceptOffer(offerId);
        const reduced = Math.round(offer.amount * 0.9 / 1000) * 1000;
        const young = p.age <= 24;
        const pct = Math.round(offer.amount / Math.max(1, p.value) * 100);
        const verdict = pct >= 108 ? '<span style="color:#22c55e">ruim boven zijn waarde</span>' : pct >= 95 ? 'rond zijn waarde' : '<span style="color:#f59e0b">onder zijn waarde</span>';
        const why = [(p.contractYears ?? 2) <= 1 ? 'zijn contract loopt af' : '', offer.listed ? 'hij staat te koop' : ''].filter(Boolean).join(' en ');
        UI.modalQueue.push({
            title: `🤝 ${esc(p.name)} verkopen aan ${esc(offer.club)}?`,
            html: `Bod: <strong>${UTILS.fmtMoney(offer.amount)}</strong> · ${verdict}<br>
                <small class="muted">Marktwaarde ${UTILS.fmtMoney(p.value)}${pct < 95 && why ? ` (${why}, dat drukt de prijs)` : ''}</small><br><br>
                Of vraag een <strong>doorverkooppercentage van 20%</strong>: je krijgt nu ${UTILS.fmtMoney(reduced)} (−10%), maar 20% van een volgende transfer van ${esc(p.name)}.${young ? '<br><span class="muted" style="font-size:12px">💡 Hij is jong: de kans dat hij later duur wordt doorverkocht is groter.</span>' : ''}${offer.haggled ? '' : '<br><br><span class="muted" style="font-size:12px">Meer vragen kan één keer. Meestal lukt het of blijft het bod staan, soms haakt de club af.</span>'}`,
            buttons: [
                { label: 'Annuleren', class: 'secondary' },
                ...(offer.haggled ? [] : [{ label: 'Vraag meer', class: 'secondary', onClick: () => this.askMore(offerId) }]),
                { label: '20% doorverkoop', class: 'secondary', onClick: () => {
                    offer.amount = reduced;
                    this.ensureMarketState().sellOn.push({ playerId: p.id, name: p.name, pct: 20, club: offer.club, season: Store.state.game.season });
                    this.acceptOffer(offerId);
                } },
                { label: 'Verkopen', class: 'primary', onClick: () => this.acceptOffer(offerId) }
            ]
        });
        UI._processModalQueue();
    },

    // ------------------------------------------------------------------
    // HUREN (inkomend)
    // ------------------------------------------------------------------
    canLoanIn(p) {
        if(!p || !p.fromClubId) return false;
        const from = this.findClubDivision(p.fromClubId);
        return p.age <= 24 && from && from <= Store.state.club.division;
    },

    loanFee(p) {
        return Math.round(p.value * 0.08 / 1000) * 1000;
    },

    loanIn(id) {
        const p = (Store.state.market || []).find(x => x.id === id);
        if(!p || !this.canLoanIn(p)) return;
        if(!this.isTransferWindowOpen()) return UI.alert('⏳ Window gesloten', 'Huren kan alleen tijdens een transferwindow.');
        if(Store.state.club.budget < 0) return UI.alert('⛔ Transferverbod', 'Met schulden mag je ook niet huren.');
        const refusal = this.ambitionRefusal(p);
        if(refusal) return UI.alert('⛔ Speler weigert', refusal);
        const loans = Store.state.team.filter(x => x.loan).length;
        if(loans >= 3) return UI.toast('Je mag maximaal 3 huurlingen hebben');
        const fee = this.loanFee(p);
        const wage = this.calcWage(p);
        const known = this.isScouted(p);
        UI.confirm(`📥 ${esc(p.name)} huren?`, `${esc(p.name)} (${p.age} jr, ${p.pos}, OVR ${known ? p.ovr : this.ovrLabel(p)}) komt tot het einde van het seizoen van <strong>${esc(p.fromClub)}</strong>.<br><br>
            Huursom: <strong>${UTILS.fmtMoney(fee)}</strong> · salaris: <strong>±${UTILS.fmtMoney(wage)}/wk</strong> (betaal jij)<br>
            <span class="muted" style="font-size:12px">Een huurling kun je niet verkopen. Aan het einde van het seizoen gaat hij terug.</span>`, () => {
            if(Store.state.club.budget < fee) return UI.toast('Onvoldoende budget');
            if(Store.state.team.length >= 30) return UI.toast('Selectie is vol!');
            const found = this.findAIPlayer(p.id);
            if(found) { found.team.squad.splice(found.index, 1); this.recalcTeamStrength(found.team); }
            Store.state.club.budget -= fee;
            const pl = this.hydrateAIPlayer(p);
            pl.loan = { from: p.fromClub, fromId: p.fromClubId, season: Store.state.game.season };
            pl.contractYears = 1;
            Store.state.team.push(pl);
            Store.state.market = Store.state.market.filter(x => x.id !== id);
            this.validateLineup();
            this.addNews(`📥 ${pl.name} wordt verhuurd door ${p.fromClub} aan ${Store.state.club.name}.`, 'transfer');
            Store.save(); UI.render();
            UI.toast(`📥 ${pl.name} is gehuurd tot het einde van het seizoen`);
        }, { yesLabel: 'Huren' });
    },

    // ------------------------------------------------------------------
    // VERHUREN (uitgaand): speeltijd elders = groei, en de huurclub betaalt het salaris
    // ------------------------------------------------------------------
    canLoanOut(p) {
        const l = Store.state.lineup || {};
        const inXI = [l.gk, ...(l.def || []), ...(l.mid || []), ...(l.att || [])].includes(p.id);
        return p.age <= 23 && !p.loan && !inXI && !this.hasPendingSale(p.id) && Store.state.team.length > 16;
    },

    loanOut(id) {
        const p = Store.state.team.find(x => x.id === id);
        if(!p || !this.canLoanOut(p)) return UI.toast('Deze speler kun je niet verhuren (basisspeler, te oud of selectie te klein).');
        if(!this.isTransferWindowOpen()) return UI.alert('⏳ Window gesloten', 'Verhuren kan alleen tijdens een transferwindow.');
        const myDiv = Store.state.club.division;
        const pool = this._allAIClubs().filter(c => c.div >= myDiv && c.div <= Math.min(5, myDiv + 1) && !this.isYouthTeam(c.team.name));
        if(!pool.length) return;
        const club = UTILS.choice(pool).team;
        UI.confirm(`📤 ${esc(p.name)} verhuren?`, `<strong>${esc(club.name)}</strong> wil ${esc(p.name)} tot het einde van het seizoen huren.<br><br>
            ✅ Zij betalen zijn salaris (${UTILS.fmtMoney(p.wage)}/wk bespaard)<br>✅ Hij krijgt speeltijd: groeit als een vaste basisspeler<br>⚠️ Hij is tot de zomer niet inzetbaar`, () => {
            const s = this.ensureMarketState();
            Store.state.team = Store.state.team.filter(x => x.id !== id);
            if(Store.state.training && Store.state.training.selected) Store.state.training.selected = Store.state.training.selected.filter(x => x !== id);
            Store.state.transferList = Store.state.transferList.filter(x => x !== id);
            s.loanedOut.push({ player: p, club: club.name, season: Store.state.game.season });
            this.validateLineup();
            this.addNews(`📤 ${Store.state.club.name} verhuurt ${p.name} aan ${club.name}.`, 'transfer');
            Store.save(); UI.render();
            UI.toast(`📤 ${p.name} verhuurd aan ${club.name}`);
        }, { yesLabel: 'Verhuren' });
    },

    // Seizoenseinde: huurlingen terug naar hun club, verhuurde spelers terug naar jou
    processLoansSeasonEnd(seasonLen) {
        const s = this.ensureMarketState();
        const lines = [];
        const back = Store.state.team.filter(p => p.loan);
        back.forEach(p => {
            const c = this._allAIClubs().find(x => x.team.id === p.loan.fromId);
            if(c) { c.team.squad.push(...this.downgradeToAISquad([p])); this.recalcTeamStrength(c.team); }
            lines.push(`↩️ ${p.name} keert terug naar ${p.loan.from}`);
        });
        if(back.length) {
            const ids = new Set(back.map(p => p.id));
            Store.state.team = Store.state.team.filter(p => !ids.has(p.id));
        }
        s.loanedOut.forEach(l => {
            l.player.seasonApps = Math.max(l.player.seasonApps || 0, Math.round(seasonLen * (0.6 + Math.random() * 0.3)));
            Store.state.team.push(l.player);
            lines.push(`🏠 ${l.player.name} is terug van zijn huurperiode bij ${l.club}`);
        });
        s.loanedOut = [];
        this.validateLineup();
        return lines;
    },

    // ------------------------------------------------------------------
    // STER WIL WEG
    // ------------------------------------------------------------------
    checkStarUnrest() {
        const s = Store.state;
        const day = s.game.day;
        if(day !== 3 && day !== 18) return;
        if(s.starUnrest && s.starUnrest.season === s.game.season && s.starUnrest.day === day) return;
        const teams = s.competitions[s.club.division] || [];
        const level = teams.length ? teams.reduce((a, t) => a + t.strength, 0) / teams.length : 60;
        const cands = s.team.filter(p => !p.loan && !this.hasPendingSale(p.id) && p.age >= 21 && p.age <= 30 && p.ovr >= level + 9 && !(p.unrestSeason === s.game.season))
            .sort((a, b) => b.ovr - a.ovr);
        if(!cands.length || Math.random() > 0.35) return;
        const p = cands[0];
        s.starUnrest = { season: s.game.season, day };
        p.unrestSeason = s.game.season;
        const amount = Math.round(p.value * 1.25 / 1000) * 1000;
        // Liefst een club uit een hogere divisie die hem kan gebruiken en betalen
        const clubs = this.interestedClubs(p, amount);
        const higher = clubs.filter(c => c.div < s.club.division || c.div === 1);
        if(!clubs.length) return;
        const suitor = UTILS.choice(higher.length ? higher : clubs).team;
        UI.modalQueue.push({
            title: `😤 ${esc(p.name)} wil weg`,
            html: `${UTILS.getPlayerFace(p, 56, { club: s.club.name })}<br>Je sterspeler (OVR ${p.ovr}) vindt dat hij te goed is voor deze club. <strong>${esc(suitor.name)}</strong> biedt <strong>${UTILS.fmtMoney(amount)}</strong>.<br><br>
                • <strong>Laten gaan</strong>: het bod komt bij je biedingen te staan.<br>
                • <strong>Overtuigen</strong>: nieuw contract met 25% loonsverhoging (+1 seizoen); hij gaat waarschijnlijk akkoord.<br>
                • <strong>Weigeren</strong>: hij blijft, maar de sfeer en zijn vorm lijden eronder.`,
            buttons: [
                { label: 'Weigeren', class: 'danger', onClick: () => {
                    p.form = Math.max(-3, (p.form || 0) - 2);
                    s.club.morale = Math.max(0, (s.club.morale ?? 60) - 6);
                    UI.toast(`😠 ${p.name} is boos: vorm en moraal omlaag`); Store.save(); UI.render();
                } },
                { label: 'Overtuigen', class: 'secondary', onClick: () => {
                    p.wageBonus = (p.wageBonus || 0) + 0.25; p.contractYears = (p.contractYears || 1) + 1; this.recalcPlayer(p);
                    if(Math.random() < 0.7) UI.toast(`🤝 ${p.name} blijft en tekent bij`);
                    else { p.form = Math.max(-3, (p.form || 0) - 1); UI.toast(`😒 ${p.name} tekent, maar is niet helemaal overtuigd`); }
                    Store.save(); UI.render();
                } },
                { label: 'Laten gaan', class: 'primary', onClick: () => {
                    s.incomingOffers = s.incomingOffers.filter(o => o.playerId !== p.id);
                    s.incomingOffers.push({ id: UTILS.rid(), playerId: p.id, playerName: p.name, club: suitor.name, amount });
                    s.ui.currentTab = 'transfers'; Store.save(); UI.render();
                } }
            ]
        });
        UI._processModalQueue();
    }
};
