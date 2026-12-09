// Sponsoring 2.0: sponsorplekken (borst, mouw, rug, stadionnaam), reclameborden,
// vaste of prestatiecontracten, sponsortevredenheid en de visuals (tenue, lichtkrant).
// Deze methodes worden in engine.js aan het Engine-object toegevoegd (Object.assign),
// dus `this` is overal het Engine-object. Ze vervangen de oude shirt/stadion-functies.
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Store } from './store.js';
import { UI } from './ui.js';

const SLOT_KEYS = ['shirt', 'sleeve', 'back', 'stadium'];
const TIER_LABELS = { 1: 'Lokaal', 2: 'Regionaal', 3: 'Nationaal', 4: 'Internationaal' };

// Kleine HTML-escape voor namen in markup
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const SponsorMethods = {

    // ------------------------------------------------------------------
    // BASIS
    // ------------------------------------------------------------------
    sponsorFieldKeys(type) {
        const slot = CONFIG.sponsorSlots[type] || CONFIG.sponsorSlots.shirt;
        return { sponsor: slot.field, offers: slot.offers };
    },

    getSponsor(type) {
        return Store.state.club[this.sponsorFieldKeys(type).sponsor] || null;
    },

    tierLabel(t) { return TIER_LABELS[t] || ''; },

    // Welke merkniveaus passen bij je divisie (en reputatie)?
    allowedTiers(forBoards = false) {
        const div = Store.state.club.division;
        const rep = Store.state.manager ? Store.state.manager.reputation : 50;
        const map = forBoards
            ? { 5: [1], 4: [1], 3: [1, 2], 2: [2, 3], 1: [3] }
            : { 5: [1], 4: [1, 2], 3: [2, 3], 2: [3], 1: [3, 4] };
        const tiers = [...(map[div] || [1])];
        if(!forBoards && rep >= 75 && tiers[tiers.length - 1] < 4) tiers.push(tiers[tiers.length - 1] + 1);
        return tiers;
    },

    // Branches die al bezet zijn door een shirt- of stadionsponsor
    takenCategories(exceptType = null) {
        const cats = new Set();
        SLOT_KEYS.forEach(t => {
            if(t === exceptType) return;
            const s = this.getSponsor(t);
            if(s && s.category) cats.add(s.category);
        });
        return cats;
    },

    activeSponsorNames() {
        const names = new Set();
        SLOT_KEYS.forEach(t => { const s = this.getSponsor(t); if(s) names.add(s.brand || s.name); });
        (Store.state.club.boards || []).forEach(b => names.add(b.name));
        return names;
    },

    pickBrands(tiers, count, excludeCats, excludeNames) {
        let pool = CONFIG.brands.filter(b => tiers.includes(b.tier) && !excludeCats.has(b.cat) && !excludeNames.has(b.name));
        if(pool.length < count) pool = CONFIG.brands.filter(b => tiers.includes(b.tier) && !excludeNames.has(b.name));
        return UTILS.shuffle(pool).slice(0, count);
    },

    // ------------------------------------------------------------------
    // AANBIEDINGEN
    // ------------------------------------------------------------------
    slotBaseAmount(type) {
        const f = 6 - Store.state.club.division;
        if(type === 'stadium') return this.getStadiumSponsorBase(f, Store.state.club.facilities.stadium);
        return CONFIG.sponsorSlots[type].base * f;
    },

    generateSlotOffers(type) {
        const slot = CONFIG.sponsorSlots[type];
        const tiers = this.allowedTiers();
        const brands = this.pickBrands(tiers, 3, this.takenCategories(type), this.activeSponsorNames());
        const base = this.slotBaseAmount(type);
        Store.state.club[slot.offers] = brands.map(b => {
            const tierBonus = 1 + 0.08 * tiers.indexOf(b.tier);       // hoger merkniveau betaalt iets meer
            const amount = Math.max(500, Math.round(base * tierBonus * (0.9 + Math.random() * 0.3) / 100) * 100);
            const name = type === 'stadium' ? `${b.name} ${UTILS.choice(CONFIG.stadiumSuffixes)}` : b.name;
            return {
                id: UTILS.rid(), name, brand: b.name, category: b.cat, tier: b.tier,
                amount, duration: UTILS.rand(slot.dur[0], slot.dur[1]), negotiated: false
            };
        });
    },

    // Oude namen blijven werken (worden op meerdere plekken aangeroepen)
    generateShirtSponsorOffers() { this.generateSlotOffers('shirt'); },
    generateStadiumSponsorOffers() { this.generateSlotOffers('stadium'); },

    // Prestatievariant van een aanbod: 70% vast + bonussen
    performanceTerms(amount) {
        const P = CONFIG.sponsorPerformance;
        return {
            fixed: Math.round(amount * P.fixedShare / 100) * 100,
            winBonus: Math.round(amount * P.winBonus / 100) * 100,
            promoBonus: Math.round(amount * P.promoBonus / 1000) * 1000,
            cupBonus: Math.round(amount * P.cupBonus / 1000) * 1000,
        };
    },

    // action: 'accept' (vast), 'accept_perf' (prestatie) of 'negotiate'
    negotiateSponsor(type, id, action) {
        const keys = this.sponsorFieldKeys(type);
        const slot = CONFIG.sponsorSlots[type];
        const offersArr = Store.state.club[keys.offers] || [];
        const offerIdx = offersArr.findIndex(o => o.id === id);
        if(offerIdx === -1) return;
        const offer = offersArr[offerIdx];

        if(action === 'accept' || action === 'accept_perf') {
            // Exclusiviteit: geen twee merken uit dezelfde branche op shirt/stadion
            const taken = this.takenCategories(type);
            if(offer.category && taken.has(offer.category)) {
                const clash = SLOT_KEYS.map(t => this.getSponsor(t)).find(s => s && s.category === offer.category);
                offersArr.splice(offerIdx, 1);
                if(offersArr.length === 0) this.generateSlotOffers(type);
                Store.save(); UI.render();
                return UI.alert("🚫 Branchebotsing", `<strong>${esc(offer.brand || offer.name)}</strong> wil niet naast <strong>${esc(clash ? clash.name : 'een concurrent')}</strong> (zelfde branche: ${esc(offer.category)}). Het aanbod is ingetrokken.`);
            }
            const perf = action === 'accept_perf';
            const terms = this.performanceTerms(offer.amount);
            Store.state.club[keys.sponsor] = {
                name: offer.name, brand: offer.brand || offer.name, category: offer.category, tier: offer.tier,
                amount: perf ? terms.fixed : offer.amount, baseAmount: offer.amount,
                weeksLeft: offer.duration, duration: offer.duration,
                contract: perf ? 'performance' : 'fixed',
                winBonus: perf ? terms.winBonus : 0, promoBonus: perf ? terms.promoBonus : 0, cupBonus: perf ? terms.cupBonus : 0,
                satisfaction: 60
            };
            Store.state.club[keys.offers] = []; // andere aanbiedingen vervallen
            this.addNews(`${slot.icon} ${esc(offer.brand || offer.name)} wordt ${slot.newsLabel} van ${esc(Store.state.club.name)}.`, 'sponsor');
            Store.save(); UI.render();
            const extra = perf ? `<br>+ ${UTILS.fmtMoney(terms.winBonus)} per overwinning, ${UTILS.fmtMoney(terms.promoBonus)} bij promotie, ${UTILS.fmtMoney(terms.cupBonus)} bij bekerwinst.` : '';
            UI.alert("🤝 Deal!", `${slot.label}: je hebt getekend bij <strong>${esc(offer.name)}</strong> voor <strong>${UTILS.fmtMoney(perf ? terms.fixed : offer.amount)}</strong> per week${perf ? ' (prestatiecontract)' : ''}.${extra}`);
        }
        else if(action === 'negotiate') {
            if(offer.negotiated) return;
            if(Math.random() < 0.4) {
                offersArr.splice(offerIdx, 1);
                if(offersArr.length === 0) this.generateSlotOffers(type);
                Store.save(); UI.render();
                UI.alert("😡 Onderhandeling mislukt", `${esc(offer.name)} vond je te hebberig en heeft het aanbod ingetrokken.`);
            } else {
                offer.amount = Math.round(offer.amount * (1.1 + Math.random() * 0.15) / 100) * 100;
                offer.negotiated = true;
                Store.save(); UI.render();
                UI.alert("📈 Succes!", `${esc(offer.name)} verhoogt het bod naar <strong>${UTILS.fmtMoney(offer.amount)}</strong> per week.`);
            }
        }
    },

    // ------------------------------------------------------------------
    // RECLAMEBORDEN
    // ------------------------------------------------------------------
    getBoardSlots(stadiumLevel = Store.state.club.facilities.stadium) {
        return Math.min(CONFIG.boards.maxSlots, 1 + stadiumLevel);
    },

    getBoardAmount(stadiumLevel = Store.state.club.facilities.stadium) {
        const f = 6 - Store.state.club.division;
        return Math.round(CONFIG.boards.basePerHomeMatch * f * (1 + 0.15 * (stadiumLevel - 1)) / 100) * 100;
    },

    topUpBoardOffers() {
        const c = Store.state.club;
        if(!Array.isArray(c.boards)) c.boards = [];
        if(!Array.isArray(c.boardOffers)) c.boardOffers = [];
        const free = this.getBoardSlots() - c.boards.length;
        const want = Math.max(0, Math.min(free + 1, 4)) - c.boardOffers.length;
        if(want <= 0) return;
        const taken = new Set([...c.boards.map(b => b.name), ...c.boardOffers.map(b => b.name), ...this.activeSponsorNames()]);
        const brands = this.pickBrands(this.allowedTiers(true), want, new Set(), taken);
        const base = this.getBoardAmount();
        brands.forEach(b => c.boardOffers.push({
            id: UTILS.rid(), name: b.name, category: b.cat, tier: b.tier,
            amount: Math.round(base * (0.85 + Math.random() * 0.3) / 100) * 100,
            duration: UTILS.rand(17, 38)
        }));
    },

    signBoard(id) {
        const c = Store.state.club;
        const idx = (c.boardOffers || []).findIndex(o => o.id === id);
        if(idx === -1) return;
        if(c.boards.length >= this.getBoardSlots()) return UI.toast("Alle reclameborden zijn bezet. Upgrade je stadion voor meer borden.");
        const o = c.boardOffers.splice(idx, 1)[0];
        c.boards.push({ id: o.id, name: o.name, category: o.category, tier: o.tier, amount: o.amount, weeksLeft: o.duration });
        this.topUpBoardOffers();
        Store.save(); UI.render();
        UI.toast(`📺 Reclamebord verkocht aan ${o.name}`);
    },

    // ------------------------------------------------------------------
    // WEKELIJKSE AFREKENING
    // ------------------------------------------------------------------
    // Aangeroepen in processMatchday (vóór de wedstrijden): vaste bedragen, reclameborden
    // bij een thuiswedstrijd, aflopende contracten en verlengingen.
    processSponsorWeek(report) {
        const c = Store.state.club;
        this.ensureSponsorState();

        SLOT_KEYS.forEach(type => {
            const slot = CONFIG.sponsorSlots[type];
            const s = this.getSponsor(type);
            if(!s) {
                if((c[slot.offers] || []).length === 0) this.generateSlotOffers(type);
                return;
            }
            report.income += s.amount;
            report.breakdown.push({ txt: `${slot.short} (${s.name})${s.contract === 'performance' ? ' — prestatie' : ''}`, amt: s.amount });
            s.weeksLeft--;
            if(s.weeksLeft <= 0) this.handleSponsorExpiry(type);
        });

        // Reclameborden: betalen per thuiswedstrijd, lopen elke week af
        const next = this.getMyNextMatch();
        if(next && next.isHome && c.boards.length > 0) {
            const sum = c.boards.reduce((a, b) => a + b.amount, 0);
            report.income += sum;
            report.breakdown.push({ txt: `Reclameborden (${c.boards.length})`, amt: sum });
        }
        const expired = [];
        c.boards.forEach(b => { b.weeksLeft--; if(b.weeksLeft <= 0) expired.push(b.name); });
        if(expired.length) {
            c.boards = c.boards.filter(b => b.weeksLeft > 0);
            UI.toast(`📺 Contract reclamebord afgelopen: ${expired.join(', ')}`);
        }
        this.topUpBoardOffers();
    },

    handleSponsorExpiry(type) {
        const slot = CONFIG.sponsorSlots[type];
        const keys = this.sponsorFieldKeys(type);
        const c = Store.state.club;
        const s = c[keys.sponsor];
        c[keys.sponsor] = null;
        const sat = s.satisfaction ?? 60;

        if(sat >= 65) {
            // Tevreden sponsor wil verlengen, met opslag
            const raise = Math.round((sat - 50) / 2); // 65 → +8%, 100 → +25%
            // Opslag, maar nooit meer dan 1,5× de normale marktwaarde van deze plek
            const cap = this.slotBaseAmount(type) * 1.5;
            const newBase = Math.round(Math.min(cap, (s.baseAmount || s.amount) * (1 + raise / 100)) / 100) * 100;
            const duration = UTILS.rand(slot.dur[0], slot.dur[1]);
            const clubIdAtEvent = c.id;
            const terms = this.performanceTerms(newBase);
            UI.confirm(`${slot.icon} ${s.brand || s.name} wil verlengen`,
                `Je ${slot.label.toLowerCase()} <strong>${esc(s.name)}</strong> is tevreden (${sat}/100) en biedt een nieuw contract van <strong>${duration} weken</strong>:<br><br>
                 ${s.contract === 'performance'
                    ? `Prestatiecontract: <strong>${UTILS.fmtMoney(terms.fixed)}</strong>/wk + ${UTILS.fmtMoney(terms.winBonus)} per overwinning`
                    : `<strong>${UTILS.fmtMoney(newBase)}</strong>/wk`} (+${raise}%).`,
                () => {
                    if(Store.state.club.id !== clubIdAtEvent || Store.state.manager.unemployed || c[keys.sponsor]) return;
                    c[keys.sponsor] = { ...s, baseAmount: newBase, amount: s.contract === 'performance' ? terms.fixed : newBase,
                        winBonus: s.contract === 'performance' ? terms.winBonus : 0, promoBonus: s.contract === 'performance' ? terms.promoBonus : 0,
                        cupBonus: s.contract === 'performance' ? terms.cupBonus : 0, weeksLeft: duration, duration, satisfaction: 60 };
                    c[keys.offers] = [];
                    this.addNews(`${slot.icon} ${esc(s.brand || s.name)} verlengt bij ${esc(c.name)} (+${raise}%).`, 'sponsor');
                    Store.save(); UI.render();
                },
                { yesLabel: "Verlengen", noLabel: "Afwijzen" });
            this.generateSlotOffers(type); // alternatieven als je afwijst
        } else {
            this.generateSlotOffers(type);
            if(sat < 40) {
                this.addNews(`${slot.icon} ${esc(s.brand || s.name)} stopt ontevreden als ${slot.newsLabel} van ${esc(c.name)}.`, 'sponsor');
                UI.alert(`${slot.icon} Sponsor vertrekt`, `<strong>${esc(s.name)}</strong> was ontevreden (${sat}/100) en verlengt niet. Bekijk de nieuwe aanbiedingen bij Sponsors.`);
            } else {
                UI.toast(`${slot.short}: contract met ${s.name} afgelopen`);
            }
        }
    },

    // Na de wedstrijd van deze ronde: tevredenheid en winstbonussen
    processSponsorResults(report) {
        const my = (Store.state.results || []).find(r => r.isYou);
        if(!my) return;
        const home = my.home === Store.state.club.name;
        const [h, a] = my.score;
        const mine = home ? h : a, theirs = home ? a : h;
        const won = mine > theirs, lost = mine < theirs;
        const morale = Store.state.club.morale ?? 60;

        SLOT_KEYS.forEach(t => {
            const s = this.getSponsor(t);
            if(!s) return;
            let d = won ? 3 : lost ? -3 : 0;
            if(my.derby) d *= 2;
            if(morale >= 75) d += 1; else if(morale <= 35) d -= 1;
            s.satisfaction = Math.max(0, Math.min(100, (s.satisfaction ?? 60) + d));
        });

        if(won) {
            const bonus = this.paySponsorBonus('win');
            if(bonus > 0 && report) { report.income += bonus; report.breakdown.push({ txt: "Sponsorbonus (overwinning)", amt: bonus }); }
        }
    },

    // Bonussen van prestatiecontracten: 'win', 'promotion' of 'cup'. Bedrag gaat direct naar het budget.
    paySponsorBonus(kind) {
        const field = { win: 'winBonus', promotion: 'promoBonus', cup: 'cupBonus' }[kind];
        let total = 0;
        SLOT_KEYS.forEach(t => {
            const s = this.getSponsor(t);
            if(s && s.contract === 'performance' && s[field]) {
                total += s[field];
                if(kind !== 'win') s.satisfaction = Math.min(100, (s.satisfaction ?? 60) + 10);
            }
        });
        if(total > 0) {
            Store.state.club.budget += total;
            if(kind !== 'win') this.addNews(`💶 Sponsors keren ${UTILS.fmtMoney(total)} bonus uit aan ${esc(Store.state.club.name)} (${kind === 'cup' ? 'bekerwinst' : 'promotie'}).`, 'sponsor');
        }
        return total;
    },

    // Bij promotie/kampioenschap/beker: tevreden sponsors
    boostSponsorSatisfaction(amount) {
        SLOT_KEYS.forEach(t => { const s = this.getSponsor(t); if(s) s.satisfaction = Math.max(0, Math.min(100, (s.satisfaction ?? 60) + amount)); });
    },

    // Zorg dat alle velden bestaan (nieuw spel, oude saves, clubwissel)
    ensureSponsorState() {
        const c = Store.state.club;
        SLOT_KEYS.forEach(t => {
            const slot = CONFIG.sponsorSlots[t];
            if(c[slot.field] === undefined) c[slot.field] = null;
            if(!Array.isArray(c[slot.offers])) c[slot.offers] = [];
            const s = c[slot.field];
            if(s) { // oude sponsorobjecten aanvullen
                if(!s.contract) s.contract = 'fixed';
                if(s.satisfaction === undefined) s.satisfaction = 60;
                if(!s.brand) s.brand = t === 'stadium' ? s.name.replace(/\s+(Stadion|Arena|Park)$/, '') : s.name;
                if(!s.category) { const b = CONFIG.brands.find(x => x.name === s.brand); s.category = b ? b.cat : 'overig'; s.tier = b ? b.tier : 1; }
                if(!s.baseAmount) s.baseAmount = s.amount;
            }
        });
        if(!Array.isArray(c.boards)) c.boards = [];
        if(!Array.isArray(c.boardOffers)) c.boardOffers = [];
    },

    resetSponsors() {
        const c = Store.state.club;
        SLOT_KEYS.forEach(t => { const slot = CONFIG.sponsorSlots[t]; c[slot.field] = null; c[slot.offers] = []; });
        c.boards = []; c.boardOffers = [];
        SLOT_KEYS.forEach(t => this.generateSlotOffers(t));
        this.topUpBoardOffers();
    },

    totalSponsorIncomePerWeek() {
        let sum = 0;
        SLOT_KEYS.forEach(t => { const s = this.getSponsor(t); if(s) sum += s.amount; });
        sum += (Store.state.club.boards || []).reduce((a, b) => a + b.amount, 0) / 2; // ±1 thuiswedstrijd per 2 weken
        return Math.round(sum);
    },

    // ------------------------------------------------------------------
    // VISUALS
    // ------------------------------------------------------------------
    getClubColors(name) {
        const colors = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#1f2937', '#a855f7', '#f97316', '#f3f4f6', '#06b6d4'];
        const hash = UTILS.hashString(name || 'Club');
        return { main: colors[hash % colors.length], sec: colors[(hash + 1) % colors.length] };
    },

    _textOn(bg) {
        const light = ['#eab308', '#f3f4f6', '#22c55e', '#06b6d4', '#f97316'];
        return light.includes(bg) ? '#111827' : '#ffffff';
    },

    // Tenue als SVG: side = 'front' of 'back'
    renderKit(side = 'front', opts = {}) {
        const c = Store.state.club;
        const { main, sec } = this.getClubColors(c.name);
        const shirt = this.getSponsor('shirt'), sleeve = this.getSponsor('sleeve'), back = this.getSponsor('back');
        const raw = (s) => String((s && (s.brand || s.name)) || '').toUpperCase();
        const fit = (txt, w, max) => Math.max(5, Math.min(max, Math.floor(w / Math.max(1, txt.length) * 1.75)));
        // Lange namen over twee regels (op een spatie), zodat ze niet worden afgekapt
        const lines = (txt, maxLen) => {
            if(txt.length <= maxLen || !txt.includes(' ')) return [txt];
            const words = txt.split(' '); let a = '';
            while(words.length && (a + ' ' + words[0]).trim().length <= Math.ceil(txt.length / 2) + 2) a = (a + ' ' + words.shift()).trim();
            if(!a) a = words.shift();
            return [a, words.join(' ')].filter(Boolean);
        };
        const textBlock = (txt, cx, cy, w, max, maxLen, color, weight = 700) => {
            const ls = lines(txt, maxLen);
            const fs = Math.min(...ls.map(l => fit(l, w, max)));
            const startY = cy - (ls.length - 1) * fs * 0.55;
            return ls.map((l, i) => `<text x="${cx}" y="${startY + i * fs * 1.1}" text-anchor="middle" dominant-baseline="middle" font-size="${fs}" font-weight="${weight}" fill="${color}" font-family="sans-serif">${esc(l)}</text>`).join('');
        };
        const body = side === 'front'
            ? 'M50 12 L30 22 L6 50 L26 70 L38 60 L38 160 L122 160 L122 60 L134 70 L154 50 L130 22 L110 12 Q80 30 50 12 Z'
            : 'M50 12 L30 22 L6 50 L26 70 L38 60 L38 160 L122 160 L122 60 L134 70 L154 50 L130 22 L110 12 Q80 20 50 12 Z';
        let inner = `<path d="${body}" fill="${main}" stroke="#0f172a" stroke-width="1.5"/>
            <path d="M6 50 L26 70 L38 60 L30 22 Z" fill="${sec}" opacity="0.9"/><path d="M154 50 L134 70 L122 60 L130 22 Z" fill="${sec}" opacity="0.9"/>`;
        if(side === 'front') {
            if(shirt) {
                inner += `<rect x="44" y="68" width="72" height="28" rx="3" fill="#ffffff"/>` + textBlock(raw(shirt), 80, 82, 66, 12, 12, '#0f172a');
            } else {
                inner += `<rect x="46" y="70" width="68" height="24" rx="3" fill="none" stroke="#ffffff" stroke-dasharray="4 3" opacity="0.7"/>
                    <text x="80" y="86" text-anchor="middle" font-size="9" fill="${this._textOn(main)}" opacity="0.8" font-family="sans-serif">vrij</text>`;
            }
            if(sleeve) {
                const t = raw(sleeve).split(' ')[0]; // op de mouw past alleen het eerste woord
                inner += `<g transform="rotate(-42 22 52)"><rect x="7" y="46" width="30" height="12" rx="2" fill="#ffffff"/>` + textBlock(t, 22, 52, 28, 7, 99, '#0f172a', 400) + `</g>`;
            }
            inner += `<text x="80" y="40" text-anchor="middle" font-size="10" fill="${this._textOn(main)}" font-family="sans-serif">${esc(String(c.name).slice(0, 18))}</text>`;
        } else {
            const nr = opts.number || 9;
            const nm = esc(String(opts.name || 'Speler').toUpperCase().slice(0, 12));
            inner += `<text x="80" y="44" text-anchor="middle" font-size="11" fill="${this._textOn(main)}" font-family="sans-serif">${nm}</text>
                <text x="80" y="102" text-anchor="middle" font-size="46" font-weight="700" fill="${this._textOn(main)}" font-family="sans-serif">${nr}</text>`;
            if(back) {
                inner += `<rect x="46" y="114" width="68" height="22" rx="3" fill="#ffffff"/>` + textBlock(raw(back), 80, 125, 62, 9, 12, '#0f172a', 400);
            }
        }
        const size = opts.size || 140;
        return `<svg viewBox="0 0 160 170" width="${size}" height="${Math.round(size * 170 / 160)}" role="img" aria-label="Tenue ${side === 'front' ? 'voorkant' : 'achterkant'}">${inner}</svg>`;
    },

    getStadiumName(clubName = null) {
        const c = Store.state.club;
        if(!clubName || clubName === c.name) {
            const s = this.getSponsor('stadium');
            return s ? s.name : `${c.name} Stadion`;
        }
        return `Stadion ${clubName}`;
    },

    // Namen op de lichtkrant: thuis jouw reclameborden + sponsors, uit algemene merken
    getLedNames(isHome) {
        if(isHome) {
            const names = (Store.state.club.boards || []).map(b => b.name);
            SLOT_KEYS.forEach(t => { const s = this.getSponsor(t); if(s && t !== 'stadium') names.push(s.brand || s.name); });
            return names.length ? names : ['Hier had uw reclame kunnen staan'];
        }
        const tiers = this.allowedTiers(true);
        return UTILS.shuffle(CONFIG.brands.filter(b => tiers.includes(b.tier))).slice(0, 5).map(b => b.name);
    },
};
