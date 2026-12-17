import { Store } from './store.js';
import { CONFIG } from './config.js';
import { UTILS } from './utils.js';
import { Engine } from './engine.js';
import { ACHIEVEMENTS } from './career.js';
import { Cards } from './cards.js';
import { STAFF_ROLES } from './staff.js';
import { Buildings } from './buildings.js';

// Gekozen modus op het startscherm (standaard: makkelijk)
const UI_startMode = () => (window.UI && window.UI.startMode) || 'easy'; 

export const Views = {
    Welcome() {
        const d=document.createElement('div'); d.className="card"; d.style.textAlign="center"; d.style.maxWidth="400px"; d.style.margin="100px auto";
        // Visuele upgrade: Een groot logo boven de titel
        const demoLogo = UTILS.getClubBadge("FC Start", 60);
        // Save-slots: andere carrières om verder te spelen, of een leeg slot voor een nieuw spel
        const slots = Store.getSlotSummaries();
        const slotHtml = `<div style="margin:24px 0 8px; text-align:left">
            <label style="display:block;margin-bottom:8px; text-align:center">Save-slot</label>
            <div class="slot-list">${slots.map(sl => sl.info
                ? `<button type="button" class="slot-item" data-load-slot="${sl.slot}">
                       ${UTILS.getClubBadge(sl.info.club, 32)}
                       <span class="slot-text"><strong>Slot ${sl.slot}: ${UTILS.escapeHtml(sl.info.club)}</strong><span class="muted">Seizoen ${sl.info.season} · ${sl.info.unemployed ? 'werkloos' : UTILS.getLeagueShort(sl.info.division)} · week ${sl.info.day}</span></span>
                       <span class="slot-action">Verder ▶</span></button>`
                : `<button type="button" class="slot-item ${sl.current ? 'slot-current' : ''}" data-pick-slot="${sl.slot}">
                       <span class="slot-empty">＋</span>
                       <span class="slot-text"><strong>Slot ${sl.slot}: leeg</strong><span class="muted">${sl.current ? 'Nieuw spel komt hier' : 'Kies dit slot voor een nieuw spel'}</span></span></button>`).join('')}
            </div></div>`;
        d.innerHTML=`${demoLogo}<h1 style="margin-top:15px">${CONFIG.gameTitle}</h1><p class="muted">Start je carrière.</p>${slotHtml}<div style="margin:20px 0"><label style="display:block;margin-bottom:10px">Clubnaam</label><input type="text" id="inp-name" value="FC Breda" style="padding:10px;width:100%;border-radius:8px;border:1px solid #444;background:var(--bg-body);color:var(--text-main)"></div>
            <div style="margin:0 0 25px"><label style="display:block;margin-bottom:10px">Moeilijkheid</label>
                <div class="mode-picker">${Object.entries(CONFIG.difficulties).map(([k, m]) => `
                    <button type="button" class="mode-option ${(UI_startMode() === k) ? 'mode-active' : ''}" data-start-mode="${k}">
                        <span class="mode-title">${m.icon} ${m.name}</span>
                        <span class="mode-desc">${m.desc}</span>
                    </button>`).join("")}
                </div>
            </div><button class="primary" id="btn-start" style="width:100%">Start Carrière</button>
            <label class="file-btn" style="margin:10px 0 0">📂 Back-up terugzetten<input type="file" accept=".txt,text/plain" onchange="UI.importBackupFile(this)"></label>`;
        return d;
    },

    JobMarket() {
        const d = document.createElement('div');
        const m = Store.state.manager || { reputation: 50, unemployed: false, browsing: false, jobOffers: [] };
        const repPct = m.reputation;
        let repColor = "#ef4444";
        if(repPct >= 40) repColor = "#facc15";
        if(repPct >= 60) repColor = "#22c55e";
        if(repPct >= 80) repColor = "#a855f7";

        let header = m.unemployed
            ? `<h2>📋 Vacatures</h2><div class="card" style="background:rgba(239,68,68,0.1); border-color:#ef4444">😤 Je bent ontslagen. Kies hieronder je volgende club om je carrière voort te zetten.</div>`
            : `<h2>📋 Vacatures</h2><div class="card" style="background:rgba(34,197,94,0.1); border-color:#22c55e">Je oriënteert je op een nieuwe uitdaging. Je huidige baan blijft van jou totdat je een andere club kiest.</div>`;

        const repCard = `
        <div class="card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px">
                <strong>Reputatie</strong>
                <span style="font-size:12px; color:${repColor}; font-weight:bold">${Engine.reputationLabel(m.reputation)}</span>
            </div>
            <div style="background:#334155; height:10px; border-radius:5px; overflow:hidden">
                <div style="background:${repColor}; width:${repPct}%; height:100%"></div>
            </div>
            <div style="text-align:right; font-size:11px; margin-top:3px; color:${repColor}">${m.reputation}/100</div>
            <p class="muted" style="font-size:12px; margin-top:10px; margin-bottom:0">Hogere reputatie = vacatures bij clubs in hogere divisies. Promoties, titels en bekers verhogen je reputatie; degradaties en ontslagen verlagen hem.</p>
        </div>`;

        let offersHtml = "";
        const offers = m.jobOffers || [];
        if(offers.length === 0) {
            offersHtml = `<div class="card" style="text-align:center; padding:30px" class="muted">Geen vacatures beschikbaar. Probeer het later opnieuw.</div>`;
        } else {
            offersHtml = `<h3>Openstaande vacatures</h3>`;
            offers.forEach(o => {
                const badge = UTILS.getClubBadge(o.name, 40);
                const budget = Engine.jobStartBudget(o.division);
                offersHtml += `
                <div class="card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px">
                    <div style="display:flex; align-items:center; gap:12px">
                        ${badge}
                        <div>
                            <strong>${o.name}</strong><br>
                            <span class="muted" style="font-size:12px">${UTILS.getLeagueName(o.division)} • Startbudget ${UTILS.fmtMoney(budget)}</span>
                        </div>
                    </div>
                    <button class="primary btn-apply-job" data-id="${o.id}" data-club-name="${o.name}">Solliciteer</button>
                </div>`;
            });
        }

        let footer = "";
        if(!m.unemployed) {
            footer = `<button class="secondary" id="btn-cancel-browsing" style="margin-top:10px">↩️ Terug naar mijn huidige club</button>`;
        }

        d.innerHTML = header + repCard + offersHtml + footer;
        return d;
    },

    Dashboard() {
        const d = document.createElement('div');
        const S = Store.state, c = S.club;
        const esc = UTILS.escapeHtml;
        Engine.ensureSponsorState();

        // ---------- 1. HERO: de volgende wedstrijd ----------
        const next = Engine.getMyNextMatch();
        const cupToday = S.cup && S.cup.inTournament && S.cup.nextRound === S.game.day;
        let hero;
        if(next) {
            const me = { name: c.name, sub: 'Jij' };
            const opp = { name: next.opponent.name, sub: '' };
            const oppRank = [...(S.competitions[c.division] || [])].sort((a, b) => b.pts - a.pts || b.gd - a.gd).findIndex(t => t.id === next.opponent.id) + 1;
            opp.sub = oppRank > 0 && S.game.day > 1 ? `${oppRank}e in de stand` : 'Tegenstander';
            const left = next.isHome ? me : opp, right = next.isHome ? opp : me;
            const team = t => `<div class="hero-team">${UTILS.getClubBadge(t.name, 56)}<div class="hero-team-name">${esc(t.name)}</div><div class="hero-team-sub">${t.sub}</div></div>`;
            const derby = Engine.isDerby(next.opponent.id);
            const stadium = next.isHome ? Engine.getStadiumName() : Engine.getStadiumName(next.opponent.name);
            const tacName = CONFIG.tactics[c.tactic].name;
            let scout = '';
            const oppStyle = next.opponent.style;
            if(oppStyle && CONFIG.tactics[oppStyle]) {
                const b = Engine.getTacticBonus(c.tactic, oppStyle);
                const verdict = b > 0 ? `<span style="color:#22c55e">✅ jouw tactiek is hier sterk tegen</span>`
                              : b < 0 ? `<span style="color:#ef4444">❌ jouw tactiek is hier zwak tegen</span>`
                              : `<span>⚖️ gelijkwaardig</span>`;
                scout = `<div>🔎 Tegenstander speelt <strong>${CONFIG.tactics[oppStyle].name}</strong> — ${verdict}</div>`;
            }
            // Beker of Europa in dezelfde speelronde: wie speelt die wedstrijd?
            const mid = Engine.midweekMatch();
            let midweekHtml = '';
            if(mid) {
                const str = Engine.midweekStrengths(), cur = c.midweek === 'rest' ? 'rest' : 'strong';
                const opt = (k, label, v) => `<button type="button" class="chip ${cur === k ? 'active' : ''}" data-midweek="${k}" aria-pressed="${cur === k}">${label} (${v})</button>`;
                midweekHtml = `<div class="hero-midweek"><div>${mid.icon} Je speelt deze ronde ook <strong>${mid.name}</strong>. Wie speelt die wedstrijd?</div>
                    <div class="chips">${opt('strong', 'Sterkste elf', str.strong)}${opt('rest', 'Spaar je basis', str.rest)}</div>
                    <small class="muted">${cur === 'rest' ? `Zo krijgen ${str.resting} basisspelers rust.` : 'Twee wedstrijden in één ronde kosten je basis extra veel conditie.'} Het getal is de teamsterkte.</small></div>`;
            }
            hero = `<div class="hero-match">
                <div class="hero-top">
                    <span>Speelronde ${next.day} · ${UTILS.getLeagueName(c.division)}</span>
                    <span style="display:flex; gap:6px">${derby ? `<span class="hero-tag derby">🔥 Derby</span>` : ''}${cupToday ? `<span class="hero-tag cup">🏆 + Beker</span>` : ''}${Engine.getNextEuropeMatch()?.day === S.game.day ? `<span class="hero-tag cup">🇪🇺 + Europa</span>` : ''}</span>
                </div>
                <div class="hero-teams">${team(left)}<div class="hero-vs">VS</div>${team(right)}</div>
                <div class="hero-info">
                    <div>🏟️ <strong>${esc(stadium)}</strong> · ${next.isHome ? 'thuis' : 'uit'}${derby && next.isHome ? ' · dubbele recette' : ''}</div>
                    ${scout}
                    <div>📋 Jouw tactiek: <strong>${tacName}</strong> · <a href="#" data-nav-tab="tactics" style="color:var(--accent-text)">wijzigen</a></div>
                </div>
                ${midweekHtml}
                <button class="primary hero-play" data-play-match>▶ Speel wedstrijd</button>
            </div>`;
        } else {
            hero = `<div class="hero-match" style="text-align:center">
                <div class="hero-top" style="justify-content:center">Einde van het seizoen</div>
                <div class="hero-team-name" style="margin:14px 0 6px; font-size:22px">🏁 Alle wedstrijden zijn gespeeld</div>
                <div class="hero-info">Speel door voor de eindstand, promotie/degradatie en het nieuwe seizoen.</div>
                <button class="primary hero-play" data-play-match>▶ Seizoen afsluiten</button>
            </div>`;
        }

        // ---------- 2. MELDINGEN (compact) ----------
        const alerts = [];
        const offersLen = S.incomingOffers.length;
        if(offersLen > 0) alerts.push(`<div class="alert-row good" data-nav-tab="transfers">🚨 <span><strong>${offersLen} bod${offersLen > 1 ? 'en' : ''}</strong> op je spelers — bekijk de transfermarkt</span></div>`);
        const pendingCount = (S.pendingSignings || []).length + (S.pendingSales || []).length;
        if(pendingCount > 0 && !Engine.isTransferWindowOpen()) alerts.push(`<div class="alert-row warn">⏳ <span><strong>${pendingCount} lopende transfer${pendingCount > 1 ? 's' : ''}</strong> — officieel zodra ${Engine.nextWindowLabel()} begint</span></div>`);
        if(c.budget < 0) alerts.push(`<div class="alert-row bad" data-nav-tab="finance">🔴 <span><strong>In de rode cijfers</strong> — rente, transferverbod en minder vertrouwen</span></div>`);
        const freeSlots = ['shirt', 'sleeve', 'back', 'stadium'].filter(t => !Engine.getSponsor(t));
        if(freeSlots.length === 4) alerts.push(`<div class="alert-row bad" data-nav-tab="sponsors">⚠️ <span><strong>Geen sponsors!</strong> Sluit snel deals bij Sponsors</span></div>`);
        else if(freeSlots.length > 0) alerts.push(`<div class="alert-row info" data-nav-tab="sponsors">🤝 <span>${(s => s.charAt(0).toUpperCase() + s.slice(1))(freeSlots.map(t => CONFIG.sponsorSlots[t].short.toLowerCase()).join(', '))} nog vrij</span></div>`);
        const expiring = S.team.filter(p => p.contractYears <= 1 && !Engine.hasPendingSale(p.id));
        if(expiring.length > 0 && S.game.day >= 10) alerts.push(`<div class="alert-row warn" data-nav-tab="squad">📝 <span><strong>${expiring.length} aflopend${expiring.length > 1 ? 'e contracten' : ' contract'}</strong>: ${expiring.slice(0, 3).map(p => esc(p.name)).join(', ')}${expiring.length > 3 ? ' …' : ''}</span></div>`);
        // Vermoeide basisspelers (als de assistent opstelt, regelt die het zelf)
        const tired = next && !c.autoLineup ? Engine.getLineupPlayers().filter(p => Engine.isTired(p)).sort((a, b) => Engine.condOf(a) - Engine.condOf(b)) : [];
        if(tired.length) alerts.push(`<div class="alert-row warn" data-nav-tab="tactics">🔋 <span><strong>${tired.length} basisspeler${tired.length > 1 ? 's zijn' : ' is'} moe</strong>: ${tired.slice(0, 3).map(p => `${esc(p.name)} (${Engine.condOf(p)}%)`).join(', ')}${tired.length > 3 ? ' …' : ''}</span></div>`);
        // Wat de automatische training vorige ronde opleverde
        const tl = S.training && S.training.last;
        if(tl && tl.auto && tl.season === S.game.season && tl.day === S.game.day - 1) {
            const up = tl.lines.filter(x => /\(\+[1-9]/.test(x));
            if(up.length) alerts.push(`<div class="alert-row good" data-nav-tab="training">💪 <span><strong>Training:</strong> ${up.map(esc).join(', ')}</span></div>`);
        }
        if(Store.backupDue()) alerts.push(`<div class="alert-row warn alert-backup">💾 <span><strong>Bewaar een back-up.</strong> ${Store.browserMayForget() ? 'Deze browser kan je spel wissen als je een week niet speelt. Zet het spel ook op je beginscherm.' : 'Dan ben je je carrière niet kwijt als je browser wordt opgeschoond.'}</span>
            <span class="alert-actions"><button type="button" class="primary" data-backup>Bewaar</button><button type="button" class="secondary" data-backup-later>Later</button></span></div>`);
        const eu = Engine.getNextEuropeMatch();
        if(eu) {
            const inDays = eu.day - S.game.day;
            alerts.unshift(`<div class="alert-row info" data-nav-tab="europa">🇪🇺 <span><strong>Europa Cup</strong> ${inDays <= 0 ? 'vandaag' : `over ${inDays} speeldag${inDays > 1 ? 'en' : ''}`}: ${esc(eu.label)} tegen ${eu.opp.flag} ${esc(eu.opp.name)}</span></div>`);
        }
        const alertsHtml = alerts.length ? `<div class="alert-list">${alerts.join('')}</div>` : '';

        // ---------- 3. TEGELS ----------
        const rating = Engine.calculatePlayerTeamStrength();
        const myName = c.name;
        const last5 = (S.seasonResults || []).slice(-5);
        const formHtml = last5.length ? `<div style="display:flex; gap:4px; margin-top:8px">${last5.map(r => {
            const my = r.home === myName ? r.score[0] : r.score[1], op = r.home === myName ? r.score[1] : r.score[0];
            const [cls, l] = my > op ? ['form-w', 'W'] : my < op ? ['form-l', 'V'] : ['form-d', 'G'];
            return `<span class="form-chip ${cls}">${l}</span>`; }).join('')}</div>` : `<div class="tile-sub" style="margin-top:8px">Nog geen duels</div>`;
        const board = S.board || { confidence: 80, objective: 'Geen' };
        const confCol = board.confidence < 25 ? '#ef4444' : board.confidence < 50 ? '#facc15' : '#22c55e';
        const mb = Engine.getMoraleBonus();
        const tiles = `<div class="tile-grid">
            <div class="tile" data-nav-tab="squad"><div class="tile-label">Elftal</div><div class="tile-value" style="color:var(--accent-text)">${rating}</div><div class="tile-sub">${S.team.length} spelers · conditie ${Engine.averageCondition()}%</div></div>
            <div class="tile"><div class="tile-label">Vorm</div>${formHtml}</div>
            <div class="tile"><div class="tile-label">Moraal</div><div class="tile-value" style="font-size:20px; margin-top:8px">${Engine.getMoraleLabel(c.morale ?? 60)}</div><div class="tile-sub">${mb >= 0 ? '+' : ''}${mb} teamsterkte</div></div>
            <div class="tile"><div class="tile-label">Bestuur</div><div class="tile-value" style="color:${confCol}">${board.confidence}%</div>
                <div class="mini-bar"><div style="width:${board.confidence}%; background:${confCol}"></div></div><div class="tile-sub" style="margin-top:6px">${esc(board.objective)}</div>${typeof board.lastSport === 'number' ? `<div class="tile-sub" style="margin-top:4px">Sport ${board.lastSport > 0 ? '▲' : '▼'} · Geld ${board.lastMoney < 0 ? '▼' : '✓'}</div>` : ''}</div>
            <div class="tile" data-nav-tab="sponsors" style="display:flex; gap:10px; align-items:center">
                <div style="flex-shrink:0">${Engine.renderKit('front', { size: 54 })}</div>
                <div style="min-width:0"><div class="tile-label">Sponsors</div><div class="tile-value" style="font-size:22px">${UTILS.fmtMoney(Engine.totalSponsorIncomePerWeek())}</div><div class="tile-sub">per week · ${c.boards.length}/${Engine.getBoardSlots()} borden</div></div>
            </div>
            <div class="tile" data-nav-tab="history"><div class="tile-label">Reputatie</div><div class="tile-value">${S.manager ? S.manager.reputation : 50}</div><div class="tile-sub">${Engine.reputationLabel(S.manager ? S.manager.reputation : 50)}</div></div>
        </div>`;

        // ---------- 4. LAATSTE RESULTAAT ----------
        const r = S.results.find(x => x.isYou);
        let resHTML = `<p class="muted" style="margin:6px 0 0">Nog geen wedstrijd gespeeld.</p>`;
        if(r) {
            const my = r.home === myName ? r.score[0] : r.score[1], op = r.home === myName ? r.score[1] : r.score[0];
            const col = my > op ? '#22c55e' : my < op ? '#ef4444' : 'var(--text-muted)';
            const events = (r.events || []).filter(e => (e.type || '') === 'goal' || /⚽/.test(e.text ?? e)).slice(0, 4)
                .map(e => `<div style="font-size:12px; color:var(--text-muted)">${e.text ?? e}</div>`).join('');
            resHTML = `<div class="result-row" style="margin-top:8px">
                    <div class="hero-team">${UTILS.getClubBadge(r.home, 36)}<div style="font-size:13px; font-weight:600">${esc(r.home)}</div></div>
                    <div class="result-score" style="color:${col}">${r.score[0]} - ${r.score[1]}</div>
                    <div class="hero-team">${UTILS.getClubBadge(r.away, 36)}<div style="font-size:13px; font-weight:600">${esc(r.away)}</div></div>
                </div>
                ${r.note ? `<div style="margin-top:6px; font-size:12px; color:#f59e0b; text-align:center">${r.note}</div>` : ''}
                ${events ? `<div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border)">${events}</div>` : ''}`;
        }

        d.innerHTML = `<h2>Overzicht</h2>${hero}${alertsHtml}${tiles}<div class="card"><h3 style="margin:0">Laatste resultaat</h3>${resHTML}</div>`;
        return d;
    },

    Training() {
        const d = document.createElement('div');
        if(!Store.state.training) Store.state.training = { selected: [], done: false };
        
        const t = Store.state.training;
        const facLvl = Store.state.club.facilities.training;
        
        let header = `<h2>Training <span class="badge">Lvl ${facLvl}</span></h2>`;
        
        // Status blok
        let statusHtml = "";
        if(t.done) {
            statusHtml = `<div class="card" style="background:rgba(34,197,94,0.1); border-color:#22c55e; text-align:center"><h3>✅ Training Voltooid</h3><p>Volgende speelronde kun je weer trainen.</p></div>`;
        } else {
            const count = t.selected.length;
            let maxSlots = 2;
            if(facLvl >= 2) maxSlots = 3;
            if(facLvl >= 4) maxSlots = 4;
            const btnClass = count > 0 ? "primary" : "secondary";
            statusHtml = `<div class="card">
                <div><strong>Geselecteerd: ${count} / ${maxSlots}</strong><br><small class="muted">Hoger level = meer groei. Spelers groeien niet boven hun potentieel en slaan na een training een week over.</small></div>
                <div class="btn-row">
                    <button class="secondary" onclick="Engine.letAssistantPick()" ${count >= maxSlots ? 'disabled' : ''}>✨ Laat de assistent kiezen</button>
                    <button class="${btnClass}" onclick="Engine.executeTraining()">Start Training</button>
                </div>
            </div>`;
        }
        // Automatisch trainen + resultaat van de vorige training
        const last = t.last;
        statusHtml += `<div class="card">
            <label class="switch-row"><input type="checkbox" id="chk-auto-training" ${t.auto ? 'checked' : ''} onchange="Engine.setAutoTraining(this.checked)">
                <span><strong>Elke speelronde automatisch trainen</strong><small class="muted">Je assistent kiest jonge spelers met de meeste groeiruimte. Kies je zelf iemand, dan gaat die voor.</small></span></label>
            ${last ? `<div class="last-training"><span class="muted">Vorige training (seizoen ${last.season}, ronde ${last.day}):</span> ${last.lines.map(UTILS.escapeHtml).join(', ')}</div>` : ''}
        </div>`;

        // Lijst met spelers (Met Faces)
        let listHtml = `<div class="card"><table><thead><tr><th>Sel</th><th>Speler</th><th>Pos</th><th>OVR</th><th>Potentie</th></tr></thead><tbody>`;
        
        Store.state.team.forEach(p => {
            const isSel = t.selected.includes(p.id);
            const injured = p.injuredWeeks > 0;
            const tired = !isSel && p.trainCooldown > 0; // vorige week getraind
            const check = injured ? "🚑" : (tired ? "⏳" : (isSel ? "✅" : "⬜"));
            let rowStyle = isSel ? "background:rgba(34,197,94,0.1)" : "";
            if(injured || tired) rowStyle = "opacity:0.5";
            const face = UTILS.getPlayerFace(p, 36, { club: Store.state.club.name });
            
            // Groeiruimte tot het potentieel (training stopt bij het plafond)
            const growth = Engine.growthLevel(p);
            let pot = growth > 0 ? "⭐".repeat(growth) : `<span class="pot-max">Plafond</span>`;
            if(tired) pot += ` <span class="muted" style="font-size:11px">(net getraind)</span>`;

            listHtml += `<tr style="${rowStyle}; cursor:pointer" onclick="Engine.toggleTrainingSelect('${p.id}')">
                <td>${check}</td>
                <td>
                    <div class="club-row">
                        ${face}
                        <div><strong>${p.flag || ''} ${p.name}</strong><br><span class="muted">${p.age} jr</span></div>
                    </div>
                </td>
                <td><span class="pill">${p.pos}</span></td>
                <td><strong>${p.ovr}</strong></td>
                <td>${pot}</td>
            </tr>`;
        });
        
        d.innerHTML = header + statusHtml + listHtml + "</tbody></table></div>";
        return d;
    },

    // Eén sponsorplek (borst, mouw, rug of stadionnaam): huidige sponsor of aanbiedingen
    _sponsorSection(type) {
        const slot = CONFIG.sponsorSlots[type];
        const current = Engine.getSponsor(type);
        const offers = Store.state.club[slot.offers] || [];
        const esc = UTILS.escapeHtml;
        let h = `<h3 style="margin-bottom:8px">${slot.icon} ${slot.label}</h3>`;

        if(current) {
            const sat = current.satisfaction ?? 60;
            const satCol = sat >= 65 ? '#22c55e' : sat >= 40 ? '#facc15' : '#ef4444';
            const perf = current.contract === 'performance';
            h += `<div class="card" style="display:flex; align-items:center; gap:12px">
                ${UTILS.getClubBadge(current.brand || current.name, 44)}
                <div style="flex:1; min-width:0">
                    <strong style="font-size:16px">${esc(current.name)}</strong>
                    <span class="badge" style="margin-left:6px">${Engine.tierLabel(current.tier)}</span><br>
                    <span style="color:var(--accent); font-weight:bold">${UTILS.fmtMoney(current.amount)}</span> / week
                    ${perf ? `<span class="muted" style="font-size:12px"> + ${UTILS.fmtMoney(current.winBonus)}/winst</span>` : ''}
                    <span class="muted" style="font-size:12px"> • nog ${current.weeksLeft} wk • ${perf ? 'prestatiecontract' : 'vast contract'}</span>
                    <div class="muted" style="font-size:11px; margin-top:4px">Tevredenheid ${sat}/100 ${sat >= 65 ? '— wil verlengen' : sat < 40 ? '— dreigt te vertrekken' : ''}</div>
                    <div class="sat-bar"><div style="width:${sat}%; background:${satCol}"></div></div>
                </div>
            </div>`;
        } else if(offers.length === 0) {
            h += `<div class="card muted" style="text-align:center; padding:16px">Geen aanbiedingen. Volgende week komen er nieuwe.</div>`;
        } else {
            const taken = Engine.takenCategories(type);
            offers.forEach(o => {
                const terms = Engine.performanceTerms(o.amount);
                const clash = o.category && taken.has(o.category);
                const negBtn = (o.negotiated || type === 'boards') ? `<button class="secondary" disabled style="font-size:12px">Onderhandeld</button>`
                    : `<button class="secondary" style="font-size:12px" onclick="Engine.negotiateSponsor('${type}', '${o.id}', 'negotiate')">Onderhandel (+)</button>`;
                h += `<div class="card" style="${clash ? 'opacity:0.6' : ''}">
                    <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px">
                        ${UTILS.getClubBadge(o.brand || o.name, 30)}
                        <div style="flex:1; min-width:0"><strong>${esc(o.name)}</strong>
                            <span class="badge" style="margin-left:4px">${Engine.tierLabel(o.tier)}</span><br>
                            <span class="muted" style="font-size:12px">${o.duration} weken • branche: ${esc(o.category || '-')}</span>
                            ${clash ? `<br><span style="color:#ef4444; font-size:12px">🚫 Botst met een sponsor uit dezelfde branche</span>` : ''}
                        </div>
                    </div>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px">
                        <button class="primary" ${clash ? 'disabled' : ''} onclick="Engine.negotiateSponsor('${type}', '${o.id}', 'accept')" style="font-size:12px; line-height:1.3">
                            Vast<br><strong>${UTILS.fmtMoney(o.amount)}/wk</strong></button>
                        <button class="secondary" ${clash ? 'disabled' : ''} onclick="Engine.negotiateSponsor('${type}', '${o.id}', 'accept_perf')" style="font-size:12px; line-height:1.3">
                            Prestatie<br><strong>${UTILS.fmtMoney(terms.fixed)}/wk</strong> + ${UTILS.fmtMoney(terms.winBonus)}/winst</button>
                    </div>
                    <div style="margin-top:8px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap">
                        <span class="muted" style="font-size:11px">Prestatie: ook ${UTILS.fmtMoney(terms.promoBonus)} bij promotie en ${UTILS.fmtMoney(terms.cupBonus)} bij bekerwinst</span>
                        ${negBtn}
                    </div>
                </div>`;
            });
        }
        return h;
    },

    Sponsors() {
        const d = document.createElement('div');
        const c = Store.state.club;
        const f = c.facilities;
        const esc = UTILS.escapeHtml;
        Engine.ensureSponsorState();

        const weekly = Engine.totalSponsorIncomePerWeek();
        const firstPlayer = [...Store.state.team].sort((a, b) => b.ovr - a.ovr)[0];
        const surname = firstPlayer ? firstPlayer.name.split(' ').slice(-1)[0] : 'Speler';

        let h = `<h2>Sponsors</h2>
        <div class="card">
            <div class="kit-row">
                <figure>${Engine.renderKit('front', { size: 130 })}<figcaption>Voorkant</figcaption></figure>
                <figure>${Engine.renderKit('back', { size: 130, name: surname, number: 10 })}<figcaption>Achterkant</figcaption></figure>
            </div>
            <div style="text-align:center; margin-top:8px">🏟️ <strong>${esc(Engine.getStadiumName())}</strong></div>
            <div class="muted" style="text-align:center; font-size:12px; margin-top:4px">Sponsorinkomsten: ±${UTILS.fmtMoney(weekly)} per week</div>
        </div>
        <p class="muted" style="font-size:12px">Kies per aanbod een <strong>vast</strong> contract (zekerheid) of een <strong>prestatiecontract</strong> (lager vast bedrag + bonussen bij winst, promotie en bekerwinst). Tevreden sponsors willen verlengen met opslag; twee merken uit dezelfde branche gaan niet samen.</p>`;

        ['shirt', 'sleeve', 'back', 'stadium'].forEach(t => { h += this._sponsorSection(t); });

        // Reclameborden
        const slots = Engine.getBoardSlots();
        h += `<h3 style="margin-bottom:8px">📺 Reclameborden <span class="badge">${c.boards.length}/${slots}</span></h3>
            <p class="muted" style="font-size:12px; margin-top:0">Betalen per thuiswedstrijd en zijn te zien op de lichtkrant tijdens je wedstrijden. Meer borden met een groter stadion${f.stadium < 7 ? ` (Lvl ${f.stadium + 1}: ${Engine.getBoardSlots(f.stadium + 1)} borden)` : ''}.</p>`;
        if(c.boards.length > 0) {
            h += `<div class="card">${c.boards.map(b => `<div style="display:flex; justify-content:space-between; padding:6px 0; border-bottom:1px solid var(--border)">
                <span>📺 ${esc(b.name)}</span><span class="muted" style="font-size:12px">${UTILS.fmtMoney(b.amount)}/thuisduel • ${b.weeksLeft} wk</span></div>`).join('')}</div>`;
        }
        if(c.boards.length < slots && c.boardOffers.length > 0) {
            h += `<div class="card">${c.boardOffers.map(o => `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 0; border-bottom:1px solid var(--border)">
                <div><strong>${esc(o.name)}</strong><br><span class="muted" style="font-size:12px">${UTILS.fmtMoney(o.amount)} per thuiswedstrijd • ${o.duration} wk</span></div>
                <button class="primary" style="font-size:12px" onclick="Engine.signBoard('${o.id}')">Verkoop bord</button></div>`).join('')}</div>`;
        } else if(c.boards.length >= slots) {
            h += `<div class="card muted" style="font-size:12px; text-align:center">Alle borden zijn verkocht. Upgrade je stadion voor meer ruimte.</div>`;
        }

        d.innerHTML = h;
        return d;
    },

    Cup() {
        const d = document.createElement('div');
        const c = Store.state.cup;
        let hist = "";
        if(c.history.length === 0) hist = "<p class='muted'>Nog geen wedstrijden gespeeld.</p>";
        else c.history.forEach(h => { 
            const oppBadge = UTILS.getClubBadge(h.opponent, 24);
            hist += `<div style="padding:10px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center">
                <span><strong>${h.round}</strong> vs <span style="display:inline-flex; vertical-align:middle; margin:0 5px">${oppBadge}</span> ${h.opponent}</span>
                <span style="font-weight:bold; color:${h.win?'#22c55e':'#ef4444'}">${h.score[0]} - ${h.score[1]}${h.shootout ? ` <span class="muted" style="font-size:11px">(${h.shootout[0]}-${h.shootout[1]} n.s.)</span>` : ''}</span>
            </div>`; 
        });
        const last = c.history[c.history.length - 1];
        const wonCup = last && last.round === "FINALE" && last.win;
        const P = CONFIG.cupPrizes;
        const prizeInfo = `<div class="card"><h3>Premies</h3><div class="muted" style="font-size:13px; line-height:1.7">
            1/8 finale gewonnen: <strong>${UTILS.fmtMoney(P.rounds[0])}</strong><br>
            Kwartfinale gewonnen: <strong>${UTILS.fmtMoney(P.rounds[1])}</strong><br>
            Halve finale gewonnen: <strong>${UTILS.fmtMoney(P.rounds[2])}</strong><br>
            Finale: winnaar <strong>${UTILS.fmtMoney(P.rounds[3])}</strong> (+5 reputatie), verliezer <strong>${UTILS.fmtMoney(P.runnerUp)}</strong><br>
            Tegenstanders komen uit je eigen divisie of één hoger/lager en worden elke ronde sterker.</div></div>`;
        let status = wonCup ? `<div style="padding:20px; text-align:center; background:rgba(234,179,8,0.15); border-radius:8px; margin-bottom:20px"><h2 style="margin:0">🏆 Bekerwinnaar!</h2></div>` : c.inTournament ? `<div style="padding:20px; text-align:center; background:rgba(34,197,94,0.1); border-radius:8px; margin-bottom:20px"><h2 style="margin:0">Je zit nog in de race!</h2><p>Volgende ronde rond speeldag ${c.nextRound}</p></div>` : `<div style="padding:20px; text-align:center; background:rgba(239,68,68,0.1); border-radius:8px; margin-bottom:20px"><h2 style="margin:0">Helaas, uitgeschakeld.</h2></div>`;
        d.innerHTML = `<h2>KNVB Beker</h2>${status}<div class="card"><h3>Geschiedenis</h3>${hist}</div>${prizeInfo}`;
        return d;
    },

    Europe() {
        const d = document.createElement('div');
        const e = Store.state.europe;
        const esc = UTILS.escapeHtml;
        if(!Engine.isInEurope()) {
            d.innerHTML = `<h2>🇪🇺 Europa Cup</h2><div class="card" style="text-align:center; padding:26px"><div style="font-size:40px">🌍</div>
                <h3>Nog geen Europees voetbal</h3><p class="muted">Eindig in de <strong>top 4 van de Eredivisie</strong> of win de <strong>KNVB Beker</strong> om je volgend seizoen te plaatsen.</p></div>`;
            return d;
        }
        const P = CONFIG.europe, myId = Store.state.club.id;
        const next = Engine.getNextEuropeMatch();
        const status = e.stage === 'won' ? `<div class="eu-status won">🏆 Europa Cup-winnaar!</div>`
            : e.stage === 'out' ? `<div class="eu-status out">Uitgeschakeld (${esc(e.result || '')})</div>`
            : next ? `<div class="eu-status">Volgende: <strong>${esc(next.label)}</strong> tegen ${next.opp.flag} <strong>${esc(next.opp.name)}</strong> · speeldag ${next.day} · ${next.isHome ? 'thuis' : 'uit'}</div>` : '';
        const rows = Engine.sortedGroup().map((t, i) => `<tr class="${t.isYou ? 'row-me' : ''}"><td>${i + 1}</td><td><div class="club-row">${t.isYou ? UTILS.getClubBadge(t.name, 22) : `<span style="font-size:18px">${t.flag}</span>`}<span>${esc(t.name)}</span></div></td><td>${t.played}</td><td>${t.gf - t.ga > 0 ? '+' : ''}${t.gf - t.ga}</td><td><strong>${t.pts}</strong></td></tr>`).join('');
        const fx = e.fixtures.filter(f => f.h === myId || f.a === myId).map(f => {
            const h = e.group.find(t => t.id === f.h), a = e.group.find(t => t.id === f.a);
            return `<div class="eu-fx"><span class="muted">Dag ${f.day}</span><span>${esc(h.name)} - ${esc(a.name)}</span><strong>${f.score ? f.score.join(' - ') : '-'}</strong></div>`;
        }).join('');
        const ko = e.ko.map(k => `<div class="eu-fx"><span class="muted">${k.round}</span><span>${k.opp.flag} ${esc(k.opp.name)} (${k.isHome ? 'thuis' : 'uit'})</span><strong style="color:${k.score ? (k.win ? '#22c55e' : '#ef4444') : 'inherit'}">${k.score ? k.score.join(' - ') + (k.shootout ? ` <span class="muted" style="font-size:11px">(${k.shootout.join('-')} n.s.)</span>` : '') : 'dag ' + k.day}</strong></div>`).join('');
        d.innerHTML = `<h2>🇪🇺 Europa Cup</h2>
            <div class="card"><div class="muted" style="font-size:12px">Geplaatst als ${esc(e.reason)} · verdiend: <strong>${UTILS.fmtMoney(e.prize)}</strong></div>${status}</div>
            <div class="card"><h3 style="margin-top:0">Groep</h3><table><thead><tr><th>#</th><th>Club</th><th>G</th><th>DS</th><th>Pt</th></tr></thead><tbody>${rows}</tbody></table>
                <p class="muted" style="font-size:12px">De top 2 gaat door naar de kwartfinale.</p>${fx}</div>
            ${ko ? `<div class="card"><h3 style="margin-top:0">Knock-out</h3>${ko}</div>` : ''}
            <div class="card"><h3 style="margin-top:0">Premies</h3><div class="muted" style="font-size:13px; line-height:1.7">
                Deelname: <strong>${UTILS.fmtMoney(P.participation)}</strong> · winst/gelijk in de groep: <strong>${UTILS.fmtMoney(P.groupWin)}</strong> / <strong>${UTILS.fmtMoney(P.groupDraw)}</strong><br>
                Groep overleefd: <strong>${UTILS.fmtMoney(P.advance)}</strong> · kwartfinale gewonnen: <strong>${UTILS.fmtMoney(P.koWins[0])}</strong> · halve finale: <strong>${UTILS.fmtMoney(P.koWins[1])}</strong><br>
                Finale: winnaar <strong>${UTILS.fmtMoney(P.koWins[2])}</strong> (+12 reputatie), verliezer <strong>${UTILS.fmtMoney(P.runnerUp)}</strong></div></div>`;
        return d;
    },

    ClubHistory() {
        const d = document.createElement('div');
        const esc = UTILS.escapeHtml;
        const h = Engine.ensureClubHistory();
        const name = Store.state.club.name;
        const t = h.trophies || [];
        const majors = t.filter(x => x.major).length;
        const shelf = t.length ? `<div class="trophy-shelf">${[...t].reverse().map(x => `<div class="trophy ${x.major ? 'major' : ''}"><div class="trophy-ic">${x.icon}</div><div class="trophy-l">${esc(x.label)}</div><div class="muted" style="font-size:11px">Seizoen ${x.season}</div></div>`).join('')}</div>`
            : `<p class="muted">De prijzenkast is nog leeg. Pak een titel, promotie of beker!</p>`;
        const players = Object.entries(h.players || {}).map(([id, r]) => ({ id, ...r }));
        const inTeam = new Set((Store.state.team || []).map(p => p.id));
        const legendRow = (r, i, val) => `<tr><td>${i + 1}</td><td><strong>${esc(r.flag || '')} ${esc(r.name)}</strong>${Engine.isLegend(r) ? ' <span class="legend-tag">Legende</span>' : ''}${inTeam.has(r.id) ? ' <span class="muted" style="font-size:11px">• speelt nog</span>' : ''}<br><span class="muted" style="font-size:11px">${r.pos} · S${r.first}${r.last && r.last !== r.first ? '–S' + r.last : ''}</span></td><td style="text-align:right"><strong>${val(r)}</strong></td></tr>`;
        const byApps = [...players].sort((a, b) => b.apps - a.apps).slice(0, 10);
        const byGoals = [...players].filter(r => r.goals > 0).sort((a, b) => b.goals - a.goals).slice(0, 5);
        const R = h.records || {};
        const rec = (icon, label, val, sub) => `<div class="rec"><div class="rec-ic">${icon}</div><div><div class="muted" style="font-size:11px">${label}</div><div class="rec-v">${val}</div>${sub ? `<div class="muted" style="font-size:11px">${sub}</div>` : ''}</div></div>`;
        const records = [
            R.bigWin && rec('💥', 'Grootste overwinning', R.bigWin.score, `tegen ${esc(R.bigWin.opp)} · ${esc(R.bigWin.comp)} · S${R.bigWin.season}`),
            R.bigLoss && rec('🥶', 'Zwaarste nederlaag', R.bigLoss.score, `tegen ${esc(R.bigLoss.opp)} · S${R.bigLoss.season}`),
            R.mostGoals && rec('🎆', 'Doelpuntrijkste duel', R.mostGoals.score, `tegen ${esc(R.mostGoals.opp)} · S${R.mostGoals.season}`),
            R.bestStreak && rec('🔥', 'Langste zegereeks', `${R.bestStreak.n} duels`, `seizoen ${R.bestStreak.season}`),
            R.bestUnbeaten && rec('🛡️', 'Langst ongeslagen', `${R.bestUnbeaten.n} duels`, `seizoen ${R.bestUnbeaten.season}`),
            R.mostPts && rec('📈', 'Meeste punten', `${R.mostPts.pts} pt`, `${esc(R.mostPts.league)} · S${R.mostPts.season}`),
            R.bestRank && rec('🏔️', 'Hoogste klassering', `${R.bestRank.rank}e`, `${esc(R.bestRank.league)} · S${R.bestRank.season}`),
            R.seasonTopScorer && rec('👟', 'Meeste goals in een seizoen', `${R.seasonTopScorer.goals}`, `${esc(R.seasonTopScorer.name)} · S${R.seasonTopScorer.season}`)
        ].filter(Boolean).join('');
        d.innerHTML = `<h2>🏛️ Clubhistorie</h2>
            <div class="card club-hero">${UTILS.getClubBadge(name, 56)}<div><div class="hero-team-name" style="font-size:22px">${esc(name)}</div><div class="muted" style="font-size:12px">Onder jouw leiding sinds seizoen ${h.since} · ${t.length} prijs${t.length === 1 ? '' : 'zen'}${majors ? ` (${majors} hoofdprijs${majors === 1 ? '' : 'zen'})` : ''}</div></div></div>
            <div class="card"><h3 style="margin-top:0">🏆 Prijzenkast</h3>${shelf}</div>
            <div class="card"><h3 style="margin-top:0">📜 Records</h3>${records ? `<div class="rec-grid">${records}</div>` : '<p class="muted">Speel wedstrijden om records te vestigen.</p>'}</div>
            <div class="card"><h3 style="margin-top:0">⭐ Meeste duels</h3>${byApps.length ? `<table><tbody>${byApps.map((r, i) => legendRow(r, i, x => x.apps)).join('')}</tbody></table>` : '<p class="muted">Nog geen wedstrijden gespeeld.</p>'}</div>
            <div class="card"><h3 style="margin-top:0">⚽ Topscorers aller tijden</h3>${byGoals.length ? `<table><tbody>${byGoals.map((r, i) => legendRow(r, i, x => x.goals)).join('')}</tbody></table>` : '<p class="muted">Nog geen doelpunten.</p>'}
                <p class="muted" style="font-size:12px">Legende: 100+ duels of 40+ goals voor de club.</p></div>`;
        return d;
    },

    Staff() {
        const d = document.createElement('div');
        const esc = UTILS.escapeHtml;
        const staff = Engine.ensureStaff();
        const mkt = Store.state.staffMarket || {};
        const stars = n => `<span class="pot-stars" style="font-size:14px">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
        const total = Object.values(staff).reduce((s, m) => s + (m ? m.wage : 0), 0);
        const qOf = st => Math.max(0, Math.min(1, (st - 1) / 4 * 0.85 + 0.15));
        const cards = Object.entries(STAFF_ROLES).map(([role, r]) => {
            const m = staff[role];
            const cur = m ? `<div class="staff-cur"><div><strong>${esc(m.name)}</strong> ${stars(m.stars)}<div class="muted" style="font-size:12px">${UTILS.fmtMoney(m.wage)}/wk · nog ${m.years} seizoen${m.years > 1 ? 'en' : ''}</div></div>
                    <button class="secondary" style="font-size:12px" onclick="Engine.fireStaff('${role}')">Ontslaan</button></div>
                    <div class="staff-eff">✅ ${r.effect(Engine.staffQ(role))}</div>`
                : `<div class="staff-cur vacant"><span class="muted">Vacature — nu geen effect</span></div>`;
            const cands = (mkt[role] || []).filter(c => !m || c.stars > m.stars);
            const list = cands.length ? cands.map(c => `<div class="staff-cand"><div><strong>${esc(c.name)}</strong> ${stars(c.stars)}<div class="muted" style="font-size:11px">${UTILS.fmtMoney(c.wage)}/wk · ${c.years} szn · ${r.effect(qOf(c.stars))}</div></div>
                    <button class="primary" style="font-size:12px" onclick="Engine.hireStaff('${role}','${c.id}')">${m ? 'Vervang' : 'Neem aan'}</button></div>`).join('')
                : `<div class="muted" style="font-size:12px; padding:6px 0">Geen betere kandidaten beschikbaar dit seizoen.</div>`;
            return `<div class="card staff-card"><h3 style="margin-top:0">${r.icon} ${r.name}</h3>${cur}
                <details ${m ? '' : 'open'}><summary class="muted" style="font-size:12px; cursor:pointer">Kandidaten (${cands.length})</summary>${list}</details></div>`;
        }).join('');
        d.innerHTML = `<h2>👔 Staf</h2>
            <div class="card"><div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap">
                <div><div class="muted" style="font-size:11px">Staf in dienst</div><div class="tile-value" style="font-size:22px">${Object.values(staff).filter(Boolean).length}/5</div></div>
                <div><div class="muted" style="font-size:11px">Salarissen</div><div class="tile-value" style="font-size:22px">${UTILS.fmtMoney(total)}/wk</div></div>
                <div><div class="muted" style="font-size:11px">Max. niveau kandidaten</div><div class="tile-value" style="font-size:22px">${stars(Engine.maxStaffStars())}</div></div></div>
                <p class="muted" style="font-size:12px; margin-bottom:0">Betere staf komt pas als je club hoger speelt en je reputatie groeit. Nieuwe kandidaten elk seizoen. Aannemen kost 4 weken salaris als tekengeld; ontslaan kost een afkoopsom.</p></div>
            ${cards}`;
        return d;
    },

    Squad() {
        const d=document.createElement('div');
        const mode = Store.state.ui.squadView || 'list';
        const toggle = `<div class="chips" style="margin-bottom:12px">
            <span class="chip ${mode === 'list' ? 'active' : ''}" data-squad-view="list">☰ Lijst</span>
            <span class="chip ${mode === 'cards' ? 'active' : ''}" data-squad-view="cards">⭐ Kaarten</span></div>`;
        if(mode === 'cards') { d.innerHTML = `<h2>Jouw Selectie</h2>${toggle}${this._squadCards()}`; return d; }
        let h=`<h2>Jouw Selectie</h2>${toggle}<div class="card"><table><thead><tr><th>Pos</th><th>Naam</th><th>OVR</th><th title="Aanval">AAN</th><th title="Verdediging">VER</th><th title="Snelheid">SNL</th><th>Status</th><th>Contract</th><th>Waarde</th><th>Actie</th></tr></thead><tbody>`;
        
        const l = Store.state.lineup || {};
        const inLineup = new Set([l.gk, ...(l.def||[]), ...(l.mid||[]), ...(l.att||[])].filter(Boolean));

        Store.state.team.forEach(p=>{
            let c = p.ovr>=70 ? "color:#22c55e" : "";
            const years = p.contractYears ?? 1;
            let conColor = "";
            let conText = `${years} szn`;
            if(years <= 1) { conColor = "color:#ef4444; font-weight:bold"; conText += " ⚠️"; }

            // Status: verkocht (wacht op window) / blessure / schorsing / basisspeler
            const pendingSale = (Store.state.pendingSales || []).find(s => s.playerId === p.id);
            let status = inLineup.has(p.id) ? `<span class="pill" style="background:rgba(34,197,94,0.15); color:#22c55e">Basis</span>` : `<span class="muted" style="font-size:11px">Bank</span>`;
            if(p.injuredWeeks > 0) status = `<span style="color:#ef4444; font-size:12px">🚑 ${p.injuredWeeks} wk</span>`;
            else if(p.suspended > 0) status = `<span style="color:#ef4444; font-size:12px">🟥 Geschorst</span>`;
            if(pendingSale) status = `<span style="color:#fbbf24; font-size:12px">🚚 Vertrekt (→ ${pendingSale.club})</span>`;

            const onList = Store.state.transferList.includes(p.id);
            let btnAction = "";
            if(pendingSale) {
                btnAction = `<span class="muted" style="font-size:11px">Verkocht</span>`;
            } else if(years <= 1) {
                 btnAction = `<button class="primary btn-extend" data-id="${p.id}" style="font-size:10px; padding:4px 6px">✍️ Verleng</button>`;
            } else {
                 const btnClass = onList ? "secondary" : "danger";
                 const btnLabel = onList ? "Terug" : "Verkoop";
                 btnAction = `<button class="${btnClass} btn-list" data-id="${p.id}" style="font-size:10px; padding:4px 6px">${btnLabel}</button>`;
            }

            const face = UTILS.getPlayerFace(p, 38, { club: Store.state.club.name });
            const potentialTag = Engine.growthLevel(p) === 3 ? ` <span title="Groot potentieel (${p.potential})" style="font-size:11px">🌟</span>` : Engine.growthLevel(p) === 0 ? ` <span class="pot-max" title="Kan niet verder groeien">Plafond</span>` : "";

            h+=`<tr>
                <td><span class="pill ${p.pos === 'K' ? 'pill-gk' : ''}">${p.pos}</span></td>
                <td>
                    <div class="club-row">
                        ${face}
                        <div data-player-profile="${p.id}" style="cursor:pointer"><strong>${p.flag || ''} ${p.name}</strong>${potentialTag}${UTILS.formArrow(p.form)}<br><span class="muted">${p.age} jr • ${UTILS.fmtMoney(p.wage)}/wk</span></div>
                    </div>
                </td>
                <td style="${c};font-weight:bold">${p.ovr}<br>${Engine.condHtml(p, { noText: true })}</td>
                <td class="muted" style="font-size:13px">${p.att || '-'}</td>
                <td class="muted" style="font-size:13px">${p.def || '-'}</td>
                <td class="muted" style="font-size:13px">${p.spd || '-'}</td>
                <td>${status}<br>${Engine.condHtml(p)}</td>
                <td style="${conColor}">${conText}</td>
                <td class="money">${UTILS.fmtMoney(p.value)}</td>
                <td>${btnAction}</td>
            </tr>`;
        });
        d.innerHTML=h+`</tbody></table><p class="muted" style="font-size:12px; margin-top:10px">* Tik op een speler voor zijn profiel, potentieel en groeigrafiek. Spelers met nog 1 seizoen contract kun je verlengen. Contracten lopen af aan het einde van het seizoen. 🌟 = groot groeipotentieel, <strong>Plafond</strong> = training maakt hem niet meer beter. Het balkje is de conditie: onder 80% speelt iemand iets minder goed, onder 70% is hij moe.</p></div>`;
        return d;
    },

    // Selectie als spelerskaarten, gesorteerd per linie en rating
    _squadCards() {
        const l = Store.state.lineup || {};
        const inLineup = new Set([l.gk, ...(l.def||[]), ...(l.mid||[]), ...(l.att||[])].filter(Boolean));
        const order = { GK: 0, DEF: 1, MID: 2, ATT: 3 };
        const groups = [['GK', 'Keepers'], ['DEF', 'Verdedigers'], ['MID', 'Middenvelders'], ['ATT', 'Aanvallers']];
        const sorted = [...Store.state.team].sort((a, b) => order[Engine.getPosGroup(a.pos)] - order[Engine.getPosGroup(b.pos)] || b.ovr - a.ovr);
        let html = '';
        groups.forEach(([g, label]) => {
            const ps = sorted.filter(p => Engine.getPosGroup(p.pos) === g);
            if(!ps.length) return;
            html += `<h3 style="margin:14px 0 8px">${label} <span class="badge">${ps.length}</span></h3><div class="pc-grid">`;
            ps.forEach(p => {
                const sale = Engine.saleState(p);
                let badge = inLineup.has(p.id) ? '<span class="pc-pill pc-pill-basis">Basis</span>' : '';
                if(p.injuredWeeks > 0) badge = `<span class="pc-pill pc-pill-bad">🚑 ${p.injuredWeeks}</span>`;
                else if(p.suspended > 0) badge = '<span class="pc-pill pc-pill-bad">🟥</span>';
                if(sale.sale) badge = '<span class="pc-pill pc-pill-warn">Verkocht</span>';
                else if(sale.listed && !p.loan) badge += '<span class="pc-pill pc-pill-warn">Te koop</span>';
                const years = p.contractYears ?? 1;
                const footer = `<span>${UTILS.fmtMoney(p.wage)}/wk</span><span style="${years <= 1 ? 'color:#ef4444;font-weight:700' : ''}">${years} szn</span>`;
                // Knoppen onder de kaart, zelfde acties als in de lijst
                let actions;
                if(sale.sale) actions = `<span class="pc-note">Naar ${UTILS.escapeHtml(sale.sale.club)}</span>`;
                else if(p.loan) actions = `<span class="pc-note">Huurspeler</span>`;
                else {
                    actions = sale.offer ? `<button class="primary btn-acc" data-id="${sale.offer.id}">Bekijk bod</button>`
                        : `<button class="${sale.listed ? 'secondary' : 'pc-sell'} btn-list" data-id="${p.id}">${sale.listed ? 'Terug' : 'Verkoop'}</button>`;
                    if(years <= 1) actions += `<button class="primary btn-extend" data-id="${p.id}">Verleng</button>`;
                }
                html += `<div class="pc-cell"><div data-player-profile="${p.id}" style="cursor:pointer">${Cards.render(p, { badge, footer, growth: Engine.growthLevel(p), cond: Engine.condHtml(p) })}</div><div class="pc-actions">${actions}</div></div>`;
            });
            html += `</div>`;
        });
        return html + `<p class="muted" style="font-size:12px; margin-top:12px">Brons &lt; 60 · Zilver 60-69 · Goud 70-79 · Elite 80+. Tik op een kaart voor het profiel en potentieel. <strong>Verkoop</strong> zet een speler op de transferlijst, daarna kunnen clubs bieden. <strong>Plafond</strong> = training maakt hem niet meer beter. Onder 80% conditie speelt iemand iets minder goed, onder 70% is hij moe.</p>`;
    },

    TransferMarket() {
        const d=document.createElement('div');
        const isOpen = Engine.isTransferWindowOpen();
        const statusColor = isOpen ? "#22c55e" : "#ef4444";
        const statusText = isOpen ? "OPEN" : "GESLOTEN";

        let header = `<h2>Transfermarkt <span class="badge" style="background:${statusColor};color:white;font-size:12px;vertical-align:middle;margin-left:10px">${statusText}</span></h2>`;

        let banner = "";
        if(!isOpen) {
            banner = `<div class="card" style="background:rgba(251,191,36,0.1); border-color:#fbbf24">
                ⏳ <strong>De transfermarkt is gesloten</strong> tot ${Engine.nextWindowLabel()}.
                <br><span style="font-size:12px" class="muted">Je kunt nog steeds bieden en biedingen accepteren — deals worden dan pas officieel zodra de window opengaat.</span>
            </div>`;
        }

        if(isOpen && Engine.isDeadlineDay()) banner = `<div class="card deadline-card">⏰ <strong>DEADLINE DAY!</strong> Vandaag sluit de window. Clubs doen nog snel zaken en er staan <strong>koopjes</strong> (−15%) op de markt.</div>`;
        const ms = Engine.ensureMarketState();

        // --- LOPENDE TRANSFERS (vooraf afgesproken deals, wachtend op de window) ---
        const pendingIn = Store.state.pendingSignings || [];
        const pendingOut = Store.state.pendingSales || [];
        let pendingHtml = "";
        if(pendingIn.length > 0 || pendingOut.length > 0) {
            pendingHtml += `<h3>⏳ Lopende Transfers</h3><div class="card">`;
            pendingIn.forEach(s => {
                pendingHtml += `<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px dashed var(--border)">
                    <span>📥 <strong>${s.player.name}</strong> <span class="muted">(van ${s.from})</span></span>
                    <span style="color:#22c55e">${UTILS.fmtMoney(s.fee)}</span>
                </div>`;
            });
            pendingOut.forEach(s => {
                pendingHtml += `<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px dashed var(--border)">
                    <span>📤 <strong>${s.playerName}</strong> <span class="muted">→ ${s.club}</span></span>
                    <span style="color:#22c55e">${UTILS.fmtMoney(s.amount)}</span>
                </div>`;
            });
            pendingHtml += `</div>`;
        }

        let offersHtml = "";
        if(Store.state.incomingOffers.length > 0) {
            offersHtml += `<h3>📩 Binnenkomende Biedingen</h3><div class="card">`;
            Store.state.incomingOffers.forEach(o => { 
                const clubBadge = UTILS.getClubBadge(o.club, 24);
                offersHtml += `<div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px dashed var(--border); padding:10px 0;">
                    <div>
                        <div class="club-row"><span class="muted">Van:</span> ${clubBadge} <strong>${o.club}</strong></div>
                        <div style="margin-top:4px"><span class="muted">Op:</span> <strong>${o.playerName}</strong></div>
                        <div style="margin-top:4px"><span class="muted">Bod:</span> <span style="color:#22c55e; font-weight:bold">${UTILS.fmtMoney(o.amount)}</span>${(pl => pl ? ` <span class="muted" style="font-size:12px">(waarde ${UTILS.fmtShort(pl.value)})</span>` : '')(Store.state.team.find(x => x.id === o.playerId))}</div>
                    </div>
                    <div style="display:flex; gap:5px;"><button class="primary btn-acc" data-id="${o.id}">Bekijk</button><button class="danger btn-rej" data-id="${o.id}" >Afwijzen</button></div>
                </div>`; 
            });
            offersHtml += `</div>`;
        } else { offersHtml = `<div class="card" style="padding:15px; text-align:center; color:#aaa">Geen openstaande biedingen.</div>`; }

        // --- SCOUTINGNETWERK ---
        const scouts = Engine.ensureScouting();
        const regionRows = Object.entries(CONFIG.scoutRegions).map(([k, r]) => {
            const active = !!scouts[k];
            const count = Store.state.market.filter(p => Engine.regionOf(p) === k).length;
            const action = k === 'nl' ? `<span class="muted" style="font-size:11px">Thuisland</span>`
                : active ? `<button class="secondary scout-btn" onclick="Engine.fireScout('${k}')">Ontslaan</button>`
                : `<button class="primary scout-btn" onclick="Engine.hireScout('${k}')">+ ${UTILS.fmtMoney(Engine.scoutCost(k))}/wk</button>`;
            return `<div class="scout-row ${active ? 'scout-on' : ''}">
                <span class="scout-flag">${r.icon}</span>
                <span class="scout-name"><strong>${r.name}</strong><span class="muted">${active ? '✅ gescout' : 'schatting'} · ${count} op de markt</span></span>
                ${action}</div>`;
        }).join('');
        const activeCount = Object.keys(CONFIG.scoutRegions).filter(k => scouts[k]).length;
        const unknownCount = Store.state.market.filter(p => !Engine.isScouted(p)).length;
        const scoutHtml = `<details class="card scout-card"${Store.state.ui.scoutOpen ? ' open' : ''} ontoggle="Store.state.ui.scoutOpen=this.open">
            <summary><strong>🔎 Scoutingnetwerk</strong> <span class="muted">· ${activeCount}/${Object.keys(CONFIG.scoutRegions).length} regio's · ${unknownCount} speler${unknownCount === 1 ? '' : 's'} niet gescout</span></summary>
            <p class="muted" style="font-size:12px">Zonder scout in een regio zie je alleen een schatting van ${CONFIG.scoutRangeWidth} punten breed. Losse speler scouten: ${UTILS.fmtMoney(Engine.singleScoutCost())} (🔎).</p>
            <div class="scout-list">${regionRows}</div></details>`;

        // --- SPELERS KOPEN: filters + lijst die op een telefoon past ---
        const F = { pos: 'ALL', sort: 'ovr', can: false, ...(Store.state.ui.marketFilter || {}) };
        const inXI = new Map(Engine.getLineupPlayers().map(p => [p.id, p]));
        const worst = g => Math.min(...[...inXI.values()].filter(p => Engine.getPosGroup(p.pos) === g).map(p => p.ovr), 99);
        const rows = Store.state.market.map(p => {
            const known = Engine.isScouted(p), [lo, hi] = Engine.valueRange(p), refusal = Engine.ambitionRefusal(p);
            return { p, known, lo, hi, refusal, est: known ? p.ovr : Engine.ratingRange(p)[0] + 5, gain: known ? p.ovr - worst(Engine.getPosGroup(p.pos)) : 0 };
        });
        const list = rows.filter(r => (F.pos === 'ALL' || Engine.getPosGroup(r.p.pos) === F.pos) && (!F.can || (!r.refusal && r.lo <= Store.state.club.budget)))
            .sort((a, b) => F.sort === 'price' ? a.lo - b.lo : F.sort === 'age' ? a.p.age - b.p.age : b.est - a.est);
        const chip = (k, v, label) => `<button type="button" class="chip ${F[k] === v ? 'active' : ''}" data-market-filter="${k}:${v}" aria-pressed="${F[k] === v}">${label}</button>`;
        const filterHtml = `<div class="mk-filters">
            <div class="chips">${chip('pos', 'ALL', 'Alle')}${chip('pos', 'GK', 'Keeper')}${chip('pos', 'DEF', 'Verdediging')}${chip('pos', 'MID', 'Midden')}${chip('pos', 'ATT', 'Aanval')}</div>
            <div class="mk-sort"><label>Sorteer <select onchange="Engine.setMarketFilter('sort', this.value)"><option value="ovr" ${F.sort === 'ovr' ? 'selected' : ''}>Rating</option><option value="price" ${F.sort === 'price' ? 'selected' : ''}>Prijs</option><option value="age" ${F.sort === 'age' ? 'selected' : ''}>Leeftijd</option></select></label>
            <label><input type="checkbox" ${F.can ? 'checked' : ''} onchange="Engine.setMarketFilter('can', this.checked)"> Alleen haalbaar</label></div></div>`;
        const rowHtml = list.map(({ p, known, lo, hi, refusal, gain }) => {
            const wait = Engine.talksBlocked(p), room = known ? Engine.growthLevel(p) : 0;
            const tags = [p.bargain ? '<span class="bargain-tag">🔥 Koopje</span>' : '', gain >= 2 && !refusal ? `<span class="mk-tag mk-up">+${gain} op je basis</span>` : '',
                room === 3 ? '<span class="mk-tag">🌟 Talent</span>' : '', refusal ? `<span class="mk-tag mk-no">Wil niet naar Divisie ${Store.state.club.division}</span>` : '', wait ? `<span class="mk-tag mk-no">Praat over ${wait} rondes weer</span>` : ''].filter(Boolean).join('');
            const price = known ? UTILS.fmtShort(lo) : `${UTILS.fmtShort(lo)} - ${UTILS.fmtShort(hi)}`;
            return `<div class="mk-row ${refusal ? 'mk-off' : ''}">
                <div class="mk-face">${UTILS.getPlayerFace(p, 40, { club: p.fromClub || 'Vrije speler' })}</div>
                <div class="mk-main"><strong>${p.flag || ''} ${UTILS.escapeHtml(p.name)}</strong><span class="muted">${p.pos} · ${p.age} jr · ${UTILS.escapeHtml(p.fromClub || '-')}</span></div>
                <div class="mk-ovr">${known ? p.ovr : `<span class="ovr-range" title="Schatting: niet gescout">${Engine.ovrLabel(p)}</span>`}</div>
                ${tags ? `<div class="mk-tags">${tags}</div>` : ''}
                <div class="mk-foot"><div class="mk-price"><span class="muted">Vraagprijs</span><strong class="${lo > Store.state.club.budget ? 'mk-high' : ''}">${price}</strong></div>
                <div class="mk-actions">${known ? '' : `<button class="secondary" title="Scout deze speler (${UTILS.fmtMoney(Engine.singleScoutCost())})" aria-label="Scout ${UTILS.escapeHtml(p.name)}" onclick="Engine.scoutPlayer('${p.id}')">🔎</button>`}${Engine.canLoanIn(p) && !refusal ? `<button class="secondary" title="Huren tot einde seizoen (${UTILS.fmtMoney(Engine.loanFee(p))})" onclick="Engine.loanIn('${p.id}')">Huur</button>` : ''}<button class="primary btn-bid" data-id="${p.id}" ${refusal || wait ? 'disabled' : ''}>Bied</button></div></div>
            </div>`;
        }).join('');
        const marketHtml = `${scoutHtml}<h3>🛒 Spelers kopen <span class="muted" style="font-weight:500">(${list.length})</span></h3>${filterHtml}<div class="card mk-list">${rowHtml || '<p class="muted" style="text-align:center; padding:16px">Niemand voldoet aan je filters. Elke speelronde komen er nieuwe spelers bij.</p>'}</div>`;

        // --- HUREN & VERHUREN ---
        const loansIn = Store.state.team.filter(p => p.loan);
        const canOut = Store.state.team.filter(p => Engine.canLoanOut(p));
        let loanHtml = `<h3>🔁 Huren & verhuren</h3><div class="card">`;
        loanHtml += loansIn.length ? loansIn.map(p => `<div class="loan-row"><span>📥 <strong>${p.name}</strong> <span class="muted">(${p.pos}, ${p.ovr}) van ${p.loan.from}</span></span><span class="muted" style="font-size:12px">tot de zomer</span></div>`).join('') : '';
        loanHtml += (ms.loanedOut || []).map(l => `<div class="loan-row"><span>📤 <strong>${l.player.name}</strong> <span class="muted">(${l.player.pos}, ${l.player.ovr}) bij ${l.club}</span></span><span class="muted" style="font-size:12px">groeit door speeltijd</span></div>`).join('');
        loanHtml += canOut.length ? `<details style="margin-top:6px"><summary style="cursor:pointer; font-size:13px"><strong>Verhuren</strong> <span class="muted">· jonge bankspelers (t/m 23) krijgen speeltijd en de huurclub betaalt hun salaris</span></summary>
            ${canOut.map(p => `<div class="loan-row"><span>${p.name} <span class="muted">(${p.age} jr, ${p.pos}, ${p.ovr})</span></span><button class="secondary" style="font-size:12px" onclick="Engine.loanOut('${p.id}')">Verhuur</button></div>`).join('')}</details>`
            : `<div class="muted" style="font-size:12px">Huur jonge spelers (t/m 24) van clubs uit jouw of een hogere divisie via de knop <strong>Huur</strong> op de markt. Verhuren kan met jonge bankspelers als je selectie groter is dan 16.</div>`;
        if((ms.sellOn || []).length) loanHtml += `<div style="margin-top:8px; font-size:12px">💶 <strong>Doorverkooppercentages:</strong> ${ms.sellOn.map(c => `${c.name} (${c.pct}%, ${c.club})`).join(' · ')}</div>`;
        loanHtml += `</div>`;

        // --- TRANSFERNIEUWS ---
        const log = (ms.transferLog || []).slice(0, 8);
        const rum = (ms.rumors || []).slice(0, 4);
        const newsHtml = (log.length || rum.length) ? `<h3>📰 Transfernieuws</h3><div class="card">
            ${rum.map(r => `<div class="tn-row"><span>🗞️ <strong>${r.name}</strong> <span class="muted">(${r.ovr})</span> ${r.from} → ${r.to}?</span><span class="muted" style="font-size:11px">gerucht</span></div>`).join('')}
            ${log.map(t => `<div class="tn-row"><span>${t.mine ? '📤' : '✍️'} <strong>${t.name}</strong> <span class="muted">(${t.ovr})</span> ${t.from} → ${t.to}</span><span class="money" style="font-size:12px">${t.fee ? UTILS.fmtMoney(t.fee) : ''}</span></div>`).join('')}
        </div>` : '';

        d.innerHTML = header + banner + pendingHtml + offersHtml + marketHtml + loanHtml + newsHtml;
        return d;
    },

    YouthAcademy() {
        const d=document.createElement('div');
        const level = Store.state.club.facilities.training;
        if(level < 3) { d.innerHTML = `<h2>Jeugdopleiding</h2><div class="card" style="text-align:center; padding:40px;"><h1 style="font-size:40px">🔒</h1><h3>Academy Gesloten</h3><p class="muted">Je hebt <strong>Trainingscomplex Niveau 3</strong> nodig.</p><p>Huidig niveau: ${level}</p></div>`; return d; }
        
        let listHtml = "";
        if(Store.state.youthAcademy.length === 0) { listHtml = `<p class="muted">Geen talenten. Stuur de scout op pad!</p>`; } 
        else {
            listHtml = `<table><thead><tr><th>Pos</th><th>Naam / scout</th><th>OVR</th><th>Actie</th></tr></thead><tbody>`;
            Store.state.youthAcademy.forEach(p => { 
                const face = UTILS.getPlayerFace(p, 38, { club: Store.state.club.name });
                // Scoutingoordeel (A-D) i.p.v. het exacte potentieel: de scout kan zich vergissen
                let potHtml;
                if(p.scoutGrade) {
                    const col = { A: '#22c55e', B: '#22c55e', C: '#facc15', D: 'var(--text-muted)' }[p.scoutGrade];
                    potHtml = `<span style="color:${col}; font-weight:bold">${Engine.scoutGradeLabel(p.scoutGrade)}</span>`;
                } else {
                    const gap = (p.potential || p.ovr) - p.ovr;
                    potHtml = gap >= 15 ? `<span style="color:#22c55e; font-weight:bold">🌟🌟🌟 Toptalent</span>` : gap >= 8 ? `<span style="color:#22c55e">🌟🌟 Veelbelovend</span>` : gap >= 3 ? `<span style="color:#facc15">🌟 Beperkt</span>` : `<span class="muted">-</span>`;
                }
                if(p.age >= 19) potHtml += `<br><span style="color:#f97316; font-size:11px">⏳ Laatste jaar</span>`;
                listHtml += `<tr>
                    <td>${p.pos}</td>
                    <td>
                        <div class="club-row">
                            ${face}
                            <div><strong>${p.flag || ''} ${p.name}</strong> (${p.age} jr)<br><span style="font-size:12px">${potHtml}</span></div>
                        </div>
                    </td>
                    <td>${p.ovr}</td>
                    <td><button class="primary btn-sign" data-id="${p.id}">Contract (€ 5.000)</button></td>
                </tr>`; 
            });
            listHtml += `</tbody></table>`;
        }
        d.innerHTML = `<h2>Jeugdopleiding</h2><div class="card" style="display:flex; justify-content:space-between; align-items:center"><div><h3>Hoofd Scout</h3><div class="muted">Kost per sessie: <strong>€ 25.000</strong></div><div class="muted" style="font-size:12px; margin-top:4px">Talenten groeien elk seizoen (sneller met een beter trainingscomplex). Op 20 jaar vertrekken ze als je ze niet doorschuift.</div></div><button class="primary" id="btn-scout">🔎 Scout Talent</button></div><h3>Gescout Talent</h3><div class="card">${listHtml}</div>`;
        return d;
    },

    Tactics() {
        const d=document.createElement('div');
        let h=`<h2>Tactiek & Opstelling</h2>`;
        const nextM = Engine.getMyNextMatch();
        if(nextM && nextM.opponent.style && CONFIG.tactics[nextM.opponent.style]) {
            h += `<div class="card" style="font-size:13px">🔎 Volgende tegenstander <strong>${nextM.opponent.name}</strong> speelt <strong>${CONFIG.tactics[nextM.opponent.style].name}</strong>.</div>`;
        }
        h += `<div class="card" style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr))">`;
        for(let k in CONFIG.tactics) {
            let t = CONFIG.tactics[k];
            let active = Store.state.club.tactic === k ? "border:2px solid #22c55e;background:rgba(34,197,94,0.1)" : "border:1px solid var(--border)";
            h+=`<div onclick="Engine.setTactic('${k}')" style="padding:15px;border-radius:8px;cursor:pointer;${active}"><h3>${t.name}</h3><p class="muted" style="font-size:12px">${t.desc}</p></div>`;
        }
        h += `</div>`;

        // --- OPSTELLING OP HET VELD ---
        const slots = Engine.getLineupSlots();
        const f = Engine.getFormation();
        const strength = Engine.calculatePlayerTeamStrength();
        const club = Store.state.club.name;
        const fitClass = (fit) => fit >= 0.97 ? 'fit-good' : fit >= 0.85 ? 'fit-ok' : 'fit-bad';

        // Posities op het veld per linie (aanval boven); volgorde = links naar rechts
        const rows = { GK: 89, DEF: 68, MID: 44, ATT: 18 };
        const rowCounts = { GK: 1, DEF: f.def, MID: f.mid, ATT: f.att };
        const rowIdx = { GK: 0, DEF: 0, MID: 0, ATT: 0 };

        let nodes = "";
        slots.forEach(s => {
            const i = rowIdx[s.group]++;
            const x = ((i + 1) / (rowCounts[s.group] + 1)) * 100;
            const y = rows[s.group];
            const p = Store.state.team.find(t => t.id === s.id);
            let inner;
            if(p) {
                const eff = Engine.effectiveOvr(p, s.group, s.role);
                const fit = Engine.roleFit(p.pos, s.role);
                inner = `<div class="pn-role">${s.role}</div>
                    <div class="pn-avatar">${UTILS.getPlayerFace(p, 40, { club })}<span class="pn-ovr ${fitClass(fit)}" title="${p.pos} op ${s.role}: ${eff}${eff < p.ovr ? ` (van ${p.ovr})` : ''}">${eff}</span></div>
                    ${Engine.condHtml(p, { noText: true })}
                    <div class="player-info">${UTILS.escapeHtml(p.name.split(" ").slice(-1)[0])}${p.pos !== s.role ? ` <span class="pn-pos">${p.pos}</span>` : ''}</div>`;
            } else {
                inner = `<div class="pn-role">${s.role}</div><div class="pn-avatar pn-empty">+</div><div class="player-info">Leeg</div>`;
            }
            nodes += `<div class="player-node" data-slot-group="${s.group}" data-slot-key="${s.key}" data-slot-index="${s.index}" data-slot-role="${s.role}" ${p ? `data-drag-slot="${s.key}:${s.index}" data-drag-id="${p.id}"` : ''} style="left:${x}%; top:${y}%">${inner}</div>`;
        });

        // Bank: beschikbare spelers om erin te slepen (of tik op een plek voor de lijst)
        const inXI = new Set(slots.map(s => s.id).filter(Boolean));
        const bench = Store.state.team.filter(p => !inXI.has(p.id))
            .sort((a, b) => (Engine.isAvailable(b) - Engine.isAvailable(a)) || b.ovr - a.ovr);
        const benchHtml = bench.map(p => {
            const avail = Engine.isAvailable(p);
            const st = p.injuredWeeks > 0 ? '🚑' : p.suspended > 0 ? '🟥' : '';
            return `<div class="bench-chip ${avail ? '' : 'bench-off'}" ${avail ? `data-drag-bench="${p.id}" data-drag-id="${p.id}"` : ''}>
                ${UTILS.getPlayerFace(p, 34, { club })}
                <div class="bench-text"><strong>${UTILS.escapeHtml(p.name.split(" ").slice(-1)[0])}</strong><span>${p.pos} · ${p.ovr}${st ? ' ' + st : ''} · ${Engine.condOf(p)}%</span></div>
            </div>`;
        }).join('');

        h += `
        <div class="card">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px">
                <div>
                    <h3 style="margin:0">Opstelling <span class="badge">${f.def}-${f.mid}-${f.att}</span></h3>
                    <span class="muted" style="font-size:12px">Sleep spelers om te wisselen, of tik op een plek. Kleur = hoe goed de positie past.</span>
                </div>
                <div style="display:flex; align-items:center; gap:12px">
                    <div style="text-align:center"><div class="muted" style="font-size:10px; text-transform:uppercase">Elftal Rating</div><strong class="num" style="font-size:24px; color:var(--accent-text)">${strength}</strong></div>
                    <button class="secondary" id="btn-auto-lineup">✨ Auto-opstelling</button>
                </div>
            </div>
            <label class="switch-row" style="margin-top:12px"><input type="checkbox" id="chk-auto-lineup" ${Store.state.club.autoLineup ? 'checked' : ''} onchange="Engine.setAutoLineup(this.checked)">
                <span><strong>Elke speelronde automatisch opstellen</strong><small class="muted">Je assistent let op conditie, vorm en blessures. Verzet je zelf een speler, dan gaat dit uit.</small></span></label>
            <div class="fit-legend"><span><i class="fit-dot fit-good"></i>eigen positie</span><span><i class="fit-dot fit-ok"></i>verwant</span><span><i class="fit-dot fit-bad"></i>uit positie</span><span><span class="cond cond-ok"><span class="cond-bar"><i style="width:80%"></i></span></span> conditie</span></div>
            <div class="pitch-container" id="pitch">
                <div class="pitch-line center-line" style="width:100%; height:2px; top:50%; left:0; transform:none"></div>
                <div class="pitch-line center-circle"></div>
                <div class="pitch-line box-top"></div>
                <div class="pitch-line box-bottom"></div>
                ${nodes}
            </div>
            <h3 style="margin:16px 0 8px">Bank <span class="badge">${bench.length}</span></h3>
            <div class="bench-list" id="bench">${benchHtml || '<span class="muted">Geen wissels beschikbaar.</span>'}</div>
        </div>`;

        d.innerHTML = h;
        return d;
    },

    Facilities() {
        const d = document.createElement('div');
        const f = Store.state.club.facilities;
        const div = Store.state.club.division;
        const divFactor = 6 - div;

        // Tekeningen in clubkleuren; overdag in het lichte thema, 's avonds in het donkere
        const colors = Engine.getClubColors(Store.state.club.name);
        // Zelfde regel als de rest van de app: bij een (bijna) zwarte of witte hoofdkleur gaat de tweede kleur voor
        const accent = document.documentElement.style.getPropertyValue('--club-main').trim() || colors.main;
        const sceneCtx = { main: accent, sec: accent === colors.main ? colors.sec : colors.main, name: Engine.getStadiumName(), night: Store.state.ui.theme !== 'light' };
        // Net geüpgraded? Dan speelt één keer de bouwanimatie (gezet door Engine.upgradeFacility)
        const built = window.UI ? window.UI.builtFacility : null;
        if(built) window.UI.builtFacility = null;

        // 8 bolletjes die het huidige niveau tonen
        const levelDots = (level) => {
            let dots = '';
            for(let i = 1; i <= 8; i++) dots += `<span class="level-dot${i <= level ? ' filled' : ''}"></span>`;
            return `<div class="level-dots">${dots}</div>`;
        };

        // Eén regel: label + huidige waarde + (indien niet max) pijl naar volgend niveau
        const impactRow = (label, currentStr, nextStr) => {
            const nextHtml = nextStr !== null
                ? `<span class="impact-arrow">→</span> <strong style="color:var(--accent)">${nextStr}</strong>`
                : `<span class="muted" style="font-size:11px">max</span>`;
            return `<div class="impact-row"><span class="muted">${label}</span><div>${currentStr} ${nextHtml}</div></div>`;
        };

        const buildCard = (type, icon, title, tagline, rows) => {
            const level = f[type];
            const isMax = level >= 8;
            const cost = isMax ? null : CONFIG.costs[type][level];
            const btnHtml = isMax
                ? `<button disabled style="width:100%">Max. niveau bereikt</button>`
                : `<button class="primary" onclick="Engine.upgradeFacility('${type}')" style="width:100%">Upgrade naar Lvl ${level + 1} (${UTILS.fmtMoney(cost)})</button>`;
            const maint = Engine.getMaintenanceCost(type, level);

            return `
            <div class="facility-card" data-facility="${type}">
                <div class="facility-scene">
                    ${Buildings.svg(type, level, sceneCtx, built && built.type === type ? built.from : null)}
                    <span class="facility-stage">${UTILS.escapeHtml(Buildings.stageName(type, level))}</span>
                </div>
                <div class="facility-body">
                <h3 style="margin-bottom:2px">${icon} ${title} <span class="badge">Lvl ${level}</span></h3>
                <p class="muted" style="font-size:12px; margin:0 0 8px">${tagline}</p>
                ${levelDots(level)}
                <div class="impact-list">${rows.join('')}</div>
                <div class="impact-row" style="border-top:1px dashed var(--border); margin-top:4px; padding-top:8px">
                    <span class="muted">Onderhoud</span><span style="color:#ef4444">-${UTILS.fmtMoney(maint)}/wk</span>
                </div>
                <div style="margin-top:12px">${btnHtml}</div>
                </div>
            </div>`;
        };

        // --- STADION ---
        const nextStadium = f.stadium < 8 ? f.stadium + 1 : null;
        const ticketNow = Engine.getTicketIncomeEstimate(div, f.stadium);
        const ticketNext = nextStadium ? Engine.getTicketIncomeEstimate(div, nextStadium) : null;
        const bonusNow = Engine.getStadiumMatchBonus(f.stadium);
        const bonusNext = nextStadium ? Engine.getStadiumMatchBonus(nextStadium) : null;
        const sponsorNow = Engine.getStadiumSponsorBase(divFactor, f.stadium);
        const sponsorNext = nextStadium ? Engine.getStadiumSponsorBase(divFactor, nextStadium) : null;

        const stadiumCard = buildCard('stadium', '🏟️', 'Stadion', 'Meer capaciteit = meer tickets, thuisvoordeel én aantrekkelijker voor stadionsponsors.', [
            impactRow('🎟️ Tickets per thuiswedstrijd', `+${UTILS.fmtMoney(ticketNow)}`, ticketNext !== null ? `+${UTILS.fmtMoney(ticketNext)}` : null),
            impactRow('💪 Thuisvoordeel (teamsterkte)', `+${bonusNow}`, bonusNext !== null ? `+${bonusNext}` : null),
            impactRow('🤝 Stadionsponsor-indicatie', `~${UTILS.fmtMoney(sponsorNow)}/wk`, sponsorNext !== null ? `~${UTILS.fmtMoney(sponsorNext)}/wk` : null),
            impactRow('📺 Reclameborden', `${Engine.getBoardSlots(f.stadium)} × ${UTILS.fmtMoney(Engine.getBoardAmount(f.stadium))}`, nextStadium ? `${Engine.getBoardSlots(nextStadium)} × ${UTILS.fmtMoney(Engine.getBoardAmount(nextStadium))}` : null),
        ]);

        // --- TRAINING ---
        const nextTraining = f.training < 8 ? f.training + 1 : null;
        const slotsNow = Engine.getTrainingSlots(f.training);
        const slotsNext = nextTraining ? Engine.getTrainingSlots(nextTraining) : null;
        const growthNow = Engine.getTrainingGrowthRange(f.training);
        const growthNext = nextTraining ? Engine.getTrainingGrowthRange(nextTraining) : null;
        const youthUnlocked = f.training >= 3;

        const trainingRows = [
            impactRow('💪 Groei per sessie', `+${growthNow.min} tot +${growthNow.max} OVR`, growthNext ? `+${growthNext.min} tot +${growthNext.max} OVR` : null),
            impactRow('👥 Spelers per sessie', `${slotsNow}`, (slotsNext !== null && slotsNext !== slotsNow) ? `${slotsNext}` : null),
        ];
        trainingRows.push(youthUnlocked
            ? impactRow('🎓 Jeugdopleiding', '🔓 Ontgrendeld', null)
            : impactRow('🎓 Jeugdopleiding', '🔒 Vereist Lvl 3', f.training + 1 >= 3 ? '🔓 Ontgrendeld' : null));

        const trainingCard = buildCard('training', '🏋️', 'Training', 'Meer en snellere spelersgroei, en de sleutel tot je jeugdopleiding.', trainingRows);

        // --- MEDISCH ---
        const nextMedical = f.medical < 8 ? f.medical + 1 : null;
        const chanceNow = Engine.getInjuryChance(f.medical);
        const chanceNext = nextMedical ? Engine.getInjuryChance(nextMedical) : null;
        const reductionNow = Engine.getInjuryDurationReduction(f.medical);
        const reductionNext = nextMedical ? Engine.getInjuryDurationReduction(nextMedical) : null;

        const medicalCard = buildCard('medical', '🏥', 'Medische Staf', 'Minder blessures en spelers die sneller herstellen.', [
            impactRow('🚑 Blessurekans (per 10 min)', `${(chanceNow * 100).toFixed(1)}%`, chanceNext !== null ? `${(chanceNext * 100).toFixed(1)}%` : null),
            impactRow('🔋 Herstel na een wedstrijd', `${Math.round(Engine.recoveryRate(f.medical) * 100)}% per week`, nextMedical ? `${Math.round(Engine.recoveryRate(nextMedical) * 100)}% per week` : null),
            impactRow('⏱️ Kortere uitvalduur', `-${reductionNow} wk`, (reductionNext !== null && reductionNext !== reductionNow) ? `-${reductionNext} wk` : null),
        ]);

        d.innerHTML = `<h2>Faciliteiten</h2><div class="facilities-grid">${stadiumCard}${trainingCard}${medicalCard}</div>`;
        // De upgradeknop staat onder de tekening: op mobiel even terugscrollen zodat je het ziet bouwen
        if(built) requestAnimationFrame(() => {
            const scene = d.querySelector(`[data-facility="${built.type}"] .facility-scene`), view = document.getElementById('view');
            if(scene && view && scene.getBoundingClientRect().top < view.getBoundingClientRect().top) scene.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        return d;
    },

    League() { 
        const d=document.createElement('div'); 
        const v=Store.state.ui.viewDivision; 
        let c=`<div class="chips" style="margin-bottom:15px">`; 
        for(let i=1;i<=5;i++) c+=`<span class="chip ${v===i?'active':''}" onclick="Store.state.ui.viewDivision=${i};UI.render()">${UTILS.getLeagueShort(i)}</span>`; 
        c+="</div>"; 
        
        let h=`<h2>Competitie</h2><div class="card">${c}<table class="league-table"><thead><tr><th>#</th><th>Club</th><th>G</th><th>W</th><th>G</th><th>V</th><th>DS</th><th>Pt</th></tr></thead><tbody>`; 
        let t=[...Store.state.competitions[v]].sort((a,b)=>b.pts-a.pts||b.gd-a.gd); 
        
        t.forEach((x,i)=>{
            let rowClass = "";
            if(x.id===Store.state.club.id) { rowClass += " my-club"; }
            if(v > 1 && i < 2) { rowClass += " promo"; }
            if(v < 5 && i >= t.length - 2) { rowClass += " rele"; }

            const badge = UTILS.getClubBadge(x.name, 28);
            const gdColor = x.gd > 0 ? "color:#22c55e" : (x.gd < 0 ? "color:#ef4444" : "");
            // Stijger/daler t.o.v. vorige speelronde
            let move = '<span class="rank-move"></span>';
            if(x.prevRank && x.played > 1) {
                const delta = x.prevRank - (i + 1);
                if(delta > 0) move = `<span class="rank-move up" title="${delta} plek${delta > 1 ? 'ken' : ''} gestegen">▲</span>`;
                else if(delta < 0) move = `<span class="rank-move down" title="${-delta} plek${delta < -1 ? 'ken' : ''} gedaald">▼</span>`;
            }
            const isRival = x.id === Store.state.club.rivalId && v === Store.state.club.division;
            const formDots = (x.form || []).map(f => `<span class="form-dot form-dot-${f}" title="${f === 'W' ? 'Winst' : f === 'V' ? 'Verlies' : 'Gelijk'}"></span>`).join('');

            h+=`<tr class="${rowClass}${isRival ? ' rival-row' : ''}">
                <td><div class="rank-cell">${i+1}${move}</div></td>
                <td><div class="club-row">${badge} <div style="min-width:0"><span>${UTILS.escapeHtml(x.name)}</span>${isRival ? ' <span class="rival-tag" title="Jouw rivaal">🔥</span>' : ''}${formDots ? `<div class="form-dots">${formDots}</div>` : ''}</div></div></td>
                <td>${x.played}</td><td>${x.won}</td><td>${x.draw}</td><td>${x.lost}</td>
                <td style="${gdColor}">${x.gd > 0 ? '+' : ''}${x.gd}</td>
                <td><strong>${x.pts}</strong></td>
            </tr>`
        }); 
        h += `</tbody></table>
        <div style="display:flex; gap:15px; margin-top:12px; font-size:11px" class="muted">
            ${v > 1 ? '<span><span class="legend-dot" style="background:#22c55e"></span> Promotie</span>' : ''}
            ${v < 5 ? '<span><span class="legend-dot" style="background:#ef4444"></span> Degradatie</span>' : ''}
            <span>🔥 Rivaal</span><span><span class="form-dot form-dot-W"></span><span class="form-dot form-dot-G"></span><span class="form-dot form-dot-V"></span> Vorm</span>
        </div></div>`;
        d.innerHTML=h; 
        return d; 
    },

    TopScorers() {
        const d = document.createElement('div');
        const v = Store.state.ui.viewDivision;
        let c = `<div class="chips" style="margin-bottom:15px">`;
        for(let i=1; i<=5; i++) c += `<span class="chip ${v===i?'active':''}" onclick="Store.state.ui.viewDivision=${i};UI.render()">${UTILS.getLeagueShort(i)}</span>`;
        c += `</div>`;

        const all = Object.values(Store.state.topScorers || {}).filter(s => s.division === v).sort((a,b) => b.goals - a.goals);

        let rows = "";
        if(all.length === 0) {
            rows = `<tr><td colspan="4" class="muted" style="text-align:center; padding:20px">Nog geen doelpunten dit seizoen in deze divisie.</td></tr>`;
        } else {
            all.slice(0, 20).forEach((s, i) => {
                const isMe = s.club === Store.state.club.name;
                const badge = UTILS.getClubBadge(s.club, 26);
                rows += `<tr class="${isMe ? 'my-club' : ''}">
                    <td>${i+1}</td>
                    <td><strong>${s.name}</strong></td>
                    <td><div class="club-row">${badge} <span>${s.club}</span></div></td>
                    <td><strong style="color:var(--accent)">${s.goals}</strong></td>
                </tr>`;
            });
        }

        d.innerHTML = `<h2>⚽ Topscorers</h2><div class="card">${c}<table><thead><tr><th>#</th><th>Speler</th><th>Club</th><th>Goals</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        return d;
    },

    Fixtures() { 
        const d=document.createElement('div'); 
        const clubId = Store.state.club.id;
        const div = Store.state.club.division;
        const sched = Store.state.schedules ? Store.state.schedules[div] : null;
        const teams = Store.state.competitions[div] || [];
        const currentDay = Store.state.game.day;
        const played = Store.state.seasonResults || [];
        
        let h = `<h2>Programma & Uitslagen</h2>`;

        // 1. Laatste wedstrijd met details (events + tactiek)
        const last = [...played].reverse().find(r => r.isYou);
        if(last) {
            let details = "";
            if(last.note) details += `<div style="color:#fbbf24; font-size:11px; margin-bottom:4px;">${last.note}</div>`;
            if(last.events && last.events.length) details += last.events.map(e => `<span style="display:inline-block; margin-right:8px; font-size:11px; color:#aaa; background:rgba(255,255,255,0.05); padding:2px 6px; border-radius:4px;">${e.text ?? e}</span>`).join(" ");
            
            const homeBadge = UTILS.getClubBadge(last.home, 24);
            const awayBadge = UTILS.getClubBadge(last.away, 24);
            h += `<div class="card">
                <h3 style="font-size:14px">Laatste wedstrijd</h3>
                <div style="display:flex; justify-content:space-between; align-items:center; font-weight:bold; margin-bottom:5px;">
                    <div class="club-row" style="width:40%">${homeBadge} ${last.home}</div>
                    <span style="font-size:18px; color:var(--accent)">${last.score[0]}-${last.score[1]}</span>
                    <div class="club-row" style="width:40%; justify-content:flex-end">${last.away} ${awayBadge}</div>
                </div>
                <div style="line-height:1.6">${details || "<span class='muted' style='font-size:11px'>Geen hoogtepunten.</span>"}</div>
            </div>`;
        }

        // 2. Volledig seizoensschema van jouw club
        if(!sched) {
            h += `<div class="card"><p class="muted">Geen schema beschikbaar. Speel een ronde om het schema te genereren.</p></div>`;
            d.innerHTML = h;
            return d;
        }

        const byId = {};
        teams.forEach(t => byId[t.id] = t);

        let rows = "";
        sched.forEach((round, idx) => {
            const day = idx + 1;
            const m = round.find(x => x.h === clubId || x.a === clubId);
            if(!m) return; // vrijgeloot deze ronde
            
            const isHome = m.h === clubId;
            const opp = byId[isHome ? m.a : m.h];
            if(!opp) return;
            
            const oppBadge = UTILS.getClubBadge(opp.name, 22);
            const locTag = isHome 
                ? `<span class="pill" style="background:rgba(34,197,94,0.15); color:#22c55e">THUIS</span>` 
                : `<span class="pill" style="background:rgba(59,130,246,0.15); color:#3b82f6">UIT</span>`;

            // Uitslag opzoeken als de ronde al gespeeld is
            let resultCell = `<span class="muted">-</span>`;
            let rowStyle = "";
            
            if(day < currentDay) {
                const res = played.find(r => r.day === day);
                if(res) {
                    const myGoals = res.home === Store.state.club.name ? res.score[0] : res.score[1];
                    const oppGoals = res.home === Store.state.club.name ? res.score[1] : res.score[0];
                    let color = "#facc15", letter = "G"; // Gelijk
                    if(myGoals > oppGoals) { color = "#22c55e"; letter = "W"; }
                    else if(myGoals < oppGoals) { color = "#ef4444"; letter = "V"; }
                    resultCell = `<strong style="color:${color}">${res.score[0]} - ${res.score[1]}</strong> <span class="pill" style="background:${color}; color:#000; margin-left:6px">${letter}</span>`;
                }
            } else if(day === currentDay) {
                rowStyle = "background:rgba(34,197,94,0.08); border-left:3px solid var(--accent)";
                resultCell = `<span style="color:var(--accent); font-weight:bold">▶ Volgende</span>`;
            }

            rows += `<tr style="${rowStyle}">
                <td class="muted">${day}</td>
                <td><div class="club-row">${oppBadge} <span>${opp.name}</span></div></td>
                <td>${locTag}</td>
                <td>${resultCell}</td>
            </tr>`;
        });

        h += `<div class="card"><table><thead><tr><th>Dag</th><th>Tegenstander</th><th>Waar</th><th>Uitslag</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        
        d.innerHTML = h; 
        return d; 
    },

    Finance() { const d=document.createElement('div'); const f=Store.state.finance.lastWeek; let l=""; f.breakdown.forEach(x=>l+=`<div style="display:flex;justify-content:space-between;border-bottom:1px dashed var(--border);padding:5px 0"><span>${x.txt}</span><span style="color:${x.amt>=0?'#22c55e':'#ef4444'}">${UTILS.fmtMoney(x.amt)}</span></div>`); d.innerHTML=`<h2>Financiën</h2><div class="card"><h3 style="text-align:center;margin-bottom:20px">${UTILS.fmtMoney(Store.state.club.budget)}</h3><h4>Weekrapport</h4>${l}<div style="display:flex;justify-content:space-between;margin-top:10px;font-weight:bold;font-size:18px"><span>Totaal</span><span style="color:${f.profit>=0?'#22c55e':'#ef4444'}">${UTILS.fmtMoney(f.profit)}</span></div></div>`; return d; },

    History() {
        const d = document.createElement('div');
        const hist = Store.state.history || [];
        
        let content = "";
        if(hist.length === 0) {
            content = `<div class="card" style="text-align:center; padding:30px;"><span style="font-size:40px">📜</span><h3>Nog geen historie</h3><p class="muted">Speel een seizoen uit om hier data te zien.</p></div>`;
        } else {
            let rows = "";
            [...hist].reverse().forEach(h => {
                let badgeColor = "#facc15"; // Handhaving
                if(h.result === "Kampioen") badgeColor = "#a855f7";
                else if(h.result === "Promotie") badgeColor = "#22c55e";
                else if(h.result === "Degradatie") badgeColor = "#ef4444";
                else if(h.result === "Ontslagen") badgeColor = "#f97316";
                let cupTxt = h.cup || "-"; 
                
                rows += `<tr${h.review ? ` data-review-season="${h.season}" style="cursor:pointer" title="Bekijk het seizoensoverzicht"` : ''}>
                    <td>Seizoen ${h.season}${h.review ? ' 📊' : ''}</td>
                    <td>${h.teamName || '-'}</td>
                    <td>Divisie ${h.division}</td>
                    <td># ${h.rank}</td>
                    <td>${h.points}</td>
                    <td><span class="badge" style="background:${badgeColor}; color:#000">${h.result}</span>${h.objective === true ? ' ✅' : h.objective === false ? ' ❌' : ''}</td>
                    <td><strong>${cupTxt}</strong>${h.europe ? `<br><span class="muted" style="font-size:11px">🇪🇺 ${h.europe}</span>` : ''}</td> 
                </tr>`;
            });
            content = `<div class="card"><table><thead><tr><th>Seizoen</th><th>Club</th><th>Divisie</th><th>Pos</th><th>Pt</th><th>Res</th><th>Beker</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        }
        
        // --- MANAGERSPROFIEL & MIJLPALEN ---
        const car = Engine.ensureCareer();
        const st = car.stats;
        const winPct = st.matches > 0 ? Math.round(st.wins / st.matches * 100) : 0;
        const rival = Engine.getRival();
        const rep = Store.state.manager ? Store.state.manager.reputation : 50;
        const statBox = (label, val) => `<div style="text-align:center; padding:8px; background:var(--bg-body); border-radius:8px"><div class="muted" style="font-size:11px">${label}</div><div style="font-size:18px; font-weight:bold">${val}</div></div>`;
        // Zelf op zoek naar een andere club (niet als je werkloos bent: dan sta je al bij de vacatures)
        const hasClub = !(Store.state.manager && Store.state.manager.unemployed);
        const challengeBtn = hasClub
            ? `<button class="primary" id="btn-browse-jobs" style="width:100%; margin-bottom:12px">🔍 Zoek een nieuwe uitdaging</button>` : '';
        const profile = `<div class="card">
            <h3 style="margin-top:0">👔 Managersprofiel</h3>
            <div class="muted" style="font-size:12px; margin-bottom:10px">⭐ Reputatie ${rep}/100 (${Engine.reputationLabel(rep)}) • Clubs: ${car.clubs.length ? car.clubs.join(', ') : '-'}${CONFIG.difficulties[Store.state.game.mode] ? ` • Modus: ${CONFIG.difficulties[Store.state.game.mode].icon} ${CONFIG.difficulties[Store.state.game.mode].name}` : ''}</div>
            ${challengeBtn}
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(90px, 1fr)); gap:8px">
                ${statBox('Wedstrijden', st.matches)}
                ${statBox('W / G / V', `${st.wins}/${st.draws}/${st.losses}`)}
                ${statBox('Winst %', winPct + '%')}
                ${statBox('Doelsaldo', `${st.goalsFor}-${st.goalsAgainst}`)}
                ${statBox('Titels', st.titles)}
                ${statBox('Promoties', st.promotions)}
                ${statBox('Bekers', st.cups)}
                ${statBox('Derby\'s (W/V)', `${st.derbyWins}/${st.derbyLosses}`)}
                ${statBox('Ongeslagen reeks', st.bestUnbeaten)}
                ${statBox('Doelen gehaald', st.objectivesMet)}
            </div>
            ${rival && hasClub ? `<div style="margin-top:10px; font-size:13px">🔥 Huidige rivaal: <strong>${rival.name}</strong></div>` : ''}
        </div>`;

        const unlockedCount = ACHIEVEMENTS.filter(a => car.achievements[a.id]).length;
        const achHtml = ACHIEVEMENTS.map(a => {
            const got = car.achievements[a.id];
            return `<div style="display:flex; gap:10px; align-items:center; padding:8px; border-radius:8px; background:var(--bg-body); ${got ? '' : 'opacity:0.45; filter:grayscale(1)'}">
                <div style="font-size:24px">${got ? a.icon : '🔒'}</div>
                <div><strong style="font-size:13px">${a.name}</strong><div class="muted" style="font-size:11px">${a.desc}${got ? ` • Seizoen ${got.season}` : ''}</div></div>
            </div>`;
        }).join("");
        const achievements = `<div class="card"><h3 style="margin-top:0">🏅 Mijlpalen <span class="badge">${unlockedCount}/${ACHIEVEMENTS.length}</span></h3>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:8px">${achHtml}</div></div>`;

        d.innerHTML = `<h2>🏆 Carrière & Hall of Fame</h2>${profile}${achievements}<h3>Seizoenen</h3>${content}`;
        return d;
    },

    Settings() {
        const d = document.createElement('div');
        d.innerHTML = `
        <h2>⚙️ Instellingen</h2>
        <div class="card">
            <h3>🌙 Weergave</h3>
            <div class="chips">
                <button type="button" class="chip ${Store.state.ui.theme !== 'light' ? 'active' : ''}" data-theme-set="dark">Donker</button>
                <button type="button" class="chip ${Store.state.ui.theme === 'light' ? 'active' : ''}" data-theme-set="light">Licht</button>
            </div>
        </div>
        <div class="card">
            <h3>🧭 Tutorial & tips</h3>
            <p class="muted" style="font-size:13px">Korte uitleg bovenaan elk scherm en de checklist "Eerste stappen" op het overzicht.</p>
            <label style="display:flex; align-items:center; gap:10px; cursor:pointer"><input type="checkbox" id="chk-tips" ${Store.state.tutorial && Store.state.tutorial.tips ? 'checked' : ''} onchange="if(!Store.state.tutorial) Store.state.tutorial={checklist:false,tips:true,visited:{},flags:{},tipsSeen:{}}; Store.state.tutorial.tips=this.checked; Store.save()"> Tips tonen</label>
            <button class="secondary" style="margin-top:10px" onclick="Store.state.tutorial={checklist:true,tips:true,visited:{},flags:{},tipsSeen:{}}; Store.state.ui.currentTab='dashboard'; Store.save(); UI.render()">↺ Tutorial opnieuw starten</button>
        </div>
        <div class="card">
            <h3>⏸️ Rustbeslissingen</h3>
            <p class="muted" style="font-size:13px">Pauzeer je wedstrijden in de rust om je tactiek te wijzigen, een peptalk te geven of te wisselen.</p>
            <label style="display:flex; align-items:center; gap:10px; cursor:pointer"><input type="checkbox" id="chk-halftime" ${Store.state.ui.halftimeChoices !== false ? 'checked' : ''} onchange="Store.state.ui.halftimeChoices=this.checked; Store.save()"> Aan</label>
        </div>

        <div class="card">
            <h3>💾 Save-slots</h3>
            <p class="muted" style="font-size:13px">Je kunt drie carrières naast elkaar spelen. Je huidige spel wordt automatisch bewaard als je wisselt.</p>
            <div class="slot-list">${Store.getSlotSummaries().map(sl => `
                <div class="slot-item ${sl.current ? 'slot-current' : ''}" style="cursor:default">
                    ${sl.info ? UTILS.getClubBadge(sl.info.club, 32) : '<span class="slot-empty">＋</span>'}
                    <span class="slot-text"><strong>Slot ${sl.slot}${sl.info ? ': ' + UTILS.escapeHtml(sl.info.club) : ': leeg'}${sl.current ? ' (huidig)' : ''}</strong>
                        <span class="muted">${sl.info ? `Seizoen ${sl.info.season} · ${sl.info.unemployed ? 'werkloos' : UTILS.getLeagueShort(sl.info.division)} · week ${sl.info.day}` : 'Nog geen spel'}</span></span>
                    ${sl.current ? '' : `<span style="display:flex; gap:6px">
                        <button class="${sl.info ? 'primary' : 'secondary'}" style="font-size:12px" data-load-slot="${sl.slot}">${sl.info ? 'Laden' : 'Nieuw spel'}</button>
                        ${sl.info ? `<button class="danger" style="font-size:12px" data-delete-slot="${sl.slot}" aria-label="Wis slot ${sl.slot}">🗑️</button>` : ''}</span>`}
                </div>`).join('')}
            </div>
        </div>

        <div class="card">
            <h3>💾 Back-up bewaren</h3>
            <p class="muted" style="font-size:13px">Bewaar je carrière als bestand, als reservekopie of om verder te spelen op een ander apparaat. ${Store.lastBackupLabel()}</p>
            <div class="btn-row" style="margin-bottom:10px">
                <button class="primary" data-backup>Back-up bewaren</button>
                <button class="secondary" id="btn-export-save">Toon als code</button>
                <button class="secondary" id="btn-copy-save">📋 Kopieer code</button>
            </div>
            <textarea id="export-area" readonly class="save-area" style="display:none" placeholder="Je save-code verschijnt hier..."></textarea>
        </div>

        <div class="card">
            <h3>📥 Back-up terugzetten</h3>
            <p class="muted" style="font-size:13px">Kies een back-upbestand of plak een save-code. <strong>Let op:</strong> dit overschrijft je huidige spel!</p>
            <label class="file-btn">📂 Kies back-upbestand<input type="file" id="import-file" accept=".txt,text/plain" onchange="UI.importBackupFile(this)"></label>
            <textarea id="import-area" class="save-area" placeholder="Plak je save-code hier..."></textarea>
            <button class="primary" id="btn-import-save" style="margin-top:10px">Importeer save</button>
        </div>

        <div class="card">
            <h3>🗑️ Opnieuw beginnen</h3>
            <p class="muted" style="font-size:13px">Wis je huidige carrière en start opnieuw. Dit kan niet ongedaan gemaakt worden.</p>
            <button class="danger" id="btn-reset">Reset carrière</button>
        </div>

        <div class="card">
            <h3>ℹ️ Over</h3>
            <p class="muted" style="font-size:13px">
                ${CONFIG.gameTitle} — versie ${CONFIG.version}<br>
                Je spel wordt automatisch opgeslagen na elke actie.<br>
                Installeer de game op je telefoon via "Toevoegen aan beginscherm" in je browser.
            </p>
        </div>`;
        return d;
    },

    News() {
        const d = document.createElement('div');
        const news = Store.state.news || [];

        let html = `<h2>📰 Voetbal Nieuws</h2>`;

        if(news.length === 0) {
            html += `<div class="card" style="text-align:center; padding:30px; color:var(--text-muted)">
                <h3>Komkommertijd...</h3>
                <p>Nog geen nieuwsberichten. Speel een ronde!</p>
            </div>`;
        } else {
            html += `<div class="card" style="padding:0">`;
            
            news.forEach((item, index) => {
                const badge = UTILS.getClubBadge(item.club || "FIFA", 36);
                const border = index !== news.length - 1 ? "border-bottom:1px solid var(--border);" : "";
                
                // Icoontje bepalen op basis van type
                let icon = "📰";
                if(item.type === 'match') icon = "⚽";
                if(item.type === 'transfer') icon = "💸";
                if(item.type === 'rumor') icon = "🤫";
                if(item.type === 'finance') icon = "📉";

                html += `
                <div style="display:flex; gap:15px; padding:15px; align-items:center; ${border}">
                    <div style="flex-shrink:0">${badge}</div>
                    <div style="flex:1">
                        <div style="font-size:11px; color:var(--text-muted); text-transform:uppercase; margin-bottom:2px">
                            Week ${item.week} • ${icon} ${item.type}
                        </div>
                        <div style="font-weight:500; line-height:1.4">${item.text}</div>
                    </div>
                </div>`;
            });
            html += `</div>`;
        }

        d.innerHTML = html;
        return d;
    }
};