// Scoutingnetwerk: scouts per regio. Spelers uit een regio zonder scout zie je
// op de transfermarkt met een geschatte rating (bijv. "60-70"). Je kunt ook één
// speler los laten scouten. Na een aankoop blijkt hoe goed de schatting was.
// Deze methodes worden in engine.js aan het Engine-object toegevoegd (Object.assign).
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';

export const ScoutingMethods = {

    ensureScouting() {
        const c = Store.state.club;
        if(!c.scouts || typeof c.scouts !== 'object') c.scouts = { nl: true };
        c.scouts.nl = true; // eigen land: altijd bekend
        if(!Array.isArray(c.scoutedPlayers)) c.scoutedPlayers = [];
        return c.scouts;
    },

    regionOf(p) {
        const nat = p.nat || (Object.entries(CONFIG.nations).find(([, n]) => n.flag === p.flag) || [])[0] || 'NL';
        const r = Object.entries(CONFIG.scoutRegions).find(([, reg]) => reg.nations.includes(nat));
        return r ? r[0] : 'nl';
    },

    scoutCost(regionKey) {
        const f = 6 - Store.state.club.division;
        return Math.round(CONFIG.scoutRegions[regionKey].weeklyBase * f / 100) * 100;
    },

    singleScoutCost() {
        const f = 6 - Store.state.club.division;
        return Math.round(4000 * f * (1 - 0.5 * (this.staffQ ? this.staffQ('scout') : 0)) / 500) * 500;
    },

    isScouted(p) {
        const scouts = this.ensureScouting();
        return !!scouts[this.regionOf(p)] || Store.state.club.scoutedPlayers.includes(p.id);
    },

    // Vaste schatting per speler (verandert niet bij opnieuw renderen): 10 punten breed
    ratingRange(p) {
        const width = Math.max(2, Math.round((CONFIG.scoutRangeWidth || 10) * (1 - 0.5 * (this.staffQ ? this.staffQ('scout') : 0))));
        const shift = UTILS.hashString(p.id + 'scout') % (width + 1); // 0..width
        const lo = Math.max(20, p.ovr - shift);
        return [lo, lo + width];
    },

    ovrLabel(p) {
        if(this.isScouted(p)) return String(p.ovr);
        const [lo, hi] = this.ratingRange(p);
        return `${lo}-${hi}`;
    },

    hireScout(regionKey) {
        const scouts = this.ensureScouting();
        if(!CONFIG.scoutRegions[regionKey] || scouts[regionKey]) return;
        scouts[regionKey] = true;
        Store.save(); UI.render();
        UI.toast(`🔎 Scout aangenomen voor ${CONFIG.scoutRegions[regionKey].name}`);
    },

    fireScout(regionKey) {
        const scouts = this.ensureScouting();
        if(regionKey === 'nl' || !scouts[regionKey]) return;
        delete scouts[regionKey];
        Store.save(); UI.render();
        UI.toast(`Scout voor ${CONFIG.scoutRegions[regionKey].name} ontslagen`);
    },

    scoutPlayer(id) {
        const p = (Store.state.market || []).find(x => x.id === id);
        if(!p) return;
        this.ensureScouting();
        if(this.isScouted(p)) return;
        const cost = this.singleScoutCost();
        if(Store.state.club.budget < cost) return UI.toast("Te weinig geld voor een scoutingrapport");
        Store.state.club.budget -= cost;
        Store.state.club.scoutedPlayers.push(p.id);
        if(Store.state.club.scoutedPlayers.length > 60) Store.state.club.scoutedPlayers.shift();
        Store.save(); UI.render();
        UI.toast(`🔎 Rapport binnen: ${p.name} is OVR ${p.ovr}`);
    },

    // Wekelijkse kosten van het scoutingnetwerk (in de financiële afrekening)
    processScoutingWeek(report) {
        const scouts = this.ensureScouting();
        let total = 0;
        Object.keys(scouts).forEach(k => { if(k !== 'nl' && scouts[k] && CONFIG.scoutRegions[k]) total += this.scoutCost(k); });
        if(total > 0) {
            report.expenses += total;
            report.breakdown.push({ txt: `Scouts (${Object.keys(scouts).filter(k => k !== 'nl' && scouts[k]).length})`, amt: -total });
        }
    },

    // Tekst bij de kaartonthulling na een aankoop van een niet-gescoute speler
    _scoutRevealNote(marketEntry, player) {
        if(this.isScouted(marketEntry)) return '';
        const [lo, hi] = this.ratingRange(marketEntry);
        const mid = (lo + hi) / 2;
        const verdict = player.ovr >= mid + 3 ? '🎉 Een meevaller!' : player.ovr <= mid - 3 ? '😬 Een tegenvaller...' : '👍 Zoals verwacht.';
        return `<br><br>Geschat op <strong>${lo}-${hi}</strong>, hij blijkt <strong>${player.ovr}</strong> te zijn. ${verdict}`;
    },
};
