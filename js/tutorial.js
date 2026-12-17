// Tutorial voor nieuwe managers: een checklist "Eerste stappen" op het dashboard en
// een korte tip bovenaan elk scherm dat je voor het eerst opent. Staat aan bij een
// nieuw spel; via Instellingen weer aan/uit te zetten of opnieuw te starten.
import { Store } from './store.js';
import { Engine } from './engine.js';

export const TIPS = {
    dashboard: 'Dit is je cockpit: je volgende wedstrijd, meldingen en de stand van je club. Met <strong>▶ Speel wedstrijd</strong> speel je een speelronde.',
    squad: 'Je selectie. Het balkje is de <strong>conditie</strong>: wedstrijden kosten energie, elke week herstelt een deel. Tik op een speler voor zijn <strong>profiel, potentieel (★) en groeigrafiek</strong>. Verkopen en verlengen kan in de lijst, op de kaarten en in het profiel.',
    training: 'Kies elke week spelers om te trainen. <strong>Jonge spelers</strong> groeien het snelst, tot hun potentieel. Geen zin om steeds te kiezen? Zet <strong>automatisch trainen</strong> aan.',
    transfers: 'Koop en verkoop spelers. De vraagprijs is een <strong>eerste prijs</strong>: afdingen mag, maar bied niet te laag. Niet-gescoute spelers zie je als een <strong>schatting</strong> (bijv. 60-70): huur scouts in voor zekerheid.',
    youth: 'Drie jeugdelftallen spelen elke ronde mee. Verdeel de <strong>extra training</strong>, stuur je scout op reis en geef talenten een contract voor ze 20 worden.',
    tactics: 'Kies je formatie en sleep spelers naar een plek. <strong>Groen</strong> = goede positie. Let op de conditie: vermoeide spelers zijn zwakker en sneller geblesseerd. Sommige tactieken zijn sterk tegen andere: kijk naar de tip bij je volgende tegenstander.',
    league: 'De stand van je divisie. De <strong>top 2 promoveert</strong>, de laatste 2 degraderen. Top 4 in de Eredivisie = Europees voetbal!',
    club: 'Faciliteiten: een groter stadion geeft meer recette en thuisvoordeel, een beter trainingscomplex snellere groei en een nauwkeuriger potentieel.',
    sponsors: 'Vul alle sponsorplekken: shirt, mouw, rug, stadionnaam en reclameborden. Een <strong>prestatiecontract</strong> betaalt minder vast maar meer bonus.',
    finance: 'Houd je saldo positief: in de rode cijfers betaal je rente, krijg je een transferverbod en wordt het bestuur onrustig.',
    beker: 'De KNVB Beker: knock-out, met premies per ronde. De winnaar plaatst zich ook voor de Europa Cup.',
    europa: 'De Europa Cup: groepsfase met 4 clubs, de top 2 gaat door naar de knock-outfase. Grote premies en veel reputatie!',
    staff: 'Je staf: een assistent-trainer, keeperstrainer, fysio, hoofd jeugd en hoofdscout maken je club op hun eigen vlak beter. Betere staf komt pas als je club groeit.',
    clubhistory: 'De geschiedenis van je club: prijzenkast, records en de spelers met de meeste duels en goals. Wie 100 duels of 40 goals haalt, wordt een legende.'
};

const STEPS = [
    { id: 'tactics', label: 'Bekijk je opstelling en tactiek', tab: 'tactics', done: t => t.visited.tactics },
    { id: 'squad', label: 'Open het profiel van een speler', tab: 'squad', done: t => t.flags.profile },
    { id: 'training', label: 'Train een paar jonge spelers', tab: 'training', done: t => t.flags.trained },
    { id: 'sponsors', label: 'Sluit een sponsordeal', tab: 'sponsors', done: () => ['shirt', 'sleeve', 'back', 'stadium'].some(x => Engine.getSponsor(x)) },
    { id: 'transfers', label: 'Neem een kijkje op de transfermarkt', tab: 'transfers', done: t => t.visited.transfers },
    { id: 'match', label: 'Speel je eerste wedstrijd', tab: 'dashboard', done: () => (Store.state.career?.stats?.matches || 0) >= 1 }
];

export const Tutorial = {
    state() {
        const s = Store.state;
        if(!s.tutorial || typeof s.tutorial !== 'object') return null;
        s.tutorial.visited = s.tutorial.visited || {};
        s.tutorial.flags = s.tutorial.flags || {};
        s.tutorial.tipsSeen = s.tutorial.tipsSeen || {};
        return s.tutorial;
    },

    start() {
        Store.state.tutorial = { checklist: true, tips: true, visited: {}, flags: {}, tipsSeen: {} };
    },

    flag(name) {
        const t = this.state();
        if(t) t.flags[name] = true;
    },

    // Na het renderen van een scherm: tip en (op het dashboard) de checklist toevoegen
    decorate(cont, tab) {
        const t = this.state();
        if(!t || tab === 'welcome' || tab === 'jobmarket') return;
        t.visited[tab] = true;
        if(Store.state.training && Store.state.training.done) t.flags.trained = true;
        const view = cont.firstElementChild;
        if(!view) return;
        // Op het dashboard onder de wedstrijdkaart, zodat de speelknop bovenaan blijft
        const anchor = view.querySelector('.hero-match') || view.querySelector('h2') || null;
        const insert = (el) => anchor ? anchor.after(el) : view.prepend(el);

        if(tab === 'dashboard' && t.checklist) insert(this._checklist(t));
        if(t.tips && TIPS[tab] && !t.tipsSeen[tab]) {
            const el = document.createElement('div');
            el.className = 'tip-card';
            el.innerHTML = `<div class="tip-ic">💡</div><div class="tip-txt">${TIPS[tab]}</div><button type="button" class="tip-ok" data-tip-ok="${tab}" aria-label="Tip sluiten">Begrepen</button>`;
            insert(el);
        }
    },

    _checklist(t) {
        const el = document.createElement('div');
        const done = STEPS.filter(s => s.done(t)).length;
        el.className = 'card tut-card';
        if(done === STEPS.length) {
            el.innerHTML = `<div class="tut-head"><strong>🎉 Je kent de basis!</strong><button type="button" class="tip-ok" data-tut-close>Sluiten</button></div>
                <div class="muted" style="font-size:13px">Doel: promoveren, prijzen pakken en ooit de Europa Cup winnen. Succes, trainer!</div>`;
            return el;
        }
        el.innerHTML = `<div class="tut-head"><strong>🧭 Eerste stappen</strong><span class="muted" style="font-size:12px">${done}/${STEPS.length}</span></div>
            <div class="tut-bar"><div style="width:${done / STEPS.length * 100}%"></div></div>
            ${STEPS.map(s => { const ok = s.done(t); return `<div class="tut-step ${ok ? 'ok' : ''}" ${ok ? '' : `data-nav-tab="${s.tab}"`}><span class="tut-check">${ok ? '✓' : ''}</span><span>${s.label}</span>${ok ? '' : '<span class="tut-go">›</span>'}</div>`; }).join('')}
            <div style="text-align:right; margin-top:6px"><button type="button" class="link-btn" data-tut-close>Verbergen</button></div>`;
        return el;
    },

    handleClick(t) {
        const ok = t.closest('[data-tip-ok]');
        if(ok) { const s = this.state(); if(s) s.tipsSeen[ok.dataset.tipOk] = true; ok.closest('.tip-card')?.remove(); Store.save(); return true; }
        if(t.closest('[data-tut-close]')) { const s = this.state(); if(s) s.checklist = false; t.closest('.tut-card')?.remove(); Store.save(); return true; }
        return false;
    }
};
