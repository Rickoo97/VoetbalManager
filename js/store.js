import { CONFIG } from './config.js';
import { Engine } from './engine.js';
import { UI } from './ui.js';
import { UTILS } from './utils.js';

export const Store = {
    state: {
        game: { day: 1, season: 1, over: false },
        club: { 
            id: "player_club", name: "Mijn Club", budget: CONFIG.startBudget, division: 5,
            facilities: { stadium: 1, training: 1, medical: 1 },
            tactic: "neutral",
            shirtSponsor: null, shirtSponsorOffers: [],
            stadiumSponsor: null, stadiumSponsorOffers: []
        },
        board: { 
        confidence: 80,       // Start vertrouwen
        objective: "Top 5",   // Wordt overschreven bij start seizoen
        objectiveRank: 5      // De plek die je moet halen
    },
        cup: { active: false, inTournament: false, nextRound: 0, history: [] },
        ui: { currentTab: 'welcome', viewDivision: 5, theme: 'dark' },
        finance: { lastWeek: { income: 0, expenses: 0, profit: 0, breakdown: [] } },

        news: [],
        training: { selected: [], done: false },
        history: [],
        schedules: {},       // Wedstrijdschema per divisie (round-robin)
        seasonResults: [],   // Alle gespeelde wedstrijden van JOUW club dit seizoen
        lineup: null,        // Opstelling: { gk, def: [], mid: [], att: [] }
        topScorers: {},      // { playerId: { name, club, division, goals } } — reset per seizoen
        pendingSignings: [], // Deals gesloten buiten de window, wachten tot die opengaat
        pendingSales: [],    // Idem, maar dan verkopen
        manager: {
            reputation: 50,   // 0-100, bepaalt welke vacatures beschikbaar zijn
            unemployed: false,
            browsing: false,  // vrijwillig aan het rondkijken (heeft nog wel een club)
            jobOffers: []     // [{ id, name, division }]
        },

        team: [], market: [], transferList: [], incomingOffers: [], youthAcademy: [],
        competitions: {}, results: []
    },

    init() {
        this.pickSlot(this.currentSlot());
        const saved = localStorage.getItem(this.slotKey(this.currentSlot()));
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                // Kopie van de standaardwaarden VOOR het mergen, zodat oude saves
                // ontbrekende velden (bijv. facilities.medical, tactic) terugkrijgen.
                const defaults = JSON.parse(JSON.stringify(this.state));

                // 1. Merge de basis state
                this.state = { ...this.state, ...parsed };
                // Geneste objecten aanvullen met standaardwaarden (anders vallen
                // nieuwe velden weg en kan bijv. het budget NaN worden)
                ['club', 'board', 'manager', 'ui', 'finance', 'game'].forEach(key => {
                    if(parsed[key] && typeof parsed[key] === 'object') {
                        this.state[key] = { ...defaults[key], ...parsed[key] };
                    }
                });

                // Zorg dat nieuwe state-onderdelen bestaan in oude saves
                if(!this.state.training) this.state.training = { selected: [], done: false };
                if(!Array.isArray(this.state.news)) this.state.news = [];
                if(!Array.isArray(this.state.history)) this.state.history = [];
                if(!Array.isArray(this.state.seasonResults)) this.state.seasonResults = [];
                if(!this.state.topScorers || typeof this.state.topScorers !== 'object') this.state.topScorers = {};
                if(!Array.isArray(this.state.pendingSignings)) this.state.pendingSignings = [];
                if(!Array.isArray(this.state.pendingSales)) this.state.pendingSales = [];
                if(this.state.game.over === undefined) this.state.game.over = false;
                if(!this.state.manager || typeof this.state.manager !== 'object') {
                    this.state.manager = { reputation: 50, unemployed: false, browsing: false, jobOffers: [] };
                }
                if(!Array.isArray(this.state.manager.jobOffers)) this.state.manager.jobOffers = [];

                // --- DATA MIGRATIE ---
                const upgradePlayer = (p) => {
                    // 1. Stats fix (uit vorige update)
                    if(p.att === undefined) {
                        p.att = p.ovr; p.def = p.ovr; p.spd = p.ovr;
                        if(["SP", "LB", "RB"].includes(p.pos)) { p.att += 5; p.def -= 5; }
                        if(["CV", "DM"].includes(p.pos)) { p.def += 5; p.att -= 5; }
                    }
                    // 2. Week-contracten omzetten naar seizoenscontracten
                    if(p.contractYears === undefined) {
                        const weeks = p.contract !== undefined ? p.contract : 34;
                        p.contractYears = Math.max(1, Math.min(4, Math.ceil(weeks / 34)));
                        delete p.contract;
                    }
                    // 3. Nieuw salaris-model
                    p.wage = Engine.calcWage(p);
                    // 4. Blessure/schorsing velden
                    if(p.injuredWeeks === undefined) p.injuredWeeks = 0;
                    if(p.suspended === undefined) p.suspended = 0;
                    // 5. Verborgen potentieel (spelerontwikkeling)
                    if(p.potential === undefined) Engine.assignPotential(p);
                };
                
                // Saves van vóór de nieuwe economie (3.13+) hebben nog geen carrière-object.
                // Zij krijgen eenmalig een overgangsbudget, zodat de hogere salarissen
                // niet direct een gat slaan.
                const isLegacy = !parsed.career;
                const oldWages = (this.state.team || []).reduce((s, p) => s + (p.wage || 0), 0);
                if(this.state.team) this.state.team.forEach(upgradePlayer);
                const newWages = (this.state.team || []).reduce((s, p) => s + (p.wage || 0), 0);
                if(isLegacy && newWages > oldWages && this.state.team.length > 0) {
                    const comp = Math.round((newWages - oldWages) * 15 / 1000) * 1000;
                    this.state.club.budget += comp;
                    this.state._migrationNotice = { comp, oldWages, newWages };
                }
                if(this.state.market) this.state.market.forEach(upgradePlayer);
                if(this.state.youthAcademy) this.state.youthAcademy.forEach(upgradePlayer);

                // 6. Keepers: oude saves hebben geen 'K' positie.
                //    Maak van de 2 minst aanvallende verdedigers keepers.
                if(this.state.team && this.state.team.length > 0 && !this.state.team.some(p => p.pos === "K")) {
                    const candidates = [...this.state.team]
                        .filter(p => ["CV", "DM", "VVM", "VL", "VR"].includes(p.pos))
                        .sort((a, b) => a.att - b.att);
                    candidates.slice(0, 2).forEach(p => { p.pos = "K"; });
                }

                // 7. AI-selecties: oude saves hebben nog geen individuele spelers per club
                if(this.state.competitions && this.state.competitions[1]) {
                    Engine.generateAISquads();
                }

                // 8. Oude "game over" saves (vóór het ontslag/vacature-systeem) omzetten
                //    naar de nieuwe werkloos-status i.p.v. permanent vastzitten.
                if(this.state.game.over) {
                    this.state.game.over = false;
                    this.state.manager.unemployed = true;
                    this.state.manager.reputation = Math.max(0, (this.state.manager.reputation || 50) - 8);
                    this.state.team = [];
                    if(this.state.competitions && this.state.competitions[1]) {
                        Engine.generateJobOffers();
                    }
                }
                // --------------------------------------------
                
                // 2. Merge complexe objecten apart (zodat nieuwe features niet overschreven worden)
                if(parsed.club) {
                    // Zorg dat facilities behouden blijven, maar nieuwe facilities ook werken
                    this.state.club.facilities = { ...defaults.club.facilities, ...(parsed.club.facilities || {}) };
                    // Clubnaam opschonen: wordt in HTML gebruikt (ook bij geïmporteerde saves)
                    this.state.club.name = String(this.state.club.name || "Mijn Club FC").replace(/[<>&"']/g, "").slice(0, 30) || "Mijn Club FC";
                }

                // 2b. Sponsors: oude saves hadden één 'sponsor'/'sponsorOffers' (shirt).
                //     Migreer naar shirtSponsor en zorg dat de nieuwe stadionsponsor bestaat.
                if(this.state.club.sponsor !== undefined || this.state.club.sponsorOffers !== undefined) {
                    if(this.state.club.shirtSponsor === undefined) this.state.club.shirtSponsor = this.state.club.sponsor || null;
                    if(!Array.isArray(this.state.club.shirtSponsorOffers) || this.state.club.shirtSponsorOffers.length === 0) {
                        this.state.club.shirtSponsorOffers = this.state.club.sponsorOffers || [];
                    }
                    delete this.state.club.sponsor;
                    delete this.state.club.sponsorOffers;
                }
                if(this.state.club.shirtSponsor === undefined) this.state.club.shirtSponsor = null;
                if(!Array.isArray(this.state.club.shirtSponsorOffers)) this.state.club.shirtSponsorOffers = [];
                if(this.state.club.stadiumSponsor === undefined) this.state.club.stadiumSponsor = null;
                if(!Array.isArray(this.state.club.stadiumSponsorOffers)) this.state.club.stadiumSponsorOffers = [];
                if(this.state.team && this.state.team.length > 0 && !this.state.club.stadiumSponsor && this.state.club.stadiumSponsorOffers.length === 0) {
                    Engine.generateStadiumSponsorOffers();
                }
                // Scoutingnetwerk (3.19)
                if(this.state.team && this.state.team.length > 0) Engine.ensureScouting();
                // Sponsoring 2.0 (3.17): mouw/rug, reclameborden, tevredenheid
                if(this.state.team && this.state.team.length > 0) {
                    Engine.ensureSponsorState();
                    if(!this.state.club.sleeveSponsor && this.state.club.sleeveSponsorOffers.length === 0) Engine.generateSlotOffers('sleeve');
                    if(!this.state.club.backSponsor && this.state.club.backSponsorOffers.length === 0) Engine.generateSlotOffers('back');
                    Engine.topUpBoardOffers();
                }

                // 3. Cup check (voor oude saves die nog geen cup hadden)
                if(!this.state.cup) {
                    this.state.cup = { active: false, inTournament: false, nextRound: 0, history: [] };
                }

                // 4. Schema check: oude saves hebben nog geen wedstrijdschema
                const hasComps = this.state.competitions && this.state.competitions[1];
                const hasSchedule = this.state.schedules && this.state.schedules[1];
                if(hasComps && !hasSchedule) {
                    Engine.generateAllSchedules();
                }

                // 4a. Speelstijlen van AI-clubs (nieuw in 3.13)
                if(hasComps) Engine.assignAIStyles(true);
                // 4a2. Carrière/mijlpalen en rivaal (nieuw in 3.15)
                Engine.ensureCareer();
                if(hasComps && this.state.team && this.state.team.length > 0) Engine.assignRival();

                // 8b. Nieuwe transferprijzen (3.27): alle waardes opnieuw; oude biedingen kloppen niet meer
                if(this.state.team && this.state.team.length > 0 && this.state.priceVersion !== 2) {
                    Engine.refreshValues(true);
                    this.state.incomingOffers = [];
                    this.state.priceVersion = 2;
                    this.pricesChanged = true;
                }

                // 4b. Opstelling: genereer automatisch als die nog niet bestaat
                if(this.state.team && this.state.team.length > 0 && !this.state.lineup) {
                    Engine.autoPickLineup();
                }

                // 5. UI check: als we op 'welcome' staan maar wel een team hebben -> ga naar dashboard
                if(this.state.ui.currentTab === 'welcome' && this.state.team && this.state.team.length > 0) {
                    this.state.ui.currentTab = 'dashboard';
                }
                this._restoreTab();

            } catch (e) { 
                console.error("Savegame corrupt of verouderd:", e);
                this.state.ui.currentTab = 'welcome'; 
            }
        } else { 
            this.state.ui.currentTab = 'welcome'; 
        }
        
        // Pas het thema direct toe bij het laden
        UI.applyTheme();
    },

    // De naam wordt in HTML gebruikt, dus geen speciale tekens
    cleanClubName: (name) => (name || "").replace(/[<>&"']/g, "").trim().slice(0, 30) || "Mijn Club FC",

    startGame(customName, mode = 'easy', colors = null) {
        const diff = CONFIG.difficulties[mode] || CONFIG.difficulties.easy;
        this.state.game.mode = CONFIG.difficulties[mode] ? mode : 'easy';
        this.state.club.name = this.cleanClubName(customName);
        this.state.clubColors = colors ? { [this.state.club.name]: colors } : {}; // zie UTILS.clubColors
        this.state.club.budget = diff.startBudget;
        this.state.club.facilities = { stadium: 1, training: 1, medical: 1 };
        this.state.club.tactic = "neutral";
        this.state.game.day = 1;
        this.state.game.season = 1;
        this.state.game.over = false;
        this.state.club.division = 5;
        this.state.ui.viewDivision = 5;
        this.state.ui.currentTab = 'dashboard';
        
        // Genereer nieuwe data via de Engine
        this.state.team = Engine.generateSquad(18);
        this.state.market = [];
        this.state.transferList = [];
        this.state.incomingOffers = [];
        this.state.youthAcademy = []; this.state.youth = null;
        this.state.training = { selected: [], done: false };
        this.state.backup = null;
        this.state.priceVersion = 2;
        this.state.club.midweek = 'strong'; this.state.club.autoLineup = false;
        this.state.news = [];
        this.state.history = [];
        this.state.clubHistory = {};
        this.state.europe = null;
        this.state.staff = {}; this.state.staffMarket = null;
        this.state.transferLog = []; this.state.rumors = []; this.state.sellOn = []; this.state.loanedOut = [];
        this.state.tutorial = { checklist: true, tips: true, visited: {}, flags: {}, tipsSeen: {} };
        this.state.seasonResults = [];
        this.state.results = [];
        this.state.topScorers = {};
        this.state.pendingSignings = [];
        this.state.pendingSales = [];
        this.state.manager = { reputation: 50, unemployed: false, browsing: false, jobOffers: [] };
        
        this.state.competitions = Engine.generateAllDivisions();
        Engine.generateAISquads();
        this.state.market = Engine.refreshMarket(15);
        Engine.generateAllSchedules();
        Engine.assignAIStyles();
        Engine.autoPickLineup();
        this.state.career = null;
        this.state.club.rivalId = null;
        this.state.club.morale = 60;
        Engine.ensureCareer();
        Engine.assignRival(true);
        Engine.snapshotSeasonStart();
        Engine.resetSponsors(); // alle sponsorplekken leeg + aanbiedingen + reclameborden
        this.state.club.scouts = { nl: true }; this.state.club.scoutedPlayers = [];
        // Makkelijke modus: beste shirtsponsor-aanbieding meteen getekend, voor een heel seizoen
        if(diff.autoShirtSponsor && this.state.club.shirtSponsorOffers.length > 0) {
            const best = this.state.club.shirtSponsorOffers.reduce((a, b) => a.amount > b.amount ? a : b);
            this.state.club.shirtSponsor = { name: best.name, brand: best.brand, category: best.category, tier: best.tier, amount: best.amount, baseAmount: best.amount, weeksLeft: Engine.getSeasonLength(), contract: 'fixed', satisfaction: 60 };
            this.state.club.shirtSponsorOffers = [];
        }
        if(diff.autoStadiumSponsor) Engine.generateSlotOffers('stadium'); // opnieuw, zonder de branche van de hoofdsponsor
        if(diff.autoStadiumSponsor && this.state.club.stadiumSponsorOffers.length > 0) {
            const best = this.state.club.stadiumSponsorOffers.reduce((a, b) => a.amount > b.amount ? a : b);
            this.state.club.stadiumSponsor = { name: best.name, brand: best.brand, category: best.category, tier: best.tier, amount: best.amount, baseAmount: best.amount, weeksLeft: Engine.getSeasonLength(), contract: 'fixed', satisfaction: 60 };
            this.state.club.stadiumSponsorOffers = [];
        }
        Engine.initCupSeason();

        Engine.determineObjective()
        this.save();
        UI.render(); 
    },

    save(showToast = false) { 
        // Nooit opslaan midden in een wedstrijd (rust): dan zou een herlaadactie de ronde half bewaren
        if(Engine._pendingMatch || this._closing) return;
        try {
            this._write(this.currentSlot(), JSON.stringify(this.state));
        } catch(e) {
            UI.toast("⚠️ Opslaan mislukt: de opslag van je browser is vol.");
            return;
        }
        if(showToast) UI.toast("Spel opgeslagen"); 
    },
    
    wipe() {
        this._erase(this.currentSlot());
        this._reload();
    },

    // Elke keer opslaan krijgt een eigen stempel. Klopt die niet meer, dan is het spel in een
    // ander venster verder gespeeld (tabblad én app) en laadt dit venster de nieuwste stand.
    _stampKey(n) { return this.slotKey(n) + '_t'; },
    _write(n, json) {
        localStorage.setItem(this.slotKey(n), json);
        this._stamp = UTILS.rid();
        this._slot = n;
        localStorage.setItem(this._stampKey(n), this._stamp);
    },
    _erase(n) { ['', '_t', '_rust'].forEach(x => localStorage.removeItem(this.slotKey(n) + x)); },
    changedElsewhere() { return this.currentSlot() !== this._slot || localStorage.getItem(this._stampKey(this._slot)) !== this._stamp; },
    pickSlot(n) {
        if(n !== this.currentSlot()) localStorage.setItem("ovm_current_slot", String(n));
        this._slot = n;
        this._stamp = localStorage.getItem(this._stampKey(n));
    },
    // Ander spel in dit venster: opnieuw laden, en dan niet naar het scherm van het vorige spel
    _reload() { this._closing = true; localStorage.removeItem('ovm_tab'); location.reload(); },

    // Telefoon sloot de app af? Dan verder op het scherm waar je was; na een paar uur begin je bij Overzicht
    rememberTab() { if(!this._closing && this.state.ui.currentTab !== 'welcome') localStorage.setItem('ovm_tab', `${this.state.ui.currentTab}|${Date.now()}`); },
    _restoreTab() {
        const [tab, at] = (localStorage.getItem('ovm_tab') || '').split('|');
        if(tab && this.state.team && this.state.team.length > 0) this.state.ui.currentTab = Date.now() - at < 4 * 60 * 60 * 1000 ? tab : 'dashboard';
    },
    halftimeKey() { return this.slotKey(this.currentSlot()) + '_rust'; }, // zie Engine.keepHalftime

    // --- SAVE-SLOTS (3 losse carrières) ---
    // Slot 1 gebruikt de oude sleutel, zodat bestaande saves vanzelf in slot 1 staan.
    SLOT_COUNT: 3,
    slotKey(n) { return n === 1 ? "ovm_save_v36" : `ovm_save_v36_slot${n}`; },
    currentSlot() {
        const n = parseInt(localStorage.getItem("ovm_current_slot") || "1", 10);
        return n >= 1 && n <= this.SLOT_COUNT ? n : 1;
    },
    getSlotSummaries() {
        const out = [];
        for(let n = 1; n <= this.SLOT_COUNT; n++) {
            let info = null;
            try {
                const raw = localStorage.getItem(this.slotKey(n));
                if(raw) {
                    const s = JSON.parse(raw);
                    if(s && s.club && Array.isArray(s.team) && s.team.length > 0) {
                        info = { club: s.club.name, colors: UTILS.clubColors(s.club.name, s.clubColors || {}), division: s.club.division, season: s.game ? s.game.season : 1, day: s.game ? s.game.day : 1,
                                 mode: s.game ? s.game.mode : null, unemployed: !!(s.manager && s.manager.unemployed) };
                    }
                }
            } catch(e) { info = null; }
            out.push({ slot: n, info, current: n === this.currentSlot() });
        }
        return out;
    },
    // Wissel naar een ander slot (huidig spel wordt eerst bewaard)
    switchSlot(n) {
        if(n === this.currentSlot()) return;
        if(this.state.team && this.state.team.length > 0) this.save();
        localStorage.setItem("ovm_current_slot", String(n));
        this._reload();
    },
    deleteSlot(n) {
        this._erase(n);
        if(n === this.currentSlot()) this._reload();
        else UI.render();
    },
    hasGames() { return this.getSlotSummaries().some(s => s.info); },

    // Alle slots samen als tekst, om je carrières in één keer mee te nemen naar de app op je beginscherm
    BUNDLE: 'VOETBALMANAGER',
    exportGames() {
        const games = {};
        for(let n = 1; n <= this.SLOT_COUNT; n++) {
            const raw = localStorage.getItem(this.slotKey(n));
            if(raw) games[n] = JSON.parse(raw);
        }
        return this.BUNDLE + JSON.stringify({ slot: this.currentSlot(), games });
    },
    importGames(text) {
        if(!text.startsWith(this.BUNDLE)) return this.importSave(text); // losse save-code
        try {
            const { slot, games } = JSON.parse(text.slice(this.BUNDLE.length));
            const list = Object.entries(games).filter(([n, g]) => +n >= 1 && +n <= this.SLOT_COUNT && g.club && Array.isArray(g.team));
            if(!list.length) throw new Error("geen spel");
            list.forEach(([n, g]) => this._write(+n, JSON.stringify(g)));
            localStorage.setItem("ovm_current_slot", String(games[slot] ? slot : list[0][0]));
            this._reload();
        } catch(e) {
            UI.toast("❌ Dit is geen spel van VoetbalManager. Kopieer het opnieuw.");
        }
    },

    // Save als tekst-code (voor overzetten naar een ander apparaat)
    exportSave() {
        return btoa(unescape(encodeURIComponent(JSON.stringify(this.state))));
    },

    // --- BACK-UP ---
    // Doorlopend nummer van de speelronde, om te zien hoe lang de laatste back-up geleden is
    _roundNr() { return (this.state.game.season - 1) * 50 + this.state.game.day; },

    // Safari en alle browsers op iPhone/iPad ruimen opgeslagen data op als je een site een week niet
    // gebruikt. Een spel op het beginscherm heeft daar geen last van.
    browserMayForget() {
        const ua = navigator.userAgent;
        const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua));
        const installed = navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
        return apple && !installed;
    },

    // Herinneren: ongeveer eens per seizoen, vaker als de browser het spel kan wissen
    backupDue() {
        if(!this.state.team || this.state.team.length === 0) return false;
        const b = this.state.backup || {};
        return this._roundNr() - Math.max(b.at || 0, b.snooze || 0) >= (this.browserMayForget() ? 8 : 34);
    },
    snoozeBackup() { this.state.backup = { ...(this.state.backup || {}), snooze: this._roundNr() }; this.save(); },
    lastBackupLabel() {
        const b = this.state.backup;
        return b && b.at ? `Laatste back-up: seizoen ${b.season}, ronde ${b.day}.` : 'Je hebt nog geen back-up.';
    },

    // Bewaar als bestand: op telefoon en tablet via het deelmenu, anders als download.
    // Geeft true terug als het gelukt is.
    async saveBackup() {
        const { season, day } = this.state.game, old = this.state.backup;
        this.state.backup = { at: this._roundNr(), season, day };
        const name = `voetbalmanager-${String(this.state.club.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'club'}-s${season}-r${day}.txt`;
        const file = new File([this.exportSave()], name, { type: 'text/plain' });
        try {
            if(window.matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ files: [file] });
            } else {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(file); a.download = name;
                document.body.appendChild(a); a.click(); a.remove();
                setTimeout(() => URL.revokeObjectURL(a.href), 10000);
            }
        } catch(e) { // deelmenu gesloten of geweigerd: dan is er geen back-up
            this.state.backup = old;
            return false;
        }
        this.save();
        return true;
    },

    // Vraag de browser om het spel niet automatisch op te ruimen (Firefox toont hiervoor een vraag: overslaan)
    askPersistentStorage() {
        if(/Firefox/i.test(navigator.userAgent)) return;
        navigator.storage?.persist?.().catch(() => {});
    },

    importSave(code) {
        if((code || "").trim().startsWith(this.BUNDLE)) return this.importGames(code.trim());
        try {
            const json = decodeURIComponent(escape(atob((code || "").trim())));
            const parsed = JSON.parse(json);
            if(!parsed.club || !parsed.team) throw new Error("invalid save");
            this._write(this.currentSlot(), json);
            this._reload();
        } catch(e) {
            UI.toast("❌ Ongeldige save-code!");
        }
    },

    reset() { 
        UI.confirm(
            "Opnieuw beginnen?",
            "Weet je zeker dat je opnieuw wilt beginnen?<br>Alle voortgang gaat verloren.",
            () => this.wipe(),
            { danger: true, yesLabel: "Ja, reset alles" }
        );
    }
};
